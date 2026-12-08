import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { Money } from "@/components/currency";
import { PackageTabs, type PlanCard } from "@/components/home-client";
import { Icon, type IconName } from "@/components/icons";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { faqs } from "@/content/home";
import { db } from "@/db";
import { serverSoftware, services, users } from "@/db/schema";
import { afkStats } from "@/lib/afk";
import { getCatalog, specsOf } from "@/lib/catalog";

// Paketler, yazılımlar ve istatistikler her istekte veritabanından okunur; adminde yapılan değişiklik anında yansır.
export const dynamic = "force-dynamic";

const BASE = process.env.APP_URL ?? "https://hovanodes.com";

const SOFTWARE_INFO: [string, string][] = [
  ["Paper", "Eklentili sunucuların standardı"],
  ["Purpur", "Paper + ekstra ayarlar"],
  ["Folia", "Çok çekirdekli büyük haritalar"],
  ["Spigot", "Klasik eklenti desteği"],
  ["Fabric", "Hafif modlar, hızlı güncelleme"],
  ["Forge", "Büyük mod paketleri"],
  ["NeoForge", "Forge'un yeni nesli"],
  ["Velocity", "Birden çok sunucuyu bağla"],
  ["Vanilla", "Hiç dokunulmamış Minecraft"],
];

const FALLBACK: Record<string, PlanCard[]> = {
  minecraft: [
    { name: "Kömür", priceUsd: 0, specs: ["2 GB RAM", "5 GB NVMe", "Otomatik uyku"], badge: "Ücretsiz", href: "/kayit", cta: "Ücretsiz başla" },
    { name: "Demir", priceUsd: 4.99, specs: ["4 GB RAM", "25 GB NVMe", "7/24 aktif"], href: "/kayit", cta: "Paketi seç" },
    { name: "Altın", priceUsd: 8.99, specs: ["8 GB RAM", "50 GB NVMe", "7/24 aktif"], popular: true, href: "/kayit", cta: "Paketi seç" },
    { name: "Elmas", priceUsd: 16.99, specs: ["16 GB RAM", "100 GB NVMe", "7/24 aktif"], href: "/kayit", cta: "Paketi seç" },
  ],
};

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
      cta: c.isFree ? "Ücretsiz başla" : "Bu paketi seç",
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
  // Adminde eklenen yazılımlar; henüz yoksa tanıtım listesi gösterilir.
  const sw = await db
    .select({ name: serverSoftware.name, description: serverSoftware.description })
    .from(serverSoftware)
    .where(and(eq(serverSoftware.enabled, true), eq(serverSoftware.category, "minecraft")))
    .orderBy(asc(serverSoftware.sortOrder))
    .catch(() => []);
  const software: [string, string][] = sw.length ? sw.map((x) => [x.name, x.description ?? ""]) : SOFTWARE_INFO;
  return { groups: Object.keys(groups).length ? groups : FALLBACK, stats, afkOnline: afk?.online ?? 0, software };
}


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

const REASONS: [string, string, string][] = [
  ["Kalıcı ücretsiz sunucu", "Süre sınırı yok. 10 gün hiç girmezsen silinir, o kadar.", "Genelde 1 haftalık deneme"],
  ["Port ve slot ücreti", "Yok. Oyuncu sınırını sen belirlersin.", "Çoğunda ek ücret"],
  ["Mod ve eklenti kurulumu", "Panelden aratıp tek tıkla kurarsın.", "FTP ile elle yükleme"],
  ["AFK bot", "Aynı hesapta, aynı panelde.", "Ayrı bir siteye üyelik"],
  ["Yenileme fiyatı", "İlk ay neyse sonraki aylar da o.", "İkinci aydan itibaren zam"],
];

/* ---------- Giriş bölümündeki gerçek paket özeti (veritabanından) ---------- */

