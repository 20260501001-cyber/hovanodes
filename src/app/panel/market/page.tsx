import { PackageTabs, type PlanCard } from "@/components/home-client";
import { PageTitle } from "@/components/ui";
import { getCatalog, specsOf } from "@/lib/catalog";

export const metadata = { title: "Market" };
export const dynamic = "force-dynamic";

export default async function MarketPage() {
  const catalog = await getCatalog();
  const groups: Record<string, PlanCard[]> = {};
  for (const c of catalog) {
    (groups[c.category] ??= []).push({
      name: c.name,
      priceUsd: c.isFree ? 0 : c.monthlyUsd,
      specs: specsOf(c),
      badge: c.isFree ? "Ücretsiz" : undefined,
      popular: (c.specs as { popular?: boolean }).popular === true,
      href: c.isFree ? (c.category === "afk" ? "/afk/panel" : "/panel/ucretsiz") : "/panel/market/" + c.slug,
      cta: c.isFree ? "Ücretsiz başla" : "Bu paketi seç",
    });
  }
  return (
    <>
      <PageTitle description="Yeni bir sunucu, bot ya da web sitesi için paket seç. Ödeme onaylanınca otomatik kurulur.">Market</PageTitle>
      <div className="card-mc p-6 sm:p-8">
        {catalog.length ? <PackageTabs groups={groups} /> : <p className="py-10 text-center text-muted">Şu an satışta paket yok.</p>}
      </div>
    </>
  );
}
