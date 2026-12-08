import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { nodes, products, providers, services, users } from "@/db/schema";
import { mcPing } from "./mcping";
import { mailLayout, sendMail } from "./notify";
import * as ptero from "./providers/pterodactyl";
import { applyEula, pteroConfig, provision, suspend, terminate, unsuspend } from "./provisioning";
import { billingAction, freeServerAction, sleepAction } from "./rules";
import { getBool, getNumber } from "./settings";
import type { JobData, JobName } from "./queue";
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
    .where(and(eq(services.status, "active"), eq(products.category, "minecraft"), isNotNull(services.serverIp)));

  for (const { s, isFree, provider } of rows) {
    if (!s.listed && !isFree) continue;
    let players = 0;
    let max: number | null = null;
    let running = false;
    try {
      const p = await mcPing(s.serverIp!, s.serverPort ?? 25565);
      players = p.online;
      max = p.max;
      running = true;
    } catch {
      running = false;
    }
    const update: Partial<typeof services.$inferInsert> = { playersOnline: running ? players : null, playersMax: max };
    if (isFree && sleepOn) {
      const act = sleepAction({ running, players, lastPlayerSeenAt: s.lastPlayerSeenAt, startedAt: s.lastActivityAt ?? s.createdAt }, now, idle);
      if (act === "seen") Object.assign(update, { lastPlayerSeenAt: now, sleeping: false });
      if (act === "sleep" && provider?.type === "pterodactyl" && s.externalIdentifier) {
        try {
          await ptero.power(pteroConfig(provider), s.externalIdentifier, "stop");
          update.sleeping = true;
        } catch (e) {
          console.error("[sleep]", s.id, e);
        }
      }
    }
    await db.update(services).set(update).where(eq(services.id, s.id));
  }
}
