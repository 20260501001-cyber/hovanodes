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
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14">
        <div className="card-mc p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-3xl">{s.listingTitle}</h1>
            <span className={s.playersOnline !== null ? "text-accent" : "text-muted"}>
              {s.playersOnline !== null ? `● ${s.playersOnline} / ${s.playersMax ?? "?"} oyuncu` : "Şu an kapalı"}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">{s.listingTags.map((t) => "#" + t).join(" ")}</p>
          <p className="mt-6 whitespace-pre-wrap text-muted">{s.listingDescription}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            {address && <CopyAddress address={address} />}
            <VoteButton serviceId={s.id} />
            <span className="text-sm text-muted">▲ {s.listingVotes} oy</span>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
