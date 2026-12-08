import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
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

/* ---------- Kahraman bölümündeki panel önizlemesi (gerçek panelin küçük kopyası) ---------- */

function HeroPreview({ active }: { active: number }) {
  const rows: [string, string, string, string][] = [
    ["thumb-grass", "Survival SMP", "survival.play.hovanodes.com", "₺305 / ay"],
    ["thumb-bot", "Müzik botu", "Node.js 22 · çevrimiçi", "₺51 / ay"],
    ["thumb-grass", "Skyblock test", "Uykuda, oyuncu girince uyanır", "Ücretsiz"],
  ];
  return (
    <div className="shell-panel relative overflow-hidden p-4 sm:p-5" aria-hidden>
      <div className="flex items-center gap-3">
        <div className="flex h-10 flex-1 items-center gap-2.5 rounded-xl border border-border bg-background/50 px-3.5 text-sm text-faint">
          <Icon name="search" className="h-4 w-4" /> Ara...
        </div>
        <span className="grid h-10 w-10 place-items-center rounded-xl text-muted">
          <Icon name="bell" className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-6 text-[26px] font-bold tracking-tight">İyi akşamlar, Deniz</p>
      <p className="text-[15px] text-muted">Hizmetlerin ve faturaların tek bakışta.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="relative overflow-hidden rounded-2xl bg-[#ececec] p-4 text-[#0a0a0a]">
          <div className="dot-map absolute inset-0" />
          <p className="relative text-sm font-medium">Aktif hizmetler</p>
          <p className="relative mt-1 text-3xl font-bold">{Math.max(active, 3)}</p>
          <p className="relative mt-1 text-sm text-[#444]">Hepsi yolunda</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-sm font-medium text-foreground/85">Sonraki ödeme</p>
          <p className="mt-1 text-3xl font-bold">₺305</p>
          <p className="mt-1 text-sm text-muted">Survival SMP, 14 Ocak</p>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {rows.map(([thumb, name, line, price]) => (
          <li key={name} className="row-item !py-2.5">
            <span className={"relative h-10 w-10 shrink-0 rounded-xl " + thumb}>
              {thumb === "thumb-bot" && <Icon name="bot" className="absolute inset-0 m-auto h-4 w-4 text-white" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{name}</span>
              <span className={"block truncate text-[13px] " + (line.startsWith("Uykuda") ? "text-diamond" : "text-muted")}>{line}</span>
            </span>
            <span className="text-[15px] font-semibold">{price}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Özellik kartlarındaki küçük arayüz parçaları ---------- */

function Feature({ title, text, children, className = "" }: { title: string; text: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={"card-mc flex flex-col overflow-hidden " + className}>
      <div className="p-6 pb-0 sm:p-7 sm:pb-0">
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">{text}</p>
      </div>
      <div className="mt-6 flex-1 px-6 pb-6 sm:px-7 sm:pb-7" aria-hidden>
        {children}
      </div>
    </div>
  );
}

function MiniRow({ icon, title, sub, action }: { icon: IconName; title: string; sub: string; action?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-panel px-3.5 py-2.5">
      <Icon name={icon} className="h-4 w-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted">{sub}</span>
      </span>
      {action && <span className="rounded-lg bg-foreground px-2.5 py-1 text-xs font-semibold text-background">{action}</span>}
    </div>
  );
}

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
            <p className="text-[15px] font-medium text-muted">
              <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" />
              {stats.active >= 10 ? `Şu an ${fmt(stats.active)} sunucu çalışıyor` : "Yeni üyelere kalıcı ücretsiz Minecraft sunucusu"}
            </p>
            <h1 className="mt-5 text-[42px] font-bold leading-[1.05] tracking-tight sm:text-[64px]">
              Minecraft sunucun
              <br />
              30 saniyede hazır.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted sm:text-xl">
              Üye ol, e-postanı onayla, ücretsiz sunucun açılsın. Büyümek istediğinde paketini panelden yükseltirsin; dünyan, eklentilerin ve oyuncuların yerinde kalır.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/kayit" className="btn-mc !px-6 !py-3.5 text-base">
                Ücretsiz sunucunu al
              </Link>
              <Link href="#paketler" className="btn-mc-ghost !px-6 !py-3.5 text-base">
                Paketlere bak
              </Link>
            </div>
            <p className="mt-6 text-[15px] text-faint">Kart bilgisi istemiyoruz. Sunucular Türkiye&apos;de, DDoS korumalı.</p>
          </div>
          <HeroPreview active={stats.active} />
        </section>

        {/* Rakamlar: topluluk büyüyene kadar canlı sayılar yerine sabit gerçekler gösterilir */}
        <section className="mx-auto grid max-w-7xl gap-4 px-3 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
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
          ).map(([l, v, d], i) =>
            i === 0 ? (
              <div key={l} className="relative overflow-hidden rounded-[22px] bg-[#ececec] p-6 text-[#0a0a0a]">
                <div className="dot-map pointer-events-none absolute inset-0" aria-hidden />
                <p className="relative text-[15px] font-medium">{l}</p>
                <p className="relative mt-2 text-[40px] font-bold leading-none tracking-tight">{v}</p>
                <p className="relative mt-3 text-sm text-black/55">{d}</p>
              </div>
            ) : (
              <div key={l} className="rounded-[22px] border border-border bg-surface p-6">
                <p className="text-[15px] font-medium text-foreground/85">{l}</p>
                <p className="mt-2 text-[40px] font-bold leading-none tracking-tight">{v}</p>
                <p className="mt-3 text-sm text-muted">{d}</p>
              </div>
            ),
          )}
        </section>

        {/* Nasıl çalışır */}
        <section className="mx-auto max-w-7xl px-3 pt-28 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h2 className="max-w-2xl text-[34px] font-bold leading-[1.1] tracking-tight sm:text-[44px]">Kayıttan oyuna üç adım</h2>
            <p className="max-w-md text-[17px] leading-relaxed text-muted">Teknik bilgi gerekmiyor. Sunucuyu biz kuruyoruz, sen arkadaşlarına adresi gönderiyorsun.</p>
          </div>
          <ol className="mt-10 grid gap-4 lg:grid-cols-3">
            <li className="card-mc flex flex-col p-6">
              <span className="text-sm font-semibold text-muted">Adım 1</span>
              <p className="mt-2 text-xl font-bold">Hesabını aç</p>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Ad, e-posta ve şifre. Onay linkine tıkladığında hesabın hazır.</p>
              <div className="mt-6 space-y-2 rounded-2xl bg-panel p-4" aria-hidden>
                <div className="rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-sm text-muted">deniz@mail.com</div>
                <div className="rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-sm tracking-widest text-muted">••••••••</div>
                <div className="rounded-xl bg-accent px-3.5 py-2.5 text-center text-sm font-semibold text-accent-ink">Hesabımı oluştur</div>
              </div>
            </li>
            <li className="card-mc flex flex-col p-6">
              <span className="text-sm font-semibold text-muted">Adım 2</span>
              <p className="mt-2 text-xl font-bold">Adını seç, sunucunu aç</p>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Sunucuna bir adres ver. Kurulum arka planda kendiliğinden tamamlanır.</p>
              <div className="mt-6 space-y-3 rounded-2xl bg-panel p-4" aria-hidden>
                <div className="flex overflow-hidden rounded-xl border border-border text-sm">
                  <span className="flex-1 bg-background/60 px-3.5 py-2.5 font-semibold">kalekoy</span>
                  <span className="bg-surface-2 px-3 py-2.5 font-mono text-[13px] text-muted">.play.hovanodes.com</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full w-4/5 rounded-full bg-accent" />
                </div>
                <p className="text-[13px] text-muted">Sunucu kuruluyor... yüzde 80</p>
              </div>
            </li>
            <li className="card-mc flex flex-col p-6">
              <span className="text-sm font-semibold text-muted">Adım 3</span>
              <p className="mt-2 text-xl font-bold">Arkadaşlarını çağır</p>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Adresi paylaş, oyuna girin. Eklentileri ve ayarları panelden istediğin zaman değiştir.</p>
              <div className="mt-6 space-y-1.5 rounded-2xl bg-[#0d0d10] p-4 font-mono text-[12.5px] leading-relaxed text-muted" aria-hidden>
                <p>[20:14:02] Done (3.1s)! For help, type &quot;help&quot;</p>
                <p className="text-foreground/85">[20:14:40] Deniz joined the game</p>
                <p className="text-foreground/85">[20:15:03] Ece joined the game</p>
                <p className="text-accent">[20:15:09] &lt;Ece&gt; geldim, nereye kuruyoruz?</p>
              </div>
            </li>
          </ol>
        </section>

        {/* Paketler */}
        <section id="paketler" className="mx-auto max-w-7xl scroll-mt-28 px-3 pt-28 sm:px-6">
          <h2 className="text-[34px] font-bold tracking-tight sm:text-[44px]">Paketler</h2>
          <div className="mt-4">
            <PackageTabs groups={groups} />
          </div>
          <p className="mt-5 text-[15px] text-faint">Fiyatları sağ üstteki düğmeyle TL ya da USD olarak görebilirsin. Ödeme USD olarak alınır.</p>
        </section>

        {/* Özellikler */}
        <section className="mx-auto max-w-7xl px-3 pt-28 sm:px-6">
          <h2 className="max-w-2xl text-[34px] font-bold leading-tight tracking-tight sm:text-[44px]">Panelde seni neler bekliyor</h2>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">
            Ayrı bir kontrol paneline geçmene gerek yok. Konsol, dosyalar, eklentiler, yedekler ve faturalar aynı yerde.
          </p>

          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            <Feature className="lg:col-span-2" title="Eklenti ve mod, tek tıkla" text="Modrinth'teki eklenti ve modları panelden ara, sürümünü seç, kur. Dosya indirip FTP ile uğraşmak yok.">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 rounded-xl border border-border bg-background/50 px-3.5 py-2.5 text-sm text-muted">
                  <Icon name="search" className="h-4 w-4" /> essentials
                </div>
                <MiniRow icon="box" title="EssentialsX" sub="Paper · 1.21.4 · 12 milyon indirme" action="Kur" />
                <MiniRow icon="box" title="LuckPerms" sub="Paper · 1.21.4 · 9 milyon indirme" action="Kur" />
                <MiniRow icon="box" title="WorldEdit" sub="Paper · 1.21.4 · 30 milyon indirme" action="Kur" />
              </div>
            </Feature>

            <Feature title="Kendi adresin" text="Sunucuyu açarken adını seçersin. Oyuncuların IP ezberlemez.">
              <div className="rounded-xl border border-border bg-background/50 p-1">
                <div className="flex items-center overflow-hidden rounded-lg">
                  <span className="flex-1 px-3 py-2.5 text-[15px] font-semibold">survival</span>
                  <span className="bg-surface-2 px-3 py-2.5 font-mono text-sm text-muted">.play.hovanodes.com</span>
                </div>
              </div>
              <p className="mt-2.5 text-sm text-accent">Bu adres kullanılabilir</p>
            </Feature>

            <Feature title="Canlı konsol" text="Sunucu loglarını anlık izle, komut gönder, başlat ve durdur.">
              <pre className="h-40 overflow-hidden rounded-xl bg-black p-3.5 font-mono text-[12px] leading-6 text-foreground/80">
                {"[12:04:11] Done (2.84s)!\n[12:04:30] Deniz joined the game\n[12:05:02] Ece joined the game\n[12:06:17] <Deniz> spawn nerede?\n> say Hoş geldiniz!"}
              </pre>
            </Feature>

            <Feature title="Yedekler" text="Tek tıkla yedek al, indir ya da geri yükle.">
              <div className="space-y-2">
                <MiniRow icon="download" title="Bugün 04:00" sub="1,8 GB · otomatik" />
                <MiniRow icon="download" title="Dün 04:00" sub="1,7 GB · otomatik" />
              </div>
            </Feature>

            <Feature title="Oyuncu yokken uyur" text="Ücretsiz sunucu kimse yokken kapanır, panelden tek tıkla uyanır. Böylece herkese kaynak kalır.">
              <div className="row-item !bg-panel">
                <span className="thumb-grass h-10 w-10 shrink-0 rounded-xl" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">Skyblock test</span>
                  <span className="block text-[13px] text-diamond">Uykuda</span>
                </span>
                <span className="rounded-lg bg-foreground px-2.5 py-1 text-xs font-semibold text-background">Uyandır</span>
              </div>
            </Feature>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Link href="/afk" className="card-mc group p-6 transition hover:border-border-2 sm:p-7">
              <Icon name="bot" className="h-6 w-6 text-muted" />
              <h3 className="mt-4 text-xl font-bold">AFK bot</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Hesabın sunucuda 7/24 kalsın. Makrolar, otomatik yemek ve canlı görüntü.</p>
              <p className="mt-4 flex items-center gap-1.5 text-[15px] font-medium text-link">AFK bota göz at <Icon name="arrow" className="h-4 w-4" /></p>
            </Link>
            <Link href="/sunucular" className="card-mc group p-6 transition hover:border-border-2 sm:p-7">
              <Icon name="list" className="h-6 w-6 text-muted" />
              <h3 className="mt-4 text-xl font-bold">Sunucu listesi</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Sunucunu ücretsiz listele, oyuncu sayın canlı görünsün, günlük oy topla.</p>
              <p className="mt-4 flex items-center gap-1.5 text-[15px] font-medium text-link">Listeyi aç <Icon name="arrow" className="h-4 w-4" /></p>
            </Link>
            <Link href="/pazar" className="card-mc group p-6 transition hover:border-border-2 sm:p-7">
              <Icon name="store" className="h-6 w-6 text-muted" />
              <h3 className="mt-4 text-xl font-bold">Pazar yeri</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Harita, skript ve ayar dosyalarını sat ya da başkalarının hazırladığını al.</p>
              <p className="mt-4 flex items-center gap-1.5 text-[15px] font-medium text-link">Pazara git <Icon name="arrow" className="h-4 w-4" /></p>
            </Link>
          </div>

        </section>

        {/* Yazılımlar */}
        <section className="mx-auto max-w-7xl px-3 pt-28 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.5fr]">
            <div>
              <h2 className="text-[34px] font-bold leading-[1.1] tracking-tight sm:text-[44px]">Sevdiğin yazılımla başla</h2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-muted">
                Sunucu yazılımını ve Minecraft sürümünü panelden seçersin. Değiştirmek istediğinde dünyan silinmeden yeniden kurulur. Discord botları için Node.js ve Python hazır.
              </p>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {software.map(([name, note]) => (
                <li key={name} className="rounded-2xl border border-border bg-surface px-4 py-3.5">
                  <p className="text-[15px] font-semibold">{name}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Farklar */}
        <section className="mx-auto max-w-7xl px-3 pt-28 sm:px-6">
          <h2 className="text-[34px] font-bold tracking-tight sm:text-[44px]">Neden Hova</h2>
          <div className="card-mc mt-8 overflow-hidden">
            <div className="hidden grid-cols-[1fr_1.3fr_1fr] gap-6 border-b border-border px-6 py-4 text-sm text-muted sm:grid">
              <span />
              <span className="font-semibold text-foreground">Hova Nodes</span>
              <span>Sık karşılaşılan</span>
            </div>
            {REASONS.map(([k, us, them]) => (
              <div key={k} className="grid gap-1 border-b border-border px-6 py-5 last:border-0 sm:grid-cols-[1fr_1.3fr_1fr] sm:gap-6">
                <span className="text-[15px] font-semibold">{k}</span>
                <span className="text-[15px]">{us}</span>
                <span className="text-[15px] text-faint">{them}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Vitrin */}
        {stats.listed.length > 0 && (
          <section className="mx-auto max-w-7xl px-3 pt-28 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-[34px] font-bold tracking-tight sm:text-[44px]">Şu an oynanan sunucular</h2>
              <Link href="/sunucular" className="flex items-center gap-1.5 text-[15px] font-medium text-link hover:underline">
                Tüm liste <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {stats.listed.map((s) => (
                <Link key={s.id} href={`/sunucular/${s.id}`} className="row-item !rounded-[18px] !p-4">
                  <span className="thumb-grass h-11 w-11 shrink-0 rounded-xl" />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{s.title}</span>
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
        <section id="sss" className="mx-auto grid max-w-7xl scroll-mt-28 gap-10 px-3 pt-28 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-[34px] font-bold tracking-tight sm:text-[44px]">Sık sorulanlar</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-muted">Cevabını bulamadığın bir şey olursa panelden destek talebi aç, çoğunlukla aynı gün dönüyoruz.</p>
            <Link href="/panel/destek/yeni" className="btn-mc-ghost mt-6">
              Destek talebi aç
            </Link>
          </div>
          <div className="space-y-2">
            {faqs.map((f) => (
              <details key={f.q} className="group rounded-[18px] border border-border bg-surface open:bg-surface-2">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[16px] font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Icon name="plus" className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-45" />
                </summary>
                <p className="px-5 pb-5 text-[15px] leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Son çağrı */}
        <section className="mx-auto max-w-7xl px-3 pt-28 pb-16 sm:px-6">
          <div className="relative overflow-hidden rounded-[28px] bg-[#ececec] px-8 py-14 text-[#0a0a0a] sm:px-14">
            <div className="dot-map pointer-events-none absolute inset-0" aria-hidden />
            <div className="relative max-w-xl">
              <h2 className="text-[34px] font-bold leading-tight tracking-tight sm:text-[44px]">İlk sunucun bizden.</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-[#333]">
                Hesap aç, e-postanı onayla, ücretsiz Minecraft sunucun hemen kurulsun. Beğenirsen paketini istediğin zaman büyütürsün.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/kayit" className="inline-flex items-center rounded-xl bg-[#0a0a0a] px-6 py-3.5 text-base font-semibold text-white hover:bg-black">
                  Hesap aç
                </Link>
                <Link href="/giris" className="inline-flex items-center rounded-xl px-6 py-3.5 text-base font-semibold text-[#0a0a0a] ring-1 ring-black/15 hover:bg-black/5">
                  Zaten hesabım var
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
