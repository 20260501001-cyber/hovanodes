import { eq } from "drizzle-orm";
import { db } from "@/db";
import { marketItems, products } from "@/db/schema";
import { CYCLES, type Cycle } from "./currency";
import { createProduct, updateProduct } from "./polar";

const INTERVAL: Record<Cycle, { unit: "month" | "year"; count: number }> = {
  monthly: { unit: "month", count: 1 },
  quarterly: { unit: "month", count: 3 },
  yearly: { unit: "year", count: 1 },
};

const cents = (usd: number) => Math.round(usd * 100);

/**
 * Hova ürününü Polar'a aktarır: fiyatı olan her dönem için ayrı bir abonelik ürünü.
 * Daha önce oluşturulmuşsa adı, açıklaması ve fiyatı güncellenir; fiyatı silinen dönemin ürünü arşivlenir.
 */
export async function syncProductToPolar(productId: string): Promise<{ created: number; updated: number; archived: number }> {
  const [p] = await db.select().from(products).where(eq(products.id, productId));
  if (!p) throw new Error("Ürün bulunamadı");
  if (p.isFree) return { created: 0, updated: 0, archived: 0 };
  const ids: Record<string, string> = { ...p.polarProductIds };
  let created = 0,
    updated = 0,
    archived = 0;
  for (const c of Object.keys(CYCLES) as Cycle[]) {
    const price = Number(p.pricesUsd[c] ?? 0);
    const name = `${p.name} (${CYCLES[c].label})`;
    if (price > 0) {
      if (ids[c]) {
        await updateProduct(ids[c], { name, description: p.description, priceCents: cents(price), archived: !p.visible });
        updated++;
      } else {
        const r = await createProduct({
          name,
          description: p.description,
          priceCents: cents(price),
          interval: INTERVAL[c],
          metadata: { hovaProduct: p.slug, cycle: c },
        });
        ids[c] = r.id;
        created++;
      }
    } else if (ids[c]) {
      await updateProduct(ids[c], { archived: true });
      delete ids[c];
      archived++;
    }
  }
  await db.update(products).set({ polarProductIds: ids }).where(eq(products.id, p.id));
  return { created, updated, archived };
}

/** Pazar yeri ürünü için tek seferlik Polar ürünü oluşturur/günceller. Ücretsiz ürünlerde bir şey yapmaz. */
export async function syncMarketItemToPolar(itemId: string): Promise<string | null> {
  const [item] = await db.select().from(marketItems).where(eq(marketItems.id, itemId));
  if (!item) return null;
  const price = Number(item.priceUsd);
  const live = item.status === "approved" && price > 0;
  if (item.polarProductId) {
    await updateProduct(item.polarProductId, { name: `Pazar: ${item.title}`, priceCents: price > 0 ? cents(price) : undefined, archived: !live });
    return item.polarProductId;
  }
  if (!live) return null;
  const r = await createProduct({
    name: `Pazar: ${item.title}`,
    description: item.description.slice(0, 500),
    priceCents: cents(price),
    metadata: { marketItem: item.id },
  });
  await db.update(marketItems).set({ polarProductId: r.id }).where(eq(marketItems.id, item.id));
  return r.id;
}
