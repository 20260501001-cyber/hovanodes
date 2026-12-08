import type { Metadata } from "next";
import Link from "next/link";
import { Money } from "@/components/currency";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { afkStats } from "@/lib/afk";
import { getCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Minecraft AFK Bot: 7/24 Çevrimiçi Kal",
  description:
    "Hova AFK ile Minecraft hesabın sen yokken de sunucuda kalsın. Anti-AFK, otomatik yemek, balık tutma, makrolar ve canlı görüntü. Ücretsiz başla.",
};

const FEATURES = [
  ["7/24 çevrimiçi", "Bilgisayarın kapalıyken de botun sunucuda kalır, düşerse kendi kendine yeniden bağlanır."],
  ["Anti-AFK ve hareket", "Zıplama, dönme ve belirlediğin noktaya geri dönme ile atılmazsın."],
  ["Otomatik yemek, saldırı, balık", "Açlık eşiği, düşman modları ve balık tutma tek tıkla."],
  ["Makro ve zamanlayıcı", "Sohbet komutları, belirli saatlerde başlat/durdur, olay tetikleyicileri."],
  ["Canlı görüntü", "Botun gözünden dünyayı tarayıcıdan izle."],
  ["Discord bildirimi", "Bağlandı, düştü, öldü gibi olaylar Discord kanalına gelsin."],
];

export default async function AfkLanding() {
  const [catalog, stats] = await Promise.all([getCatalog(), afkStats()]);
  const plans = catalog.filter((c) => c.category === "afk");
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <section>
          <div className="mx-auto max-w-7xl px-6 pt-20 pb-16 sm:px-10">
            <p className="text-[14px] font-medium text-muted">Hova AFK</p>
            <h1 className="mt-4 max-w-3xl text-[40px] font-bold leading-[1.05] tracking-tight sm:text-[56px]">Sen uyurken karakterin sunucuda kalsın.</h1>
            <p className="mt-5 max-w-2xl text-[14px] text-muted">
              Bulut tabanlı Minecraft AFK botu. Hova Nodes hesabınla giriş yap, sunucunu ekle, botun 7/24 çevrimiçi.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/afk/panel" className="btn-mc">Ücretsiz başla</Link>
              <a href="#afk-paketler" className="btn-mc-ghost">Paketler</a>
            </div>
            {stats && (
              <p className="mt-8 text-[14px] text-muted">
                Şu an <span className="text-accent">{stats.online}</span> bot çevrimiçi · {stats.users} kullanıcı
              </p>
            )}
          </div>
        </section>
        <section className="mx-auto grid max-w-7xl gap-4 px-6 pb-16 sm:grid-cols-2 sm:px-10 lg:grid-cols-3">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="card-mc p-6">
              <h2 className="text-[16px] font-semibold">{t}</h2>
              <p className="mt-2 text-sm text-muted">{d}</p>
            </div>
          ))}
        </section>
        <section id="afk-paketler" className="mx-auto max-w-7xl scroll-mt-28 px-6 pb-20 sm:px-10">
          <h2 className="text-[28px] font-semibold tracking-tight">AFK paketleri</h2>
          {plans.length === 0 ? (
            <p className="mt-6 text-muted">Paketler yakında. Ücretsiz planla hemen başlayabilirsin.</p>
          ) : (
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {plans.map((p) => {
                const s = p.specs as { bots?: number; features?: string[]; popular?: boolean };
                return (
                  <div key={p.slug} className={"card-mc flex flex-col p-6 " + (s.popular ? "!border-foreground/40" : "")}>
                    <h3 className="font-semibold">{p.name}</h3>
                    <p className="mt-3 text-3xl font-bold">
                      {p.isFree ? "Ücretsiz" : <Money usd={p.monthlyUsd} suffix="/ay" />}
                    </p>
                    <ul className="mt-4 flex-1 space-y-1.5 text-sm text-muted">
                      <li>{s.bots ?? 1} bot</li>
                      {(s.features ?? []).map((f) => <li key={f}>{f}</li>)}
                    </ul>
                    <Link href={p.isFree ? "/afk/panel" : `/siparis/${p.slug}`} className="btn-mc mt-6">
                      {p.isFree ? "Başla" : "Satın al"}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
