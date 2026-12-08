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
