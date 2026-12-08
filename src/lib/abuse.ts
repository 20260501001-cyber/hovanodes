import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { abuseEvents, nodes, products, providers, services, users } from "@/db/schema";
import { audit, notifyDiscord } from "./notify";
import * as ptero from "./providers/pterodactyl";
import { pteroConfig, suspend } from "./provisioning";
import { abuseCheck, minerName, minerText } from "./rules";
import { getBool, getNumber } from "./settings";

// Kötüye kullanım izleme: sürekli yüksek CPU (madencilik), disk doldurma ve madenci dosyaları.
// Tespit adminde "Güvenlik" sayfasına düşer, Discord'a bildirilir, ayara göre hizmet askıya alınır.

type Kind = "cpu" | "disk" | "miner";

async function activePteroServices(serviceId?: string) {
  return db
    .select({ s: services, p: products, provider: providers, email: users.email })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .innerJoin(users, eq(services.userId, users.id))
    .innerJoin(nodes, eq(services.nodeId, nodes.id))
    .innerJoin(providers, eq(nodes.providerId, providers.id))
    .where(
      and(
        eq(services.status, "active"),
        eq(providers.type, "pterodactyl"),
        inArray(products.category, ["minecraft", "discord_bot"]),
        serviceId ? eq(services.id, serviceId) : undefined,
      ),
    );
}

/** Aynı türde son 24 saatte çözülmemiş kayıt varsa tekrar açmaz. */
async function report(serviceId: string, kind: Kind, detail: string, label: string, email: string) {
  const since = new Date(Date.now() - 86400_000);
  const [dup] = await db
    .select({ id: abuseEvents.id })
    .from(abuseEvents)
    .where(and(eq(abuseEvents.serviceId, serviceId), eq(abuseEvents.kind, kind), isNull(abuseEvents.resolvedAt), gte(abuseEvents.createdAt, since)));
  if (dup) return;
  const auto = await getBool("abuse.autoSuspend");
  await db.insert(abuseEvents).values({ serviceId, kind, detail, suspended: auto });
  await notifyDiscord(`🚨 Kötüye kullanım (${kind}): **${label}** · ${email} · ${detail}${auto ? " → askıya alındı" : ""}`);
  await audit(null, "abuse." + kind, serviceId, { detail });
  if (auto) await suspend(serviceId, `Kötüye kullanım tespit edildi: ${detail}. Destek ile iletişime geçin.`).catch((e) => console.error("[abuse] suspend", e));
}

/** 5 dakikada bir: CPU ve disk kullanımı. */
export async function abuseSweep(now = new Date()) {
  if (!(await getBool("abuse.enabled"))) return;
  const [cpuPercent, cpuMinutes, freeCpuMinutes, diskLimitGb, freeDiskLimitGb] = await Promise.all([
    getNumber("abuse.cpuPercent"),
    getNumber("abuse.cpuMinutes"),
    getNumber("abuse.freeCpuMinutes"),
    getNumber("abuse.diskLimitGb"),
    getNumber("abuse.freeDiskLimitGb"),
  ]);
  for (const { s, p, provider, email } of await activePteroServices()) {
    if (!s.externalIdentifier) continue;
    let r: Awaited<ReturnType<typeof ptero.getResources>>;
    try {
      r = await ptero.getResources(pteroConfig(provider), s.externalIdentifier);
    } catch (e) {
      console.error("[abuse] kaynak okunamadı", s.id, (e as Error).message);
      continue;
    }
    const res = abuseCheck(
      {
        cpuAbsolute: r.resources.cpu_absolute,
        cpuLimit: Number((p.specs as { cpu?: number }).cpu ?? 0),
        diskBytes: r.resources.disk_bytes,
        cpuHighSince: s.cpuHighSince,
      },
      now,
      {
        cpuPercent,
        cpuMinutes: (p.isFree ? freeCpuMinutes : cpuMinutes) || cpuMinutes || 30,
        diskLimitGb: p.isFree && freeDiskLimitGb > 0 ? freeDiskLimitGb : diskLimitGb,
      },
    );
    if ((res.cpuHighSince?.getTime() ?? null) !== (s.cpuHighSince?.getTime() ?? null)) {
      await db.update(services).set({ cpuHighSince: res.cpuHighSince }).where(eq(services.id, s.id));
    }
    if (res.cpu) await report(s.id, "cpu", res.cpu, p.name, email);
    if (res.disk) await report(s.id, "disk", res.disk, p.name, email);
  }
}

const SKIP_DIR = /^(world.*|logs|cache|libraries|versions|crash-reports|node_modules|\.git|bundler|backups?)$/i;
const TEXT_FILE = /(\.(sh|bash|json|js|mjs|py|yml|yaml|txt|cfg|conf|ini|env)|^[^.]+)$/i;

/** Saatlik: kök dizin ve bir alt seviyede madenci dosya adı ve küçük betiklerde havuz adresi arar. */
export async function abuseScan(serviceId?: string) {
  if (!(await getBool("abuse.enabled")) || (!serviceId && !(await getBool("abuse.minerScan")))) return;
  for (const { s, p, provider, email } of await activePteroServices(serviceId)) {
    if (!s.externalIdentifier) continue;
    const cfg = pteroConfig(provider);
    const id = s.externalIdentifier;
    try {
      const hit = await scanServer(cfg, id);
      if (hit) await report(s.id, "miner", hit, p.name, email);
    } catch (e) {
      console.error("[abuse] tarama", s.id, (e as Error).message);
    }
  }
}

async function scanServer(cfg: ptero.PteroConfig, id: string): Promise<string | null> {
  const dirs = ["/"];
  const root = await ptero.listFiles(cfg, id, "/");
  for (const f of root) if (!f.is_file && !SKIP_DIR.test(f.name)) dirs.push("/" + f.name);
  let reads = 0;
  for (const dir of dirs.slice(0, 12)) {
    const files = dir === "/" ? root : await ptero.listFiles(cfg, id, dir).catch(() => []);
    for (const f of files) {
      const path = (dir === "/" ? "" : dir) + "/" + f.name;
      if (minerName(f.name)) return `Şüpheli dosya: ${path}`;
      if (f.is_file && f.size > 0 && f.size < 64 * 1024 && TEXT_FILE.test(f.name) && reads < 25) {
        reads++;
        const text = await ptero.readFile(cfg, id, path).catch(() => "");
        const m = minerText(text);
        if (m) return `${path} içinde "${m}" bulundu`;
      }
    }
  }
  return null;
}
