import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";

export type CatalogItem = {
  slug: string;
  name: string;
  category: "minecraft" | "web_hosting" | "discord_bot" | "afk";
  isFree: boolean;
  description: string | null;
  specs: Record<string, unknown>;
  monthlyUsd: number;
};

/** Ana sayfada gösterilecek paketler. Veritabanına ulaşılamazsa boş döner. */
export async function getCatalog(): Promise<CatalogItem[]> {
  try {
    const rows = await db.select().from(products).where(eq(products.visible, true)).orderBy(asc(products.sortOrder));
    return rows.map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      isFree: p.isFree,
      description: p.description,
      specs: p.specs,
      monthlyUsd: p.pricesUsd.monthly ?? Math.min(...Object.values(p.pricesUsd), Infinity),
    }));
  } catch {
    return [];
  }
}

/** Paket kartlarında gösterilen kısa özellik listesi. */
export function specsOf(c: Pick<CatalogItem, "category" | "isFree" | "specs">): string[] {
  const s = c.specs as Record<string, unknown>;
  const n = (v: unknown) => Number(v ?? 0);
  const gb = (mb: unknown) => (n(mb) >= 1024 ? `${+(n(mb) / 1024).toFixed(1)} GB` : `${n(mb)} MB`);
  switch (c.category) {
    case "minecraft":
      return [`${gb(s.memory)} RAM`, `%${n(s.cpu)} CPU`, `${gb(s.disk)} NVMe`, c.isFree ? "Otomatik uyku" : "7/24 aktif"];
    case "discord_bot":
      return [`${gb(s.memory)} RAM`, `${gb(s.disk)} disk`, String(s.runtime ?? "Node.js / Python"), "7/24 açık"];
    case "web_hosting":
      return [`${n(s.sites) || 1} web sitesi`, `${n(s.diskGb)} GB NVMe`, "Ücretsiz SSL", "Plesk panel"];
    case "afk":
      return [`${n(s.bots) || 1} AFK bot`, ...(Array.isArray(s.features) ? (s.features as string[]) : ["7/24 çevrimiçi"])];
  }
}
