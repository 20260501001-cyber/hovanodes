import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { faqs, features, minecraftPlans as staticMc, TRY_RATE, webPlans as staticWeb } from "@/content/home";
import { getCatalog } from "@/lib/catalog";
import { getTryRate } from "@/lib/currency";

// Paketler adminden yönetilir; sayfa 60 saniyede bir yenilenir. Veritabanı yoksa örnek paketler gösterilir.
export const revalidate = 60;

type McPlan = { name: string; ram: number; cpu: number; disk: number; priceUsd: number; note?: string; popular?: boolean; href: string };
type WebPlan = { name: string; sites: number; disk: number; priceUsd: number; href: string };

async function plans(): Promise<{ mc: McPlan[]; web: WebPlan[] }> {
  const catalog = await getCatalog();
  if (!catalog.length) {
    return {
      mc: staticMc.map((p) => ({ ...p, href: "/kayit" })),
      web: staticWeb.map((p) => ({ ...p, href: "/kayit" })),
    };
  }
  const n = (v: unknown) => Number(v ?? 0);
  return {
    mc: catalog
      .filter((c) => c.category === "minecraft")
      .map((c) => ({
        name: c.name,
        ram: n(c.specs.memory) / 1024,
        cpu: n(c.specs.cpu),
        disk: n(c.specs.disk) / 1024,
        priceUsd: c.isFree ? 0 : c.monthlyUsd,
        note: c.isFree ? "Yeni üyelere 1 adet" : undefined,
        popular: c.specs.popular === true,
        href: c.isFree ? "/panel/ucretsiz" : "/siparis/" + c.slug,
      })),
    web: catalog
      .filter((c) => c.category === "web_hosting")
      .map((c) => ({ name: c.name, sites: n(c.specs.sites) || 1, disk: n(c.specs.diskGb), priceUsd: c.monthlyUsd, href: "/siparis/" + c.slug })),
  };
}

const BASE = process.env.APP_URL ?? "https://hovanodes.com";
const usd = (n: number) => "$" + n.toFixed(2);
const tl = (n: number, rate: number) => "≈ ₺" + Math.round(n * rate).toLocaleString("tr-TR");

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Hova Nodes", url: BASE, logo: BASE + "/logo.png" },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
};

function Price({ value, rate }: { value: number; rate: number }) {
  if (value === 0) return <p className="text-3xl font-bold">Ücretsiz</p>;
  return (
    <div>
      <p className="text-3xl font-bold">
        {usd(value)}
        <span className="text-base font-normal text-muted">/ay</span>
      </p>
      <p className="text-sm text-muted">{tl(value, rate)}</p>
    </div>
  );
}

const btnPrimary = "rounded-lg bg-accent px-6 py-3 font-medium text-background hover:opacity-90";
const btnCard = "mt-6 rounded-lg border border-border py-2 text-center text-sm font-medium hover:bg-background";

export default async function Home() {
  const { mc: minecraftPlans, web: webPlans } = await plans();
  const rate = await getTryRate().catch(() => TRY_RATE);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="grid-bg absolute inset-0" aria-hidden />
          <div className="relative mx-auto max-w-6xl px-6 py-28 text-center">
            <span className="rounded-full border border-border bg-surface px-4 py-1 text-sm text-muted">
              Yeni üyelere 1 ücretsiz Minecraft sunucusu
            </span>
            <h1 className="mx-auto mt-6 max-w-3xl text-5xl font-bold tracking-tight sm:text-6xl">
              Türkiye&apos;nin hızlı Minecraft sunucu kiralama hizmeti
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">
              Türkiye lokasyonu, DDoS koruması ve anında kurulum. Sunucunu saniyeler içinde aç, konsol ve dosyalarını
              tek panelden yönet.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-4">
              <Link href="/kayit" className={btnPrimary}>
                Ücretsiz sunucunu al
              </Link>
              <Link href="#minecraft" className="rounded-lg border border-border px-6 py-3 font-medium hover:bg-surface">
                Paketleri incele
              </Link>
            </div>
          </div>
        </section>

        {/* Minecraft paketleri */}
        <section id="minecraft" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-20">
          <h2 className="text-3xl font-bold">Minecraft sunucu paketleri</h2>
          <p className="mt-2 text-muted">Paper, Spigot, Forge, Fabric ve daha fazlası. Tüm paketlerde DDoS koruması.</p>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {minecraftPlans.map((p) => (
              <article
                key={p.name}
                className={
                  "flex flex-col rounded-2xl border bg-surface p-6 " + (p.popular ? "border-accent" : "border-border")
                }
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  {p.popular && (
                    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-background">
                      Popüler
                    </span>
                  )}
                </div>
                <div className="mt-4">
                  <Price value={p.priceUsd} rate={rate} />
                </div>
                <ul className="mt-6 flex-1 space-y-2 text-sm text-muted">
                  <li>{p.ram} GB RAM</li>
                  <li>%{p.cpu} CPU</li>
                  <li>{p.disk} GB NVMe disk</li>
                  {p.note && <li>{p.note}</li>}
                </ul>
                <Link
                  href={p.href}
                  className={btnCard}
                >
                  {p.priceUsd === 0 ? "Ücretsiz al" : "Satın al"}
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* Web hosting */}
        <section id="web-hosting" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-20">
          <h2 className="text-3xl font-bold">Web hosting</h2>
          <p className="mt-2 text-muted">Plesk panelli, ücretsiz SSL ve e-posta hesaplı paylaşımlı hosting.</p>
          <div className="mt-10 grid gap-6 sm:grid-cols-3">
            {webPlans.map((p) => (
              <article key={p.name} className="flex flex-col rounded-2xl border border-border bg-surface p-6">
                <h3 className="text-lg font-semibold">{p.name}</h3>
                <div className="mt-4">
                  <Price value={p.priceUsd} rate={rate} />
                </div>
                <ul className="mt-6 flex-1 space-y-2 text-sm text-muted">
                  <li>{p.sites} web sitesi</li>
                  <li>{p.disk} GB NVMe disk</li>
                  <li>Ücretsiz SSL</li>
                </ul>
                <Link href={p.href} className={btnCard}>
                  Satın al
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* Özellikler */}
        <section id="ozellikler" className="scroll-mt-20 border-y border-border bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="text-3xl font-bold">Neden Hova Nodes?</h2>
            <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => (
                <div key={f.title}>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SSS */}
        <section id="sss" className="mx-auto max-w-3xl scroll-mt-20 px-6 py-20">
          <h2 className="text-3xl font-bold">Sıkça sorulan sorular</h2>
          <div className="mt-8 divide-y divide-border rounded-2xl border border-border">
            {faqs.map((f) => (
              <details key={f.q} className="p-5">
                <summary className="cursor-pointer font-medium">{f.q}</summary>
                <p className="mt-3 text-sm text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Çağrı */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <div className="rounded-2xl border border-border bg-surface p-10 text-center">
            <h2 className="text-3xl font-bold">Sunucunu bugün aç</h2>
            <p className="mt-2 text-muted">Üye ol, e-postanı onayla, ücretsiz Minecraft sunucun hazır.</p>
            <Link href="/kayit" className={"mt-6 inline-block " + btnPrimary}>
              Ücretsiz başla
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
