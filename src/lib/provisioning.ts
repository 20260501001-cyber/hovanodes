import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { nodes, products, providers, services, users } from "@/db/schema";
import { decrypt, encrypt } from "./crypto";
import { setAfkPlan } from "./afk";
import { createServerRecords, deleteRecords, subdomainDomain } from "./cloudflare";
import { audit, mailLayout, notifyDiscord, sendMail } from "./notify";
import * as plesk from "./providers/plesk";
import * as ptero from "./providers/pterodactyl";
import { randomPassword } from "./security";
import { getSoftware, pteroSpecs } from "./software";

type ProviderRow = typeof providers.$inferSelect;
type ServiceRow = typeof services.$inferSelect;
type ProductRow = typeof products.$inferSelect;

export function pteroConfig(p: ProviderRow): ptero.PteroConfig {
  return { baseUrl: p.baseUrl, apiKey: decrypt(p.apiKey), clientApiKey: p.clientApiKey ? decrypt(p.clientApiKey) : null };
}
export function pleskConfig(p: ProviderRow): plesk.PleskConfig {
  return {
    baseUrl: p.baseUrl,
    apiKey: decrypt(p.apiKey),
    authMode: p.authMode === "password" ? "password" : "key",
    username: p.username,
    verifyTls: p.verifyTls,
  };
}

export async function loadService(serviceId: string) {
  const [row] = await db
    .select({ service: services, product: products, node: nodes, provider: providers, user: users })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .innerJoin(users, eq(services.userId, users.id))
    .leftJoin(nodes, eq(services.nodeId, nodes.id))
    .leftJoin(providers, eq(nodes.providerId, providers.id))
    .where(eq(services.id, serviceId));
  if (!row) throw new Error(`Hizmet bulunamadı: ${serviceId}`);
  return row;
}

export function providerTypeFor(category: ProductRow["category"]): "pterodactyl" | "plesk" | null {
  if (category === "minecraft" || category === "discord_bot") return "pterodactyl";
  if (category === "web_hosting") return "plesk";
  return null; // afk: kendi servisi
}

const afkPlanOf = (p: ProductRow) => String((p.specs as { afkPlan?: string }).afkPlan ?? "starter");

/** Subdomain için DNS kaydı (Cloudflare ayarlıysa). Hata kurulumu durdurmaz. */
export async function syncDns(serviceId: string) {
  const [s] = await db.select().from(services).where(eq(services.id, serviceId));
  if (!s?.subdomain || !s.serverIp || !s.serverPort || !(await subdomainDomain())) return;
  try {
    if (s.dnsRecords.length) await deleteRecords(s.dnsRecords);
    const ids = await createServerRecords(s.subdomain, s.serverIp, s.serverPort);
    await db.update(services).set({ dnsRecords: ids }).where(eq(services.id, serviceId));
  } catch (e) {
    console.error("[dns]", e);
    await notifyDiscord(`⚠️ DNS kaydı oluşturulamadı (${s.subdomain}): ${e instanceof Error ? e.message : e}`);
  }
}

/**
 * Pterodactyl'deki gerçek yerleşimi kayda yansıtır: node taşındıysa nodeId, kısa kimlik,
 * IP/port ve (değiştiyse) subdomain DNS kayıtları güncellenir. Değişiklik olduysa true döner.
 */
export async function syncPlacement(serviceId: string): Promise<boolean> {
  const { service, provider } = await loadService(serviceId);
  if (!provider || provider.type !== "pterodactyl" || !service.externalId) return false;
  const p = await ptero.getServerPlacement(pteroConfig(provider), Number(service.externalId));
  const [node] = await db
    .select()
    .from(nodes)
    .where(and(eq(nodes.providerId, provider.id), eq(nodes.externalId, p.nodeId)));

  const patch: Partial<ServiceRow> = {};
  if (node && node.id !== service.nodeId) patch.nodeId = node.id;
  if (p.identifier && p.identifier !== service.externalIdentifier) patch.externalIdentifier = p.identifier;
  const addrChanged = !!p.ip && !!p.port && (p.ip !== service.serverIp || p.port !== service.serverPort);
  if (addrChanged) {
    patch.serverIp = p.ip!;
    patch.serverPort = p.port!;
  }
  if (!node) console.warn(`[placement] ${serviceId}: Pterodactyl node #${p.nodeId} sitede tanımlı değil (Admin > Node'lar)`);
  if (!Object.keys(patch).length) return false;

  await db.update(services).set(patch).where(eq(services.id, serviceId));
  await audit(null, "service.placement-sync", serviceId, { ...patch, pteroNode: p.nodeId });
  if (addrChanged) await syncDns(serviceId);
  return true;
}

const specMemory = (p: ProductRow) => Number((p.specs as { memory?: number }).memory ?? 0);
const specDisk = (p: ProductRow) => Number((p.specs as { disk?: number }).disk ?? 0);

