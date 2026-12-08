import { and, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { PackageTabs, PanelPreview, type PlanCard } from "@/components/home-client";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { faqs } from "@/content/home";
import { db } from "@/db";
import { services, users } from "@/db/schema";
import { afkStats } from "@/lib/afk";
import { getCatalog, type CatalogItem } from "@/lib/catalog";

// Paketler ve istatistikler adminden/veritabanından gelir; sayfa 60 saniyede bir yenilenir.
export const revalidate = 60;

const BASE = process.env.APP_URL ?? "https://hovanodes.com";

const SOFTWARE = [
  "PAPER", "PURPUR", "FABRIC", "FORGE", "NEOFORGE", "SPIGOT", "VELOCITY", "BUNGEECORD", "FOLIA", "VANILLA",
  "BEDROCK", "NODE.JS", "PYTHON", "DISCORD.JS", "DISCORD.PY", "PHP", "WORDPRESS",
];

const FALLBACK: Record<string, PlanCard[]> = {
  minecraft: [
    { name: "Kömür", priceUsd: 0, specs: ["2 GB RAM", "5 GB NVMe", "Otomatik uyku"], badge: "Ücretsiz", href: "/kayit", cta: "Ücretsiz başla" },
    { name: "Demir", priceUsd: 4.99, specs: ["4 GB RAM", "25 GB NVMe", "7/24 aktif"], href: "/kayit", cta: "Paketi seç" },
    { name: "Altın", priceUsd: 8.99, specs: ["8 GB RAM", "50 GB NVMe", "7/24 aktif"], popular: true, href: "/kayit", cta: "Paketi seç" },
    { name: "Elmas", priceUsd: 16.99, specs: ["16 GB RAM", "100 GB NVMe", "7/24 aktif"], href: "/kayit", cta: "Paketi seç" },
  ],
};

function specsOf(c: CatalogItem): string[] {
  const s = c.specs as Record<string, unknown>;
  const n = (v: unknown) => Number(v ?? 0);
  const gb = (mb: unknown) => (n(mb) >= 1024 ? `${+(n(mb) / 1024).toFixed(1)} GB` : `${n(mb)} MB`);
  switch (c.category) {
    case "minecraft":
      return [`${gb(s.memory)} RAM`, `%${n(s.cpu)} CPU`, `${gb(s.disk)} NVMe`, c.isFree ? "Otomatik uyku" : "7/24 aktif"];
    case "discord_bot":
      return [`${gb(s.memory)} RAM`, `${gb(s.disk)} disk`, String(s.runtime ?? "Node.js / Python"), "7/24 açık"];
    case "web_hosting":
      return [`${n(s.sites) || 1} web sitesi`, `${n(s.diskGb)} GB NVMe`, "Ücretsiz SSL", "Plesk panel"];
    case "afk":
      return [`${n(s.bots) || 1} AFK bot`, ...(Array.isArray(s.features) ? (s.features as string[]) : ["7/24 çevrimiçi"])];
  }
}

async function loadData() {
  const catalog = await getCatalog();
  const groups: Record<string, PlanCard[]> = {};
  for (const c of catalog) {
    (groups[c.category] ??= []).push({
      name: c.name,
      priceUsd: c.isFree ? 0 : c.monthlyUsd,
      specs: specsOf(c),
      badge: c.isFree ? "Ücretsiz" : undefined,
      popular: (c.specs as { popular?: boolean }).popular === true,
      href: c.isFree ? (c.category === "afk" ? "/afk/panel" : "/panel/ucretsiz") : "/siparis/" + c.slug,
      cta: c.isFree ? "Ücretsiz başla" : "Paketi seç",
    });
  }

  let stats = { users: 0, total: 0, active: 0, listed: [] as { id: string; title: string | null; players: number | null; max: number | null }[] };
  try {
    const [[u], [t], [a], listed] = await Promise.all([
      db.select({ n: sql<number>`count(*)` }).from(users),
      db.select({ n: sql<number>`count(*)` }).from(services),
      db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "active")),
      db
        .select({ id: services.id, title: services.listingTitle, players: services.playersOnline, max: services.playersMax })
        .from(services)
        .where(and(eq(services.listed, true), inArray(services.status, ["active"])))
        .orderBy(desc(services.playersOnline))
        .limit(4),
    ]);
    stats = { users: Number(u.n), total: Number(t.n), active: Number(a.n), listed };
  } catch {
    // veritabanı yok (build sırasında)
  }
  const afk = await afkStats();
  return { groups: Object.keys(groups).length ? groups : FALLBACK, stats, afkOnline: afk?.online ?? 0 };
}

