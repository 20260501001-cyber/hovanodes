import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { placeOrder } from "@/app/panel/actions";
import { ActionForm } from "@/components/action-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SubdomainInput } from "@/components/subdomain-input";
import { Card, Field, Input, Select } from "@/components/ui";
import { subdomainDomain } from "@/lib/cloudflare";
import { db } from "@/db";
import { products } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { CYCLES, formatTry, formatUsd, getTryRate, type Cycle } from "@/lib/currency";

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
  if (product.isFree) redirect("/panel/ucretsiz");
  const user = await getCurrentUser();
  const rate = await getTryRate();
  const domain = product.category === "minecraft" ? await subdomainDomain() : null;
  const cycles = (Object.keys(CYCLES) as Cycle[]).filter((c) => product.pricesUsd[c] && product.polarProductIds[c]);
  const specs = product.specs as { memory?: number; cpu?: number; disk?: number; servicePlan?: string };

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Siparişini yapılandır</p>
        <h1 className="mt-2 text-3xl">{product.name}</h1>
        {product.description && <p className="mt-2 text-muted">{product.description}</p>}
        {specs.memory && (
          <p className="mt-2 text-sm text-muted">
            {specs.memory / 1024} GB RAM · %{specs.cpu} CPU · {(specs.disk ?? 0) / 1024} GB disk
          </p>
        )}
        <div className="mt-8">
          <Card>
            {cycles.length === 0 ? (
              <p className="text-sm text-muted">Bu paket şu an satışta değil.</p>
            ) : (
              <ActionForm action={placeOrder} submit={user ? "Ödemeye geç" : "Giriş yap ve devam et"}>
                <input type="hidden" name="slug" value={product.slug} />
                <Field label="Ödeme dönemi">
                  <Select name="cycle" defaultValue={cycles[0]}>
                    {cycles.map((c) => (
                      <option key={c} value={c}>
                        {CYCLES[c].label}: {formatUsd(product.pricesUsd[c])} ({formatTry(product.pricesUsd[c], rate)})
                      </option>
                    ))}
                  </Select>
                </Field>
                {domain && (
                  <Field label="Bağlantı adresi" hint="Oyuncularının sunucuna bağlanırken kullanacağı adres">
                    <SubdomainInput domain={domain} required />
                  </Field>
                )}
                {product.category === "web_hosting" && (
                  <Field label="Alan adı" hint="Alan adınızın DNS kayıtlarını bize yönlendirmeniz gerekir.">
                    <Input name="domain" placeholder="siteniz.com" required />
                  </Field>
                )}
                <Field label="Kupon kodu (varsa)"><Input name="coupon" /></Field>
                <p className="text-xs text-muted">
                  Ödeme Polar güvenli ödeme sayfasında USD olarak alınır. TL tutarı bilgilendirme amaçlıdır.
                </p>
              </ActionForm>
            )}
          </Card>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