/** Otomatik node seçimi: uygun tip, sipariş kabul eden, ücretsiz/ücretli ayrımı, en çok boş RAM. */
export async function pickNode(product: ProductRow) {
  const type = providerTypeFor(product.category);
  if (!type) throw new Error("Bu ürün türü node kullanmaz");
  const candidates = await db
    .select({ node: nodes })
    .from(nodes)
    .innerJoin(providers, eq(nodes.providerId, providers.id))
    .where(and(eq(providers.type, type), eq(providers.enabled, true), eq(nodes.acceptingOrders, true)));
  if (!candidates.length) throw new Error(`Sipariş kabul eden ${type} node'u yok`);

  const freeNodes = candidates.filter((c) => c.node.freeTier);
  const pool = product.isFree ? (freeNodes.length ? freeNodes : candidates) : candidates.filter((c) => !c.node.freeTier);
  const usable = pool.length ? pool : candidates;

  const usage = await db
    .select({
      nodeId: services.nodeId,
      memory: sql<number>`coalesce(sum((${products.specs}->>'memory')::int), 0)`,
      disk: sql<number>`coalesce(sum((${products.specs}->>'disk')::int), 0)`,
    })
    .from(services)
    .innerJoin(products, eq(services.productId, products.id))
    .where(inArray(services.status, ["active", "suspended", "provisioning", "pending"]))
    .groupBy(services.nodeId);

  const scored = usable
    .map(({ node }) => {
      const u = usage.find((x) => x.nodeId === node.id);
      return {
        node,
        freeMem: node.memoryMb - Number(u?.memory ?? 0),
        freeDisk: node.diskMb - Number(u?.disk ?? 0),
      };
    })
    .filter((s) => type === "plesk" || (s.freeMem >= specMemory(product) && s.freeDisk >= specDisk(product)))
    .sort((a, b) => b.freeMem - a.freeMem);
  if (!scored.length) throw new Error("Yeterli kapasitesi olan node yok");
  return scored[0].node;
}

export async function provision(serviceId: string) {
  let { service, product, user } = await loadService(serviceId);
  if (service.status === "active") return;
  if (product.category === "afk") {
    await setAfkPlan(user, afkPlanOf(product), null);
    await db.update(services).set({ status: "active", lastActivityAt: new Date() }).where(eq(services.id, serviceId));
    await audit(null, "service.provision", serviceId);
    return;
  }
  try {
    if (!service.nodeId) {
      const node = await pickNode(product);
      await db.update(services).set({ nodeId: node.id }).where(eq(services.id, serviceId));
    }
    await db.update(services).set({ status: "provisioning" }).where(eq(services.id, serviceId));
    const row = await loadService(serviceId);
    ({ service, product, user } = row);
    const { node, provider } = row;
    if (!node || !provider) throw new Error("Node/sağlayıcı bulunamadı");

    if (provider.type === "pterodactyl") {
      const cfg = pteroConfig(provider);
      const pteroUserId =
        user.pterodactylUserId ??
        (await ptero.findOrCreateUser(cfg, { email: user.email, name: user.name ?? "Hova", externalId: user.id }));
      if (!user.pterodactylUserId) await db.update(users).set({ pterodactylUserId: pteroUserId }).where(eq(users.id, user.id));
      if (!node.externalId) throw new Error("Node'un Pterodactyl ID'si girilmemiş");
      const server = await ptero.createServer(cfg, {
        name: `${product.name} - ${user.email.split("@")[0]}`,
        userId: pteroUserId,
        nodeId: node.externalId,
        specs: pteroSpecs(product, await getSoftware(service.softwareId), service.gameVersion),
        externalId: service.id,
      });
      await db
        .update(services)
        .set({
          status: "active",
          externalId: String(server.id),
          externalIdentifier: server.identifier,
          lastActivityAt: new Date(),
          lastPlayerSeenAt: new Date(),
          serverIp: server.allocation.alias || server.allocation.ip,
          serverPort: server.allocation.port,
        })
        .where(eq(services.id, serviceId));
      await syncDns(serviceId);
      // Minecraft: kurulum bitince eula.txt yazılsın (EULA siparişte kabul edildiyse)
      if (product.category === "minecraft" && service.eulaAcceptedAt) {
        const { enqueue } = await import("./queue");
        await enqueue("eula", { serviceId }, { delay: 60_000, attempts: 8 }).catch(() => {});
      }
    } else {
      const cfg = pleskConfig(provider);
      if (!service.domain) throw new Error("Web hosting için alan adı yok");
      const password = randomPassword();
      const login = ("hn" + user.id.replace(/-/g, "").slice(0, 10)).toLowerCase();
      const customerId =
        user.pleskCustomerId ??
        (await plesk.findOrCreateCustomer(cfg, {
          login,
          name: user.name ?? user.email,
          email: user.email,
          password,
          externalId: user.id,
        }));
      if (!user.pleskCustomerId) await db.update(users).set({ pleskCustomerId: customerId }).where(eq(users.id, user.id));
      const ftpLogin = service.domain.replace(/[^a-z0-9]/gi, "").slice(0, 12).toLowerCase() + Math.floor(Math.random() * 100);
      await plesk.createSubscription(cfg, {
        domain: service.domain,
        ownerLogin: login,
        plan: String((product.specs as { servicePlan?: string }).servicePlan ?? "Default Domain"),
        ftpLogin,
        password,
      });
      await db
        .update(services)
        .set({
          status: "active",
          externalId: service.domain,
          credentials: encrypt(JSON.stringify({ panelUrl: provider.baseUrl, login, password, ftpLogin })),
        })
        .where(eq(services.id, serviceId));
    }
    // Sunucu kuruldu: bildirim hatası hizmeti "Hata"ya düşürüp ikinci bir sunucu açtırmasın
    await sendMail(
      user.email,
      "Hizmetiniz hazır",
      mailLayout("Hizmetiniz hazır", `<b>${product.name}</b> hizmetiniz kuruldu. Panelden yönetebilirsiniz.`, {
        href: `${process.env.APP_URL}/panel/hizmet/${serviceId}`,
        label: "Panele git",
      }),
    ).catch((e) => console.error("[mail]", e));
    await audit(null, "service.provision", serviceId).catch((e) => console.error("[audit]", e));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await db.update(services).set({ status: "failed", suspendReason: msg.slice(0, 500) }).where(eq(services.id, serviceId));
    await notifyDiscord(`⚠️ Kurulum hatası (${product.name}, ${user.email}): ${msg}`);
    throw err;
  }
}

