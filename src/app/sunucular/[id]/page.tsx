import Link from "next/link";
import { Icon } from "@/components/icons";
import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { CopyAddress, VoteButton } from "@/components/vote-button";
import { db } from "@/db";
import { services } from "@/db/schema";
import { subdomainDomain } from "@/lib/cloudflare";

export const dynamic = "force-dynamic";

async function load(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [s] = await db.select().from(services).where(and(eq(services.id, id), eq(services.listed, true), eq(services.status, "active")));
  return s ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const s = await load((await params).id);
  return s ? { title: `${s.listingTitle} - Minecraft Sunucusu`, description: s.listingDescription?.slice(0, 155) } : {};
}

export default async function ServerDetail({ params }: { params: Promise<{ id: string }> }) {
  const s = await load((await params).id);
  if (!s) notFound();
  const domain = await subdomainDomain();
  const address =
    s.listingAddress || (s.subdomain && domain ? `${s.subdomain}.${domain}` : s.serverIp ? `${s.serverIp}:${s.serverPort}` : "");
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 sm:px-4">
        <section className="shell-panel px-6 py-10 sm:px-12 sm:py-12">
          <Link href="/sunucular" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
            <Icon name="arrow" className="h-4 w-4 rotate-180" /> Sunucu listesi
          </Link>
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <span className="thumb-grass h-16 w-16 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1">
              <h1 className="text-[28px] font-bold leading-tight tracking-tight sm:text-[28px]">{s.listingTitle}</h1>
              <p className={"mt-1 inline-flex items-center gap-1.5 text-[14px] " + (s.playersOnline !== null ? "text-accent" : "text-faint")}>
                <span className={"h-2 w-2 rounded-full " + (s.playersOnline !== null ? "bg-accent" : "bg-faint")} />
                {s.playersOnline !== null ? `Çevrimiçi · ${s.playersOnline} / ${s.playersMax ?? "?"} oyuncu` : "Şu an kapalı"}
              </p>
            </div>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
            <div className="card-mc p-6">
              <p className="text-lg font-bold">Hakkında</p>
              <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-muted">{s.listingDescription || "Sunucu sahibi henüz açıklama yazmamış."}</p>
              {s.listingTags.length > 0 && (
                <p className="mt-5 flex flex-wrap gap-1.5 text-xs text-muted">
                  {s.listingTags.map((t) => (
                    <Link key={t} href={`/sunucular?etiket=${encodeURIComponent(t)}`} className="rounded-md bg-surface-2 px-2 py-1 hover:text-foreground">{t}</Link>
                  ))}
                </p>
              )}
            </div>
            <div className="card-mc space-y-4 p-6">
              <div>
                <p className="text-sm text-muted">Bağlantı adresi</p>
                <div className="mt-2">{address ? <CopyAddress address={address} /> : <p className="text-[14px] text-faint">Adres paylaşılmamış</p>}</div>
              </div>
              <div className="border-t border-border pt-4">
                <p className="text-sm text-muted">Topluluk oyu</p>
                <div className="mt-2 flex items-center gap-3">
                  <VoteButton serviceId={s.id} />
                  <span className="text-[14px] font-semibold">{s.listingVotes} oy</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
