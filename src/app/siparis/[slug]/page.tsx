import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { OrderForm } from "@/components/order-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/db";
import { products } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { subdomainDomain } from "@/lib/cloudflare";
import { getTryRate } from "@/lib/currency";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  const [p] = await db.select().from(products).where(and(eq(products.slug, slug), eq(products.visible, true)));
  return p;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await load((await params).slug);
  return { title: p ? `${p.name} sipariş` : "Sipariş" };
}

export default async function OrderPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await load(slug);
  if (!product) notFound();
  if (product.isFree) redirect(product.category === "afk" ? "/afk/panel" : "/panel/ucretsiz");
  // Giriş yapmış kullanıcı siparişini panel içinde tamamlar.
  if (await getCurrentUser()) redirect(`/panel/market/${product.slug}`);
  const rate = await getTryRate().catch(() => 34);
  const domain = product.category === "minecraft" ? await subdomainDomain() : null;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <Link href="/#paketler" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
          <Icon name="arrow" className="h-4 w-4 rotate-180" /> Tüm paketler
        </Link>
        <h1 className="mt-4 text-[34px] font-bold leading-tight tracking-tight sm:text-[42px]">{product.name}</h1>
        <p className="mb-8 mt-2 text-[17px] text-muted">Dönemi seç ve devam et. Hesabın yoksa bir sonraki adımda birkaç saniyede açabilirsin.</p>
        <OrderForm product={product} rate={rate} domain={domain} loggedIn={false} />
      </main>
      <SiteFooter />
    </>
  );
}