const FEATURES = [
  { icon: "⛏", title: "Tek tıkla eklenti ve mod", text: "Modrinth'teki binlerce eklenti, mod ve modpack'i panelden aratıp tek tıkla kur." },
  { icon: "🛡", title: "DDoS koruması", text: "Saldırı anında oyun kesilmez, ping sıçramaz. Türkiye lokasyonu ile düşük gecikme." },
  { icon: "⏱", title: "3 saat Premium deneme", text: "Üst paketleri kart bilgisi vermeden 3 saat boyunca ücretsiz dene." },
  { icon: "🤖", title: "7/24 AFK bot", text: "Bilgisayarın kapalıyken bile hesabın sunucuda kalsın. Makro, anti-AFK, canlı görüntü." },
  { icon: "📣", title: "Ücretsiz vitrin", text: "Sunucunu topluluk listesine ekle, oyuncular seni bulsun." },
  { icon: "💾", title: "Yedekler", text: "Tek tıkla yedek al, indir ve geri yükle. Haritan güvende." },
  { icon: "🛒", title: "Pazar yeri", text: "Harita, skript ve konfiglerini sat ya da topluluğun hazırladıklarını al." },
  { icon: "💬", title: "Türkçe destek", text: "Site içi destek talebi ve Discord üzerinden hızlı yardım." },
];

const COMPARE: [string, string, string][] = [
  ["Kalıcı ücretsiz sunucu", "Var", "Yok ya da 1 haftalık"],
  ["Port ve slot ücreti", "Yok", "Ek ücret"],
  ["Tek tıkla eklenti/mod kurulumu", "Var", "Çoğunda yok"],
  ["7/24 AFK bot hizmeti", "Aynı hesapta", "Ayrı site"],
  ["Premium deneme", "3 saat ücretsiz", "Yok"],
  ["Yenilemede zam", "Yok", "Sık görülür"],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Hova Nodes", url: BASE, logo: BASE + "/logo.png" },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ],
};

