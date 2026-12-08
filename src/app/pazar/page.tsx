import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Money } from "@/components/currency";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/db";
import { marketItems, users } from "@/db/schema";
import { MARKET_CATEGORIES } from "@/lib/market";
import { getBool } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Minecraft Pazar Yeri: Harita, Eklenti Ayarı, Skript",
  description: "Topluluğun hazırladığı Minecraft haritaları, eklenti ayarları, skriptler ve modpackler. Satın al, sunucuna kur.",
};

export default async function Market({ searchParams }: { searchParams: Promise<{ kategori?: string }> }) {
  const { kategori } = await searchParams;
  const enabled = await getBool("market.enabled");
  const rows = enabled
    ? await db
        .select({ item: marketItems, seller: users.name })
        .from(marketItems)
        .innerJoin(users, eq(marketItems.sellerId, users.id))
        .where(
          kategori && kategori in MARKET_CATEGORIES
            ? and(eq(marketItems.status, "approved"), eq(marketItems.category, kategori))
            : eq(marketItems.status, "approved"),
        )
        .orderBy(desc(marketItems.sales), desc(marketItems.createdAt))
        .limit(120)
    : [];
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-14 sm:px-10">
        <p className="text-[15px] font-medium text-muted">Pazar yeri</p>
        <h1 className="mt-2 text-[34px] font-extrabold tracking-tight sm:text-[44px]">Topluluğun ürettikleri</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Haritalar, eklenti ayarları, skriptler ve modpackler. Kendi işini de satabilirsin:{" "}
          <Link href="/panel/pazar" className="text-accent underline">satıcı paneli</Link>.
        </p>
        {!enabled ? (
          <p className="mt-10 text-muted">Pazar yeri şu an kapalı.</p>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap gap-2 text-sm">
              <Link href="/pazar" className={!kategori ? "btn-mc" : "btn-mc-ghost"}>Tümü</Link>
              {Object.entries(MARKET_CATEGORIES).map(([k, v]) => (
                <Link key={k} href={`/pazar?kategori=${k}`} className={kategori === k ? "btn-mc" : "btn-mc-ghost"}>
                  {v}
                </Link>
              ))}
            </div>
            {rows.length === 0 ? (
              <p className="mt-10 text-muted">Henüz ürün yok. İlk satıcı sen ol!</p>
            ) : (
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map(({ item, seller }) => (
                  <Link key={item.id} href={`/pazar/${item.slug}`} className="card-mc block p-5 transition hover:-translate-y-0.5">
                    <p className="text-xs text-accent">{MARKET_CATEGORIES[item.category] ?? item.category}</p>
                    <h2 className="mt-1 font-semibold">{item.title}</h2>
                    <p className="mt-2 line-clamp-2 text-sm text-muted">{item.description}</p>
                    <div className="mt-4 flex items-center justify-between text-sm">
                      <span className="text-muted">{seller} · {item.sales} satış</span>
                      <span className="font-semibold">
                        {Number(item.priceUsd) === 0 ? "Ücretsiz" : <Money usd={Number(item.priceUsd)} />}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
