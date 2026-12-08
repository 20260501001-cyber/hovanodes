import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Money } from "@/components/currency";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/db";
import { marketItems, marketPurchases, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fmtSize, MARKET_CATEGORIES } from "@/lib/market";
import { buyItem } from "../actions";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  const [row] = await db
    .select({ item: marketItems, seller: users.name })
    .from(marketItems)
    .innerJoin(users, eq(marketItems.sellerId, users.id))
    .where(and(eq(marketItems.slug, slug), eq(marketItems.status, "approved")));
  return row;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const row = await load((await params).slug);
  return row ? { title: row.item.title, description: row.item.description.slice(0, 160) } : {};
}

export default async function MarketItem({ params }: { params: Promise<{ slug: string }> }) {
  const row = await load((await params).slug);
  if (!row) notFound();
  const { item, seller } = row;
  const user = await getCurrentUser();
  const owned =
    user &&
    (user.id === item.sellerId ||
      (
        await db
          .select({ id: marketPurchases.id })
          .from(marketPurchases)
          .where(and(eq(marketPurchases.itemId, item.id), eq(marketPurchases.buyerId, user.id)))
      ).length > 0);
  const price = Number(item.priceUsd);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-6 py-14 md:grid-cols-[1fr_320px]">
        <div>
          <Link href="/pazar" className="text-sm text-muted hover:text-foreground">← Pazar yeri</Link>
          <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-accent">
            {MARKET_CATEGORIES[item.category] ?? item.category}
          </p>
          <h1 className="mt-2 text-3xl">{item.title}</h1>
          <p className="mt-2 text-sm text-muted">Satıcı: {seller} · {item.sales} satış</p>
          <div className="mt-6 whitespace-pre-wrap leading-relaxed text-foreground/90">{item.description}</div>
        </div>
        <aside className="card-mc h-fit space-y-4 p-6">
          <p className="text-3xl font-bold">{price === 0 ? "Ücretsiz" : <Money usd={price} />}</p>
          <p className="text-sm text-muted">{item.fileName} · {fmtSize(item.fileSize)}</p>
          {!user ? (
            <Link href={`/giris?next=/pazar/${item.slug}`} className="btn-mc w-full">Satın almak için giriş yap</Link>
          ) : owned ? (
            <a href={`/api/market/${item.id}/download`} className="btn-mc w-full">İndir</a>
          ) : (
            <>
              <p className="text-sm text-muted">
                Bakiyen: <Money usd={Number(user.balanceUsd)} />{" "}
                <Link href="/panel/bakiye" className="text-accent underline">yükle</Link>
              </p>
              <ActionForm action={buyItem} submit={price === 0 ? "Ücretsiz al" : "Bakiye ile satın al"} buttonClass="btn-mc w-full">
                <input type="hidden" name="itemId" value={item.id} />
              </ActionForm>
            </>
          )}
          <p className="text-xs text-muted">Dijital ürünlerde indirme sonrası iade yapılmaz. Sorun olursa destek talebi aç.</p>
        </aside>
      </main>
      <SiteFooter />
    </>
  );
}