function HeroPlans({ plans }: { plans: PlanCard[] }) {
  return (
    <div className="card-mc overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <p className="text-[14px] font-semibold">Minecraft paketleri</p>
        <Link href="#paketler" className="text-[13px] text-muted hover:text-foreground">Tümü</Link>
      </div>
      <ul className="divide-y divide-border">
        {plans.slice(0, 4).map((p) => (
          <li key={p.name}>
            <Link href={p.href} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-surface-2">
              <span className="thumb-grass h-9 w-9 shrink-0 rounded-lg" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[14px] font-medium">
                  {p.name}
                  {p.popular && <span className="rounded-full border border-accent/30 px-2 text-[12px] text-accent">Popüler</span>}
                </span>
                <span className="block truncate text-[13px] text-muted">{p.specs.slice(0, 2).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-right text-[14px] font-semibold tabular-nums">
                {p.priceUsd ? (
                  <>
                    <Money usd={p.priceUsd} />
                    <span className="font-normal text-faint"> /ay</span>
                  </>
                ) : (
                  <span className="text-accent">Ücretsiz</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FEATURES: [IconName, string, string][] = [
  ["box", "Eklenti ve mod, tek tıkla", "Modrinth'teki eklenti ve modları panelden ara, sürümünü seç, kur. FTP ile uğraşmak yok."],
  ["globe", "Kendi adresin", "Sunucuyu açarken adını seçersin, oyuncuların IP ezberlemez."],
  ["server", "Canlı konsol", "Logları anlık izle, komut gönder, başlat ve durdur."],
  ["download", "Yedekler", "Tek tıkla yedek al, indir ya da geri yükle."],
  ["gear", "Yazılım ve sürüm", "Paper, Fabric, Forge ve diğerleri. Sürümü kurulumdan sonra da değiştirirsin."],
  ["users", "Alt kullanıcılar", "Arkadaşlarına konsol ya da dosya yetkisi ver, şifreni paylaşma."],
];

export default async function Home() {
  const { groups, stats, afkOnline, software } = await loadData();
  const fmt = (n: number) => n.toLocaleString("tr-TR");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />
      <main className="flex-1 px-3 sm:px-4">
        {/* Giriş */}
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-3 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div>
            <p className="text-[14px] font-medium text-muted">
              <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" />
              {stats.active >= 10 ? `Şu an ${fmt(stats.active)} sunucu çalışıyor` : "Yeni üyelere kalıcı ücretsiz Minecraft sunucusu"}
            </p>
            <h1 className="mt-5 text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[56px]">
              Minecraft sunucun
              <br />
              30 saniyede hazır.
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted">
              Üye ol, e-postanı onayla, ücretsiz sunucun açılsın. Büyümek istediğinde paketini panelden yükseltirsin; dünyan, eklentilerin ve oyuncuların yerinde kalır.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/kayit" className="btn-mc !h-10 !px-5">
                Ücretsiz sunucunu al
              </Link>
              <Link href="#paketler" className="btn-mc-ghost !h-10 !px-5">
                Paketlere bak
              </Link>
            </div>
            <p className="mt-5 text-[13px] text-faint">Kart bilgisi istemiyoruz. Sunucular Türkiye&apos;de, DDoS korumalı.</p>
          </div>
          <HeroPlans plans={groups.minecraft ?? Object.values(groups)[0] ?? []} />
        </section>

        {/* Rakamlar: topluluk büyüyene kadar canlı sayılar yerine sabit gerçekler gösterilir */}
        <section className="mx-auto max-w-7xl px-3 sm:px-6">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border lg:grid-cols-4">
          {(stats.users >= 100
            ? [
                ["Kayıtlı oyuncu", fmt(stats.users), "ve her gün artıyor"],
                ["Açılan sunucu", fmt(stats.total), "ilk günden bu yana"],
                ["Şu an çalışan", fmt(stats.active), "sunucu ve bot"],
                ["Çevrimiçi AFK bot", fmt(afkOnline), "şu an oyunda"],
              ]
            : [
                ["Başlangıç", "₺0", "Kalıcı ücretsiz sunucu, kart bilgisi yok"],
                ["Kurulum", "~30 sn", "Ödeme onaylanınca otomatik açılır"],
                ["Yazılım", `${software.length}`, "Sipariş verirken seçilir, panelden değiştirilir"],
                ["İade", "3 gün", "İlk siparişte sebep sormadan"],
              ]
          ).map(([l, v, d]) => (
            <div key={l} className="bg-surface p-5 sm:p-6">
              <p className="text-[13px] text-muted">{l}</p>
              <p className="mt-1.5 text-[28px] font-semibold leading-tight tracking-tight tabular-nums">{v}</p>
              <p className="mt-1 text-[13px] text-faint">{d}</p>
            </div>
          ))}
          </div>
        </section>

        {/* Nasıl çalışır */}
        <section className="mx-auto max-w-7xl px-3 pt-24 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-2xl text-[28px] font-semibold leading-[1.1] tracking-tight sm:text-[40px]">Kayıttan oyuna üç adım</h2>
            <p className="max-w-md text-[16px] leading-relaxed text-muted">Teknik bilgi gerekmiyor. Sunucuyu biz kuruyoruz, sen arkadaşlarına adresi gönderiyorsun.</p>
          </div>
          <ol className="mt-8 grid gap-4 lg:grid-cols-3">
            <li className="card-mc flex flex-col p-5">
              <span className="grid h-7 w-7 place-items-center rounded-full border border-border-2 text-[13px] font-semibold text-accent">1</span>
              <p className="mt-4 text-[16px] font-semibold">Hesabını aç</p>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">Ad, e-posta ve şifre. Onay linkine tıkladığında hesabın hazır.</p>
            </li>
            <li className="card-mc flex flex-col p-5">
              <span className="grid h-7 w-7 place-items-center rounded-full border border-border-2 text-[13px] font-semibold text-accent">2</span>
              <p className="mt-4 text-[16px] font-semibold">Adını seç, sunucunu aç</p>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">Sunucuna bir adres ver. Kurulum arka planda kendiliğinden tamamlanır.</p>
            </li>
            <li className="card-mc flex flex-col p-5">
              <span className="grid h-7 w-7 place-items-center rounded-full border border-border-2 text-[13px] font-semibold text-accent">3</span>
              <p className="mt-4 text-[16px] font-semibold">Arkadaşlarını çağır</p>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">Adresi paylaş, oyuna girin. Eklentileri ve ayarları panelden istediğin zaman değiştir.</p>
            </li>
          </ol>
        </section>

        {/* Paketler */}
        <section id="paketler" className="mx-auto max-w-7xl scroll-mt-28 px-3 pt-24 sm:px-6">
          <h2 className="text-[28px] font-semibold tracking-tight sm:text-[40px]">Paketler</h2>
          <div className="mt-4">
            <PackageTabs groups={groups} />
          </div>
          <p className="mt-5 text-[14px] text-faint">Fiyatları sağ üstteki düğmeyle TL ya da USD olarak görebilirsin. Ödeme USD olarak alınır.</p>
        </section>

        {/* Özellikler */}
        <section className="mx-auto max-w-7xl px-3 pt-24 sm:px-6">
          <h2 className="max-w-2xl text-[28px] font-semibold leading-tight tracking-tight sm:text-[40px]">Panelde seni neler bekliyor</h2>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted">
            Ayrı bir kontrol paneline geçmene gerek yok. Konsol, dosyalar, eklentiler, yedekler ve faturalar aynı yerde.
          </p>

          <div className="mt-8 grid gap-px overflow-hidden rounded-3xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([icon, title, text]) => (
              <div key={title} className="bg-surface p-5 sm:p-6">
                <Icon name={icon} className="h-5 w-5 text-accent" />
                <h3 className="mt-3 text-[16px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Link href="/afk" className="card-mc group p-5 transition hover:border-border-2 sm:p-6">
              <Icon name="bot" className="h-5 w-5 text-muted" />
              <h3 className="mt-3 text-[16px] font-semibold">AFK bot</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">Hesabın sunucuda 7/24 kalsın. Makrolar, otomatik yemek ve canlı görüntü.</p>
              <p className="mt-4 flex items-center gap-1.5 text-[14px] font-medium text-accent">AFK bota göz at <Icon name="arrow" className="h-4 w-4" /></p>
            </Link>
            <Link href="/sunucular" className="card-mc group p-5 transition hover:border-border-2 sm:p-6">
              <Icon name="list" className="h-5 w-5 text-muted" />
              <h3 className="mt-3 text-[16px] font-semibold">Sunucu listesi</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">Sunucunu ücretsiz listele, oyuncu sayın canlı görünsün, günlük oy topla.</p>
              <p className="mt-4 flex items-center gap-1.5 text-[14px] font-medium text-accent">Listeyi aç <Icon name="arrow" className="h-4 w-4" /></p>
            </Link>
            <Link href="/pazar" className="card-mc group p-5 transition hover:border-border-2 sm:p-6">
              <Icon name="store" className="h-5 w-5 text-muted" />
              <h3 className="mt-3 text-[16px] font-semibold">Pazar yeri</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">Harita, skript ve ayar dosyalarını sat ya da başkalarının hazırladığını al.</p>
              <p className="mt-4 flex items-center gap-1.5 text-[14px] font-medium text-accent">Pazara git <Icon name="arrow" className="h-4 w-4" /></p>
            </Link>
          </div>

        </section>

        {/* Yazılımlar */}
        <section className="mx-auto max-w-7xl px-3 pt-24 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.5fr]">
            <div>
              <h2 className="text-[28px] font-semibold leading-[1.1] tracking-tight sm:text-[40px]">Sevdiğin yazılımla başla</h2>
              <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">
                Sunucu yazılımını ve Minecraft sürümünü panelden seçersin. Değiştirmek istediğinde dünyan silinmeden yeniden kurulur. Discord botları için Node.js ve Python hazır.
              </p>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {software.map(([name, note]) => (
                <li key={name} className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-[14px] font-semibold">{name}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Farklar */}
        <section className="mx-auto max-w-7xl px-3 pt-24 sm:px-6">
          <h2 className="text-[28px] font-semibold tracking-tight sm:text-[40px]">Neden Hova</h2>
          <div className="card-mc mt-8 overflow-hidden">
            <div className="hidden grid-cols-[1fr_1.3fr_1fr] gap-6 border-b border-border px-6 py-4 text-sm text-muted sm:grid">
              <span />
              <span className="font-semibold text-foreground">Hova Nodes</span>
              <span>Sık karşılaşılan</span>
            </div>
            {REASONS.map(([k, us, them]) => (
              <div key={k} className="grid gap-1 border-b border-border px-6 py-5 last:border-0 sm:grid-cols-[1fr_1.3fr_1fr] sm:gap-6">
                <span className="text-[14px] font-semibold">{k}</span>
                <span className="text-[14px]">{us}</span>
                <span className="text-[14px] text-faint">{them}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Vitrin */}
        {stats.listed.length > 0 && (
          <section className="mx-auto max-w-7xl px-3 pt-24 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-[28px] font-semibold tracking-tight sm:text-[40px]">Şu an oynanan sunucular</h2>
              <Link href="/sunucular" className="flex items-center gap-1.5 text-[14px] font-medium text-accent hover:underline">
                Tüm liste <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {stats.listed.map((s) => (
                <Link key={s.id} href={`/sunucular/${s.id}`} className="row-item card-mc">
                  <span className="thumb-grass h-9 w-9 shrink-0 rounded-lg" />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{s.title}</span>
                    <span className="block text-sm text-muted">
                      {s.players ?? 0} / {s.max ?? "?"} oyuncu
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Sorular */}
        <section id="sss" className="mx-auto grid max-w-7xl scroll-mt-28 gap-10 px-3 pt-24 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-[28px] font-semibold tracking-tight sm:text-[40px]">Sık sorulanlar</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-muted">Cevabını bulamadığın bir şey olursa panelden destek talebi aç, çoğunlukla aynı gün dönüyoruz.</p>
            <Link href="/panel/destek/yeni" className="btn-mc-ghost mt-6">
              Destek talebi aç
            </Link>
          </div>
          <div className="space-y-2">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-xl border border-border bg-surface">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[14px] font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Icon name="plus" className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-45" />
                </summary>
                <p className="px-5 pb-5 text-[14px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Son çağrı */}
        <section className="mx-auto max-w-7xl px-3 pt-24 pb-16 sm:px-6">
          <div className="card-mc flex flex-wrap items-center justify-between gap-6 border-accent/25 px-6 py-10 sm:px-10">
            <div className="max-w-xl">
              <h2 className="text-[28px] font-semibold leading-tight tracking-tight">İlk sunucun bizden.</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-muted">
                Hesap aç, e-postanı onayla, ücretsiz Minecraft sunucun hemen kurulsun. Beğenirsen paketini istediğin zaman büyütürsün.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/kayit" className="btn-mc !h-10 !px-5">Hesap aç</Link>
              <Link href="/giris" className="btn-mc-ghost !h-10 !px-5">Zaten hesabım var</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
