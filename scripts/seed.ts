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
      // Discord bot: egg ID'lerini kendi panelindeki Node.js / Python egg'lerine göre adminden düzelt
      { category: "discord_bot" as const, slug: "bot-node", name: "Bot Node.js", specs: { nestId: 5, eggId: 15, memory: 512, cpu: 50, disk: 2048, runtime: "Node.js" }, pricesUsd: { monthly: 1.49 }, polarProductIds: {}, sortOrder: 200 },
      { category: "discord_bot" as const, slug: "bot-python", name: "Bot Python", specs: { nestId: 5, eggId: 16, memory: 512, cpu: 50, disk: 2048, runtime: "Python" }, pricesUsd: { monthly: 1.49 }, polarProductIds: {}, sortOrder: 201 },
      // AFK: afkPlan değeri AFK servisindeki plan ID'si (free, starter, plus, pro)
      { category: "afk" as const, slug: "afk-ucretsiz", name: "AFK Ücretsiz", isFree: true, specs: { afkPlan: "free", bots: 1, features: ["12 saatlik oturum", "Anti-AFK"] }, pricesUsd: {}, polarProductIds: {}, sortOrder: 300 },
      { category: "afk" as const, slug: "afk-starter", name: "AFK Starter", specs: { afkPlan: "starter", bots: 1, features: ["7/24 çevrimiçi", "Envanter", "Discord bildirimi"] }, pricesUsd: { monthly: 2.99 }, polarProductIds: {}, sortOrder: 301 },
      { category: "afk" as const, slug: "afk-plus", name: "AFK Plus", specs: { afkPlan: "plus", bots: 5, popular: true, features: ["Hareket ve makro", "Proxy desteği", "Canlı görüntü"] }, pricesUsd: { monthly: 5.99 }, polarProductIds: {}, sortOrder: 302 },
      { category: "afk" as const, slug: "afk-pro", name: "AFK Pro", specs: { afkPlan: "pro", bots: 15, features: ["Sınırsız sunucu ve makro", "Eşya tutma", "Öncelikli destek"] }, pricesUsd: { monthly: 9.99 }, polarProductIds: {}, sortOrder: 303 },
  ];
  await db.insert(products).values(rows).onConflictDoNothing();
  console.log("Örnek paketler eklendi.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
