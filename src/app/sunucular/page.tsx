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
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-14 sm:px-10">
        <p className="text-[15px] font-medium text-muted">Topluluk vitrini</p>
        <h1 className="mt-2 text-[34px] font-extrabold tracking-tight sm:text-[44px]">Minecraft sunucu listesi</h1>
        <p className="mt-3 text-muted">Hova Nodes üzerinde barınan topluluk sunucuları. Sen de sunucunu panelden ücretsiz listeleyebilirsin.</p>
        <div className="mt-6 flex flex-wrap gap-2 text-sm">
          <Link href="/sunucular" className={"rounded-md border px-3 py-1 " + (!etiket ? "border-accent text-accent" : "border-border text-muted")}>Tümü</Link>
          {tags.map((t) => (
            <Link key={t} href={`/sunucular?etiket=${encodeURIComponent(t)}`} className={"rounded-md border px-3 py-1 " + (etiket === t ? "border-accent text-accent" : "border-border text-muted")}>
              #{t}
            </Link>
          ))}
          <span className="ml-auto flex gap-3 text-muted">
            Sırala: <Link href="?sira=oyuncu" className={sira !== "oy" ? "text-accent" : ""}>Oyuncu</Link>
            <Link href="?sira=oy" className={sira === "oy" ? "text-accent" : ""}>Oy</Link>
          </span>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {list.map((s, i) => (
            <Link key={s.id} href={`/sunucular/${s.id}`} className="card-mc flex gap-4 p-5 transition hover:border-accent-3">
              <span className="font-display text-2xl text-muted">#{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-lg">{s.listingTitle}</h2>
                  <span className={"text-sm " + (s.playersOnline !== null ? "text-accent" : "text-muted")}>
                    {s.playersOnline !== null ? `● ${s.playersOnline}/${s.playersMax ?? "?"}` : "Kapalı"}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{s.listingDescription}</p>
                <p className="mt-2 text-xs text-muted">▲ {s.listingVotes} oy · {s.listingTags.map((t) => "#" + t).join(" ")}</p>
              </div>
            </Link>
          ))}
          {list.length === 0 && <p className="text-muted">Henüz listelenmiş sunucu yok.</p>}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
