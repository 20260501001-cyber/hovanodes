import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { products, serverSoftware } from "@/db/schema";
import type * as ptero from "@/lib/providers/pterodactyl";
import { supportsVersion } from "./software-shared";
export { FAMILIES, supportsVersion } from "./software-shared";

export type Software = typeof serverSoftware.$inferSelect;
type Product = typeof products.$inferSelect;


type SoftwareSpecs = { software?: string[]; defaultSoftware?: string };

/** Ürün için seçilebilir yazılımlar. Üründe liste seçilmemişse kategorideki tüm açık yazılımlar. */
export async function softwareFor(product: Pick<Product, "category" | "specs">): Promise<Software[]> {
  const ids = (product.specs as SoftwareSpecs).software ?? [];
  const where = ids.length
    ? and(eq(serverSoftware.enabled, true), inArray(serverSoftware.id, ids))
    : and(eq(serverSoftware.enabled, true), eq(serverSoftware.category, product.category));
  return db.select().from(serverSoftware).where(where).orderBy(asc(serverSoftware.sortOrder), asc(serverSoftware.name));
}

export function defaultSoftwareId(product: Pick<Product, "specs">, list: Software[]) {
  const d = (product.specs as SoftwareSpecs).defaultSoftware;
  return list.find((s) => s.id === d)?.id ?? list[0]?.id ?? null;
}

/** Siparişte gelen seçimi doğrular. Yazılım tanımlı değilse null (ürünün kendi egg'i kullanılır). */
export async function pickSoftware(product: Product, chosen: string): Promise<{ id: string | null } | { error: string }> {
  const list = await softwareFor(product);
  if (!list.length) return { id: null };
  if (!chosen) return { id: defaultSoftwareId(product, list) };
  if (!list.some((s) => s.id === chosen)) return { error: "Seçtiğin yazılım bu pakette yok. Listeden başka bir yazılım seç." };
  return { id: chosen };
}

/** Kurulumda kullanılacak Pterodactyl ayarları: ürün kaynakları + seçilen yazılımın egg'i. */
/** Seçilen sürümü egg değişkenine yazar. */
export function versionEnv(sw: Software | null, version: string | null | undefined): Record<string, string> {
  return sw && supportsVersion(sw) && version ? { [sw.versionVariable!]: version } : {};
}

export function pteroSpecs(product: Product, sw: Software | null, version?: string | null): ptero.PteroSpecs {
  const s = product.specs as Partial<ptero.PteroSpecs>;
  const base = {
    memory: Number(s.memory ?? 1024),
    cpu: Number(s.cpu ?? 100),
    disk: Number(s.disk ?? 5120),
    swap: s.swap,
    databases: s.databases,
    backups: s.backups,
    allocations: s.allocations,
  };
  if (sw) {
    return {
      ...base,
      nestId: sw.nestId,
      eggId: sw.eggId,
      dockerImage: sw.dockerImage || undefined,
      startup: sw.startup || undefined,
      environment: { ...(s.environment ?? {}), ...sw.environment, ...versionEnv(sw, version) },
    };
  }
  if (!s.nestId || !s.eggId) throw new Error("Ürüne yazılım (egg) atanmamış. Admin > Sunucu yazılımları bölümünden ekleyin.");
  return { ...base, nestId: Number(s.nestId), eggId: Number(s.eggId), dockerImage: s.dockerImage, startup: s.startup, environment: s.environment };
}

export async function getSoftware(id: string | null | undefined) {
  if (!id) return null;
  const [row] = await db.select().from(serverSoftware).where(eq(serverSoftware.id, id));
  return row ?? null;
}

/** "KEY=değer" satırlarını nesneye çevirir. */
export function parseEnv(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export const envToText = (env: Record<string, string>) =>
  Object.entries(env)
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

/** Egg adından aileyi tahmin eder (içe aktarmada). */
export function guessFamily(name: string) {
  const n = name.toLowerCase();
  if (/bedrock|pocketmine|nukkit|geyser/.test(n)) return "bedrock";
  if (/bungee|velocity|waterfall/.test(n)) return "proxy";
  if (/forge|fabric|quilt|neoforge|sponge|modpack|mohist|arclight/.test(n)) return "modded";
  if (/vanilla/.test(n)) return "vanilla";
  if (/paper|spigot|purpur|bukkit|folia|pufferfish/.test(n)) return "java";
  return "other";
}
