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
import { Icon } from "@/components/icons";
import { hasSetting } from "@/lib/settings";
import { buyItem, buyItemCard } from "../actions";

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

export default async function MarketItem({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ odeme?: string }> }) {
  const row = await load((await params).slug);
  const { odeme } = await searchParams;
  const cardPay = await hasSetting("polar.accessToken");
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
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4">
        <section className="shell-panel px-6 py-10 sm:px-12 sm:py-12">
          <Link href="/pazar" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
            <Icon name="arrow" className="h-4 w-4 rotate-180" /> Pazar yeri
          </Link>
          <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,1fr)_340px]">
            <div>
              <span className="rounded-lg bg-surface-2 px-2.5 py-1 text-[13px] font-medium text-muted">{MARKET_CATEGORIES[item.category] ?? item.category}</span>
              <h1 className="mt-4 text-[28px] font-bold leading-tight tracking-tight sm:text-[40px]">{item.title}</h1>
              <p className="mt-2 text-[14px] text-muted">
                {seller ?? "Satıcı"} tarafından · {item.sales} satış
              </p>
              <div className="mt-8 whitespace-pre-wrap text-[16px] leading-relaxed text-foreground/85">{item.description}</div>
            </div>
            <aside className="card-mc h-fit space-y-5 p-6">
              {odeme === "tamam" && (
                <p className="rounded-xl border border-accent/25 bg-accent/[0.07] px-3.5 py-2.5 text-sm text-accent">
                  Ödemen alındı. Onaylandığında indirme düğmesi burada açılır; sayfayı birkaç saniye sonra yenile.
                </p>
              )}
              <div>
                <p className="text-[28px] font-bold leading-none tracking-tight">{price === 0 ? "Ücretsiz" : <Money usd={price} />}</p>
                <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                  <Icon name="file" className="h-4 w-4" /> {item.fileName} · {fmtSize(item.fileSize)}
                </p>
              </div>
              {!user ? (
                <Link href={`/giris?next=/pazar/${item.slug}`} className="btn-mc w-full !h-10">Satın almak için giriş yap</Link>
              ) : owned ? (
                <a href={`/api/market/${item.id}/download`} className="btn-mc w-full !h-10"><Icon name="download" /> Dosyayı indir</a>
              ) : price === 0 ? (
                <ActionForm action={buyItem} submit="Ücretsiz al" buttonClass="btn-mc w-full !h-10">
                  <input type="hidden" name="itemId" value={item.id} />
                </ActionForm>
              ) : (
                <div className="space-y-3">
                  {cardPay && (
                    <ActionForm action={buyItemCard} submit="Kartla satın al" buttonClass="btn-mc w-full !h-10">
                      <input type="hidden" name="itemId" value={item.id} />
                    </ActionForm>
                  )}
                  <ActionForm action={buyItem} submit="Bakiye ile satın al" buttonClass={(cardPay ? "btn-mc-ghost" : "btn-mc") + " w-full !h-10"}>
                    <input type="hidden" name="itemId" value={item.id} />
                  </ActionForm>
                  <p className="text-center text-sm text-muted">
                    Bakiyen: <Money usd={Number(user.balanceUsd)} />
                  </p>
                </div>
              )}
              <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted">
                Dijital ürünlerde indirme sonrası iade yapılmaz. Dosya açıklamadakiyle uyuşmazsa destek talebi aç, inceleyelim.
              </p>
            </aside>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
