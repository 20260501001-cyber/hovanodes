import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { db } from "@/db";
import { services } from "@/db/schema";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Minecraft Sunucu Listesi",
  description: "Hova Nodes topluluğunun Türk Minecraft sunucuları: survival, skyblock, pvp ve daha fazlası. Canlı oyuncu sayıları.",
};

export default async function ServerList({ searchParams }: { searchParams: Promise<{ etiket?: string; sira?: string }> }) {
  const { etiket, sira } = await searchParams;
  const rows = await db
    .select()
    .from(services)
    .where(and(eq(services.listed, true), eq(services.status, "active")))
    .orderBy(sira === "oy" ? desc(services.listingVotes) : desc(services.playersOnline))
    .limit(200);
  const list = etiket ? rows.filter((r) => r.listingTags.includes(etiket)) : rows;
  const tags = [...new Set(rows.flatMap((r) => r.listingTags))].slice(0, 20);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-4">
        <section className="shell-panel px-6 py-12 sm:px-12 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <h1 className="text-[34px] font-bold leading-tight tracking-tight sm:text-[46px]">Minecraft sunucu listesi</h1>
              <p className="mt-3 text-[17px] leading-relaxed text-muted">
                Hova Nodes üzerinde çalışan topluluk sunucuları. Oyuncu sayıları birkaç dakikada bir güncellenir. Kendi sunucunu panelden tek tıkla listeye ekleyebilirsin.
              </p>
            </div>
            <Link href="/panel" className="btn-mc-ghost">Sunucumu listele</Link>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-2">
            <Link
              href="/sunucular"
              className={"rounded-xl px-3.5 py-2 text-sm font-semibold transition " + (!etiket ? "bg-foreground text-background" : "bg-surface text-muted hover:text-foreground")}
            >
              Tümü
            </Link>
            {tags.map((t) => (
              <Link
                key={t}
                href={`/sunucular?etiket=${encodeURIComponent(t)}`}
                className={"rounded-xl px-3.5 py-2 text-sm font-semibold transition " + (etiket === t ? "bg-foreground text-background" : "bg-surface text-muted hover:text-foreground")}
              >
                {t}
              </Link>
            ))}
            <div className="ml-auto flex gap-1 rounded-xl border border-border bg-background/50 p-1 text-sm">
              <Link href="?sira=oyuncu" className={"rounded-lg px-3 py-1.5 font-semibold " + (sira !== "oy" ? "bg-surface-2 text-foreground" : "text-muted")}>En kalabalık</Link>
              <Link href="?sira=oy" className={"rounded-lg px-3 py-1.5 font-semibold " + (sira === "oy" ? "bg-surface-2 text-foreground" : "text-muted")}>En çok oy</Link>
            </div>
          </div>

          {list.length === 0 ? (
            <div className="mt-8 flex flex-col items-center rounded-[22px] border border-dashed border-border-2 px-6 py-16 text-center">
              <span className="thumb-grass h-14 w-14 rounded-2xl" />
              <p className="mt-5 text-lg font-bold">Listede henüz sunucu yok</p>
              <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">
                İlk sıradaki sen ol. Sunucunun sayfasında &quot;Topluluk vitrini&quot; bölümünden başlık ve açıklama yazıp listeye ekleyebilirsin.
              </p>
              <Link href="/kayit" className="btn-mc mt-6">Ücretsiz sunucu al</Link>
            </div>
          ) : (
            <div className="mt-8 grid gap-3 md:grid-cols-2">
              {list.map((s, i) => (
                <Link key={s.id} href={`/sunucular/${s.id}`} className="row-item !items-start !gap-4 !p-5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface-2 text-lg font-bold text-muted">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="truncate text-[17px] font-bold">{s.listingTitle}</h2>
                      <span className={"inline-flex shrink-0 items-center gap-1.5 text-sm " + (s.playersOnline !== null ? "text-accent" : "text-faint")}>
                        <span className={"h-1.5 w-1.5 rounded-full " + (s.playersOnline !== null ? "bg-accent" : "bg-faint")} />
                        {s.playersOnline !== null ? `${s.playersOnline}/${s.playersMax ?? "?"} oyuncu` : "Kapalı"}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[15px] text-muted">{s.listingDescription}</p>
                    <p className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted">
                      <span className="rounded-md bg-surface-2 px-2 py-1">{s.listingVotes} oy</span>
                      {s.listingTags.map((t) => (
                        <span key={t} className="rounded-md bg-surface-2 px-2 py-1">{t}</span>
                      ))}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