export default async function Home() {
  const { groups, stats, afkOnline } = await loadData();
  const fmt = (n: number) => n.toLocaleString("tr-TR");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="grid-bg absolute inset-0" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-md border border-border-2 bg-surface px-3 py-1 text-xs text-muted">
                <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                {fmt(stats.active)} aktif sunucu kesintisiz yayında
              </span>
              <h1 className="mt-6 text-4xl leading-tight sm:text-5xl">
                İster <span className="text-accent">0 ₺</span> kalıcı ücretsiz,
                <br />
                ister tam güç Premium.
              </h1>
              <p className="mt-6 max-w-xl text-lg text-muted">
                Minecraft sunucun, Discord botun, web siten ve 7/24 AFK botun tek hesapta, tek panelde. Türkiye lokasyonu, DDoS koruması ve ~30 saniyede kurulum.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/kayit" className="btn-mc px-6 py-3 text-base">0 ₺ Sunucu Başlat</Link>
                <Link href="#paketler" className="btn-mc-ghost px-6 py-3 text-base">Paketler</Link>
              </div>
              <ul className="mt-8 grid gap-2 text-sm text-muted sm:grid-cols-2">
                {["Kredi kartı gerekmez", "Anında otomatik kurulum", "Tek tıkla eklenti ve mod", "DDoS koruması"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><span className="text-accent">✔</span> {t}</li>
                ))}
              </ul>
            </div>
            <PanelPreview />
          </div>
        </section>

        {/* İstatistikler */}
        <section className="border-y border-border bg-surface/60">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-6 py-8 text-center sm:grid-cols-4">
            {[
              [fmt(stats.users), "Kayıtlı kullanıcı"],
              [fmt(stats.total), "Kurulan sunucu"],
              [fmt(stats.active), "Aktif sunucu"],
              [fmt(afkOnline), "Çevrimiçi AFK bot"],
            ].map(([v, l]) => (
              <div key={l}>
                <p className="font-display text-3xl text-accent">{v}</p>
                <p className="mt-1 text-xs uppercase tracking-wide text-muted">{l}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Yazılım şeridi */}
        <section className="overflow-hidden py-8" aria-label="Desteklenen yazılımlar">
          <div className="marquee gap-3">
            {[...SOFTWARE, ...SOFTWARE].map((s, i) => (
              <span key={i} className="rounded-md border border-border bg-surface px-4 py-2 font-display text-sm text-muted">
                {s}
              </span>
            ))}
          </div>
        </section>

        {/* Hizmetler */}
        <section className="mx-auto max-w-6xl px-6 py-16">
          <p className="text-center text-xs font-semibold uppercase tracking-widest text-accent">Hizmetler</p>
          <h2 className="mt-2 text-center text-3xl">Ne barındırırsan barındır, tek panelden yönet</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Minecraft Sunucusu", "Paper'dan Forge'a tüm yazılımlar tek tıkla. Kalıcı ücretsiz paket.", "#paketler"],
              ["Discord Bot Hosting", "Node.js ve Python botların 7/24 açık. Dosyanı yükle, başlat.", "#paketler"],
              ["Web Hosting", "Plesk panel, ücretsiz SSL, e-posta ve tek tıkla WordPress.", "#paketler"],
              ["AFK Bot", "Minecraft hesabın sen yokken de oyunda. Makro ve canlı görüntü.", "/afk"],
            ].map(([t, d, h]) => (
              <Link key={t} href={h} className="card-mc block p-5 transition hover:border-accent-3">
                <h3 className="font-display text-lg">{t}</h3>
                <p className="mt-2 text-sm text-muted">{d}</p>
                <p className="mt-4 text-sm text-accent">Paketleri gör →</p>
              </Link>
            ))}
          </div>
        </section>

        <div className="grass" aria-hidden />

        {/* Paketler */}
        <section id="paketler" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-16">
          <p className="text-center text-xs font-semibold uppercase tracking-widest text-accent">Paketler</p>
          <h2 className="mt-2 text-center text-3xl">Her bütçeye şeffaf paketler</h2>
          <p className="mx-auto mb-10 mt-3 max-w-2xl text-center text-muted">
            Port ücreti, slot kilidi ya da yenilemede gizli zam yok. Fiyatları sağ üstten TL veya USD olarak görebilirsin.
          </p>
          <PackageTabs groups={groups} />
        </section>

        {/* Özellikler */}
        <section id="ozellikler" className="border-y border-border bg-surface/60">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <p className="text-center text-xs font-semibold uppercase tracking-widest text-accent">Özellikler</p>
            <h2 className="mt-2 text-center text-3xl">Oyuncunun halinden anlayan altyapı</h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <div key={f.title} className="card-mc p-5">
                  <span className="text-2xl" aria-hidden>{f.icon}</span>
                  <h3 className="mt-3 font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Karşılaştırma */}
        <section className="mx-auto max-w-4xl px-6 py-16">
          <p className="text-center text-xs font-semibold uppercase tracking-widest text-accent">Karşılaştırma</p>
          <h2 className="mt-2 text-center text-3xl">Net karşılaştırma</h2>
          <div className="card-mc mt-10 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-background/60 text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Özellik</th>
                  <th className="px-4 py-3 font-medium text-accent">Hova Nodes</th>
                  <th className="px-4 py-3 font-medium">Diğer firmalar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {COMPARE.map(([f, us, them]) => (
                  <tr key={f}>
                    <td className="px-4 py-3">{f}</td>
                    <td className="px-4 py-3 font-semibold text-accent">✔ {us}</td>
                    <td className="px-4 py-3 text-muted">{them}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Vitrin */}
        {stats.listed.length > 0 && (
          <section className="mx-auto max-w-6xl px-6 pb-16">
            <div className="flex items-end justify-between">
              <h2 className="text-2xl">Topluluk vitrini</h2>
              <Link href="/sunucular" className="text-sm text-accent">Tüm sunucular →</Link>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stats.listed.map((s) => (
                <Link key={s.id} href={`/sunucular/${s.id}`} className="card-mc p-4">
                  <p className="font-semibold">{s.title}</p>
                  <p className="mt-1 text-sm text-accent">{s.players ?? 0} / {s.max ?? "?"} oyuncu</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* SSS */}
        <section id="sss" className="mx-auto max-w-3xl scroll-mt-20 px-6 py-16">
          <h2 className="text-center text-3xl">Sıkça sorulan sorular</h2>
          <div className="card-mc mt-8 divide-y divide-border">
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
          <div className="card-mc relative overflow-hidden p-10 text-center">
            <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
            <div className="relative">
              <h2 className="text-3xl">Sunucunu 30 saniyede aç</h2>
              <p className="mt-2 text-muted">Üye ol, e-postanı onayla, kalıcı ücretsiz Minecraft sunucun hazır.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/kayit" className="btn-mc px-6 py-3">Ücretsiz başla</Link>
                <Link href="/panel/destek" className="btn-mc-ghost px-6 py-3">Destek</Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
