import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { OrderForm } from "@/components/order-form";
import { PageTitle } from "@/components/ui";
import { db } from "@/db";
import { products } from "@/db/schema";
import { subdomainDomain } from "@/lib/cloudflare";
import { getTryRate } from "@/lib/currency";
import { defaultSoftwareId, softwareFor } from "@/lib/software";
import { javaVersions } from "@/lib/mc-versions";

export const metadata = { title: "Sipariş" };

export default async function PanelOrder({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [product] = await db.select().from(products).where(and(eq(products.slug, slug), eq(products.visible, true)));
  if (!product) notFound();
  if (product.isFree) redirect(product.category === "afk" ? "/afk/panel" : "/panel/ucretsiz");
  const rate = await getTryRate().catch(() => 34);
  const domain = product.category === "minecraft" ? await subdomainDomain() : null;
  const software = await softwareFor(product);
  const versions = software.some((s) => s.versionVariable) ? await javaVersions() : [];
  return (
    <>
      <Link href="/panel/market" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
        <Icon name="arrow" className="h-4 w-4 rotate-180" /> Market
      </Link>
      <PageTitle description="Dönemi seç, gerekli bilgileri gir ve güvenli ödeme sayfasına geç.">{product.name}</PageTitle>
      <OrderForm product={product} rate={rate} domain={domain} loggedIn software={software} defaultSoftware={defaultSoftwareId(product, software)} versions={versions} />
    </>
  );
}
