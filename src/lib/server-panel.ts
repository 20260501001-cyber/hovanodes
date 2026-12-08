import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { nodes, providers, services } from "@/db/schema";
import { ownedService } from "./ownership";
import { pteroConfig } from "./provisioning";

/** Kullanıcının aktif Pterodactyl sunucusu için yapılandırma + kimlik. Aktivite zamanını günceller. */
export async function pteroContext(serviceId: string) {
  const s = await ownedService(serviceId);
  if (!s || s.status !== "active" || !s.externalIdentifier || !s.nodeId) return null;
  const [row] = await db
    .select({ provider: providers })
    .from(nodes)
    .innerJoin(providers, eq(nodes.providerId, providers.id))
    .where(eq(nodes.id, s.nodeId));
  if (!row || row.provider.type !== "pterodactyl") return null;
  await db.update(services).set({ lastActivityAt: new Date() }).where(eq(services.id, s.id));
  return { cfg: pteroConfig(row.provider), identifier: s.externalIdentifier, service: s };
}

/** İlk açık Pterodactyl bağlantısı (admin egg listesi ve kontrolleri için). */
export async function firstPtero() {
  const [p] = await db.select().from(providers).where(and(eq(providers.type, "pterodactyl"), eq(providers.enabled, true)));
  return p ? pteroConfig(p) : null;
}
