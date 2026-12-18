import { and, eq, exists, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { invoices, nodes, products, providers, services, users } from "@/db/schema";
import { mcPing } from "./mcping";
import { mailLayout, sendMail } from "./notify";
import * as ptero from "./providers/pterodactyl";
import { applyEula, pteroConfig, provision, suspend, syncPlacement, terminate, unsuspend } from "./provisioning";
import { billingAction, freeServerAction, shouldProvisionPending, sleepAction } from "./rules";
import { getBool, getNumber } from "./settings";
import { enqueue, provisionQueued, type JobData, type JobName } from "./queue";
import { abuseScan, abuseSweep } from "./abuse";

export async function runJob(name: JobName, data: JobData) {
  switch (name) {
    case "eula":
      if (data.serviceId) await applyEula(data.serviceId);
      return;
    case "provision":
      return provision(data.serviceId!);
    case "suspend":
      return suspend(data.serviceId!, data.reason ?? "Yönetici tarafından", data.actorId ?? null);
    case "unsuspend":
      return unsuspend(data.serviceId!, data.actorId ?? null);
    case "terminate":
      return terminate(data.serviceId!, data.reason ?? "Yönetici tarafından", data.actorId ?? null);
    case "billing-sweep":
      return billingSweep();
    case "inactivity-sweep":
      return inactivitySweep();
    case "status-sweep":
      return statusSweep();
    case "abuse-sweep":
      return abuseSweep();
    case "abuse-scan":
      return abuseScan(data.serviceId);
    case "pending-sweep":
      return pendingSweep();
    case "placement-sweep":
      return placementSweep();
  }
}

export async function billingSweep(now = new Date()) {
  const cfg = {
    reminderDays: await getNumber("billing.reminderDays"),
    suspendAfterDays: await getNumber("billing.suspendAfterDays"),
    terminateAfterDays: await getNumber("billing.terminateAfterDays"),
  };
  const rows = await db
    .select({ s: services, email: users.email, product: products.name })
    .from(services)
    .innerJoin(users, eq(services.userId, users.id))
    .innerJoin(products, eq(services.productId, products.id))
    .where(and(inArray(services.status, ["active", "suspended"]), isNotNull(services.billingCycle)));

  for (const { s, email, product } of rows) {
    const action = billingAction(s, now, cfg);
    try {
      if (action === "remind" && s.cancelRequestedAt) {
        await db.update(services).set({ reminderSentAt: now }).where(eq(services.id, s.id)); // iptal edilmiş: hatırlatma yok
      } else if (action === "remind") {
        await sendMail(
          email,
          "Hizmetinizin yenileme tarihi yaklaşıyor",
          mailLayout(
            "Yenileme hatırlatması",
            `<b>${product}</b> hizmetinizin yenileme tarihi ${s.nextDueAt!.toLocaleDateString("tr-TR")}. Aboneliğiniz aktifse ödeme otomatik alınır.`,
          ),
        );
        await db.update(services).set({ reminderSentAt: now }).where(eq(services.id, s.id));
      } else if (action === "suspend") {
        await suspend(s.id, s.cancelRequestedAt ? "Müşteri tarafından iptal edildi" : "Ödeme gecikti");
      } else if (action === "terminate") {
        await terminate(s.id, s.billingCycle === "trial" ? "Deneme süresi bitti" : "Ödeme yapılmadığı için silindi");
      }
    } catch (e) {
      console.error(`[billing-sweep] ${s.id}`, e);
    }
  }
}

/**
 * Kurulması gerektiği halde "Bekliyor"da kalan hizmetler: ücretsiz/deneme (onay beklemeyen)
 * ve faturası ödenmiş ücretli siparişler. Kuyrukta zaten işi olanlar atlanır.
 */
export async function stuckPendingServices(now = new Date(), opts: { minAgeMs: number; maxAgeMs?: number } = { minAgeMs: 5 * 60_000 }) {
  const rows = await db
    .select({
      id: services.id,
      status: services.status,
      createdAt: services.createdAt,
      billingCycle: services.billingCycle,
      isFree: products.isFree,
      userFlagged: users.flaggedForReview,
      hasPaidInvoice: exists(
        db.select({ one: invoices.id }).from(invoices).where(and(eq(invoices.serviceId, services.id), eq(invoices.status, "paid"))),
      ),
    })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .innerJoin(users, eq(services.userId, users.id))
    .where(eq(services.status, "pending"));
  const queued = await provisionQueued();
  return rows.filter((r) => !queued.has(r.id) && shouldProvisionPending({ ...r, hasPaidInvoice: !!r.hasPaidInvoice }, now, opts)).map((r) => r.id);
}

/** Her 5 dakikada: kaybolmuş kurulum işlerini yeniden kuyruğa alır (son 3 günde oluşturulanlar). */
export async function pendingSweep(now = new Date()) {
  const ids = await stuckPendingServices(now, { minAgeMs: 5 * 60_000, maxAgeMs: 72 * 3600_000 });
  for (const serviceId of ids) await enqueue("provision", { serviceId });
  if (ids.length) console.log(`[pending-sweep] ${ids.length} hizmet yeniden kuyruğa alındı`);
}

export async function inactivitySweep(now = new Date()) {
  const cfg = {
    autoStopHours: await getNumber("free.autoStopHours"),
    deleteDays: await getNumber("free.inactiveDeleteDays"),
  };
  const rows = await db
    .select({ s: services, email: users.email, provider: providers })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .innerJoin(users, eq(services.userId, users.id))
    .leftJoin(nodes, eq(services.nodeId, nodes.id))
    .leftJoin(providers, eq(nodes.providerId, providers.id))
    .where(and(eq(products.isFree, true), inArray(services.status, ["active", "suspended"])));

  for (const { s, email, provider } of rows) {
    const action = freeServerAction(s, now, cfg);
    try {
      if (action === "terminate") {
        await terminate(s.id, `${cfg.deleteDays} gün hareketsiz kaldı`);
        await sendMail(email, "Ücretsiz sunucunuz silindi", mailLayout("Sunucunuz silindi", `Ücretsiz sunucunuz ${cfg.deleteDays} gün kullanılmadığı için silindi.`));
      } else if (action === "warn") {
        await sendMail(
          email,
          "Ücretsiz sunucunuz silinecek",
          mailLayout("Sunucunuz yakında silinecek", "Ücretsiz sunucunuz uzun süredir kullanılmıyor. Silinmemesi için panele girip sunucuyu başlatın.", {
            href: `${process.env.APP_URL}/panel/hizmet/${s.id}`,
            label: "Panele git",
          }),
        );
        await db.update(services).set({ reminderSentAt: now }).where(eq(services.id, s.id));
      } else if (action === "stop" && provider?.type === "pterodactyl" && s.externalIdentifier) {
        const cfgP = pteroConfig(provider);
        const res = await ptero.getResources(cfgP, s.externalIdentifier);
        if (res.current_state === "running") await ptero.power(cfgP, s.externalIdentifier, "stop");
      }
    } catch (e) {
      console.error(`[inactivity-sweep] ${s.id}`, e);
    }
  }
}

/**
 * Her 5 dakikada: vitrindeki ve ücretsiz Minecraft sunucularına ping atar.
 * Oyuncu sayısını günceller, ücretsiz sunucuda oyuncu yoksa uyku moduna alır.
 *
 * Sunucunun açık olup olmadığı Pterodactyl'den okunur (ping sadece oyuncu sayısı için):
 * allocation IP'si 0.0.0.0 / iç ağ adresi olduğunda ya da panel sunucusu oyun portuna
 * erişemediğinde ping hep başarısız olur ve sunucu "kapalı" sanılıp hiç uyutulmazdı.
 */
export async function statusSweep(now = new Date()) {
  const sleepOn = await getBool("sleep.enabled");
  const idle = (await getNumber("sleep.idleMinutes")) || 15;
  const rows = await db
    .select({ s: services, isFree: products.isFree, category: products.category, provider: providers })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .leftJoin(nodes, eq(services.nodeId, nodes.id))
    .leftJoin(providers, eq(nodes.providerId, providers.id))
    .where(and(eq(services.status, "active"), eq(products.category, "minecraft")));

  for (const { s, isFree, provider } of rows) {
    if (!s.listed && !isFree) continue;
    const pt = provider?.type === "pterodactyl" && s.externalIdentifier ? { cfg: pteroConfig(provider), id: s.externalIdentifier } : null;
    if (!s.serverIp && !(isFree && pt)) continue;
    try {
      let players = 0;
      let max: number | null = null;
      let pinged = false;
      if (s.serverIp) {
        try {
          const p = await mcPing(s.serverIp, s.serverPort ?? 25565);
          players = p.online;
          max = p.max;
          pinged = true;
        } catch {
          pinged = false;
        }
      }

      // Ücretsiz sunucuda gerçek durum Pterodactyl'den: running/starting/stopping/offline
      let state: string | null = null;
      let uptimeMs = 0;
      if (isFree && pt) {
        try {
          const r = await ptero.getResources(pt.cfg, pt.id);
          state = r.current_state;
          uptimeMs = r.resources?.uptime ?? 0;
        } catch (e) {
          console.error("[status] durum okunamadı", s.id, e);
        }
      }
      const running = state ? state === "running" : pinged;
      if (state === "running" && !pinged && s.serverIp) console.warn(`[status] ${s.id}: sunucu açık ama ${s.serverIp}:${s.serverPort} ping'e yanıt vermiyor, oyuncu yok sayıldı`);

      const update: Partial<typeof services.$inferInsert> = { playersOnline: pinged ? players : null, playersMax: max };
      if (isFree && sleepOn) {
        // Uykudayken başka yoldan (Pterodactyl paneli vb.) açıldıysa uyku işaretini kaldır
        if (running && s.sleeping) update.sleeping = false;
        const startedAt = uptimeMs > 0 ? new Date(now.getTime() - uptimeMs) : (s.lastActivityAt ?? s.createdAt);
        const act = sleepAction({ running, players, lastPlayerSeenAt: s.lastPlayerSeenAt, startedAt }, now, idle);
        if (act === "seen") Object.assign(update, { lastPlayerSeenAt: now, sleeping: false });
        if (act === "sleep" && pt) {
          try {
            await ptero.power(pt.cfg, pt.id, "stop");
            update.sleeping = true;
            console.log(`[sleep] ${s.id} uyku moduna alındı`);
          } catch (e) {
            console.error("[sleep]", s.id, e);
          }
        }
      }
      await db.update(services).set(update).where(eq(services.id, s.id));
    } catch (e) {
      // Bir sunucudaki hata taramanın geri kalanını durdurmasın
      console.error("[status]", s.id, e);
    }
  }
}

/** Pterodactyl'de node'u taşınan sunucuları yakalar: node, IP/port ve DNS kaydı güncellenir. */
export async function placementSweep() {
  const rows = await db
    .select({ id: services.id })
    .from(services)
    .innerJoin(nodes, eq(services.nodeId, nodes.id))
    .innerJoin(providers, eq(nodes.providerId, providers.id))
    .where(and(inArray(services.status, ["active", "suspended"]), eq(providers.type, "pterodactyl"), isNotNull(services.externalId)));
  for (const { id } of rows) {
    try {
      if (await syncPlacement(id)) console.log(`[placement] güncellendi: ${id}`);
    } catch (e) {
      console.error("[placement]", id, e);
    }
  }
}