async function withProvider(service: ServiceRow, provider: ProviderRow | null, fn: {
  ptero: (cfg: ptero.PteroConfig, id: number) => Promise<unknown>;
  plesk: (cfg: plesk.PleskConfig, domain: string) => Promise<unknown>;
}) {
  if (!provider || !service.externalId) return;
  if (provider.type === "pterodactyl") await fn.ptero(pteroConfig(provider), Number(service.externalId));
  else await fn.plesk(pleskConfig(provider), service.externalId);
}

export async function suspend(serviceId: string, reason: string, actorId: string | null = null) {
  const { service, provider, user, product } = await loadService(serviceId);
  if (service.status !== "active") return;
  if (product.category === "afk") await setAfkPlan(user, "free", null);
  await withProvider(service, provider, { ptero: ptero.suspendServer, plesk: plesk.suspendSubscription });
  await db.update(services).set({ status: "suspended", suspendedAt: new Date(), suspendReason: reason }).where(eq(services.id, serviceId));
  await sendMail(user.email, "Hizmetiniz askıya alındı", mailLayout("Hizmetiniz askıya alındı", `<b>${product.name}</b>: ${reason}`));
  await audit(actorId, "service.suspend", serviceId, { reason });
}

export async function unsuspend(serviceId: string, actorId: string | null = null) {
  const { service, provider, product, user } = await loadService(serviceId);
  if (service.status !== "suspended") return;
  if (product.category === "afk") await setAfkPlan(user, afkPlanOf(product), null);
  await withProvider(service, provider, { ptero: ptero.unsuspendServer, plesk: plesk.unsuspendSubscription });
  await db.update(services).set({ status: "active", suspendedAt: null, suspendReason: null }).where(eq(services.id, serviceId));
  await audit(actorId, "service.unsuspend", serviceId);
}

export async function terminate(serviceId: string, reason: string, actorId: string | null = null) {
  const { service, provider, product, user } = await loadService(serviceId);
  if (service.status === "terminated") return;
  if (product.category === "afk") await setAfkPlan(user, "free", null).catch(() => {});
  await withProvider(service, provider, { ptero: ptero.deleteServer, plesk: plesk.removeSubscription });
  if (service.dnsRecords.length) await deleteRecords(service.dnsRecords);
  await db
    .update(services)
    .set({ status: "terminated", suspendReason: reason, subdomain: null, dnsRecords: [], listed: false })
    .where(eq(services.id, serviceId));
  await audit(actorId, "service.terminate", serviceId, { reason });
}

/** Kurulumdan sonra eula.txt'yi yazar ve sunucuyu başlatır. Kurulum sürüyorsa hata fırlatır, iş tekrar denenir. */
export async function applyEula(serviceId: string) {
  const { service, provider } = await loadService(serviceId);
  if (!service.eulaAcceptedAt || service.status !== "active" || !service.externalIdentifier || provider?.type !== "pterodactyl") return;
  const cfg = pteroConfig(provider);
  const { eulaAccepted, ensureEula } = await import("./eula");
  if (await eulaAccepted(cfg, service.externalIdentifier)) return;
  await ensureEula(cfg, service.externalIdentifier, true);
  const r = await ptero.getResources(cfg, service.externalIdentifier).catch(() => null);
  if (r && r.current_state === "offline") await ptero.power(cfg, service.externalIdentifier, "start");
}
