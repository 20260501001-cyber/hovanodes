// Örnek paketleri ekler (varsa atlar). Fiyat ve Polar ID'lerini sonra adminden düzenleyin.
import { db } from "../src/db";
import { products } from "../src/db/schema";

type NewProduct = typeof products.$inferInsert;

const mc = (slug: string, name: string, memory: number, cpu: number, disk: number, price: number, extra: object = {}): NewProduct => ({
  category: "minecraft" as const,
  slug,
  name,
  specs: { nestId: 1, eggId: 3, memory, cpu, disk, databases: 1, backups: 2, ...extra },
  pricesUsd: price ? { monthly: price } : ({} as Record<string, number>),
  polarProductIds: {},
  isFree: price === 0,
  sortOrder: memory,
});

async function main() {
  const rows: NewProduct[] = [
      { ...mc("mc-ucretsiz", "Ücretsiz", 2048, 50, 5120, 0), specs: { nestId: 1, eggId: 3, memory: 2048, cpu: 50, disk: 5120, databases: 0, backups: 0 } },
      mc("mc-tas", "Taş", 4096, 100, 25600, 4.99),
      mc("mc-demir", "Demir", 8192, 200, 51200, 8.99, { popular: true }),
      mc("mc-elmas", "Elmas", 16384, 400, 102400, 16.99),
      { category: "web_hosting" as const, slug: "web-baslangic", name: "Başlangıç", specs: { servicePlan: "Default Domain", sites: 1, diskGb: 10 }, pricesUsd: { monthly: 1.99 }, polarProductIds: {}, sortOrder: 100 },
      { category: "web_hosting" as const, slug: "web-pro", name: "Pro", specs: { servicePlan: "Default Domain", sites: 5, diskGb: 30 }, pricesUsd: { monthly: 3.99 }, polarProductIds: {}, sortOrder: 101 },
  ];
  await db.insert(products).values(rows).onConflictDoNothing();
  console.log("Örnek paketler eklendi.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
