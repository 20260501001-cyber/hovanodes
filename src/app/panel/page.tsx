import { and, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { resendVerify } from "@/app/(auth)/actions";
import { ActionForm } from "@/components/action-form";
import { Money } from "@/components/currency";
import { Icon, type IconName } from "@/components/icons";
import { Alert, Badge, Empty, fmtDate, PageTitle, StatTile, btnGhost, btnPrimary } from "@/components/ui";
import { db } from "@/db";
import { announcements, invoices, products, services, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";

const CAT: Record<string, { label: string; icon: IconName }> = {
  minecraft: { label: "Minecraft", icon: "server" },
  discord_bot: { label: "Discord bot", icon: "bot" },
  web_hosting: { label: "Web hosting", icon: "globe" },
  afk: { label: "AFK bot", icon: "bot" },
};

export default async function PanelHome() {
  const user = await requireUser();
  const [rows, news, [unpaid], [openT]] = await Promise.all([
    db
      .select({ s: services, p: products })
      .from(services)
      .innerJoin(products, eq(services.productId, products.id))
      .where(eq(services.userId, user.id))
      .orderBy(desc(services.createdAt)),
    db.select().from(announcements).where(eq(announcements.published, true)).orderBy(desc(announcements.createdAt)).limit(2),
    db
      .select({ n: sql<number>`count(*)`, sum: sql<string>`coalesce(sum(${invoices.amountUsd}),0)` })
      .from(invoices)
      .where(and(eq(invoices.userId, user.id), eq(invoices.status, "unpaid"))),
    db
      .select({ n: sql<number>`count(*)` })
      .from(tickets)
      .where(and(eq(tickets.userId, user.id), inArray(tickets.status, ["open", "answered", "customer_reply"]))),
  ]);
  const visible = rows.filter((r) => r.s.status !== "terminated");
  const active = visible.filter((r) => r.s.status === "active").length;
  const first = (user.name ?? "").split(" ")[0];

  return (
    <>
      <PageTitle
        description="Sunucularını, faturalarını ve destek taleplerini buradan yönet."
        actions={
          <>
            <Link href="/panel/ucretsiz" className={btnGhost}><Icon name="gift" /> Ücretsiz sunucu</Link>
            <Link href="/#paketler" className={btnPrimary}><Icon name="plus" /> Yeni sunucu</Link>
          </>
        }
      >
        {first ? `Hoş geldin, ${first}` : "Hoş geldin"}
      </PageTitle>

      <div className="space-y-4">
        {!user.emailVerifiedAt && (
          <Alert>
            <p>E-posta adresin onaylanmadı. Ücretsiz sunucu ve pazar yeri satışı için onay gerekli.</p>
            <ActionForm action={resendVerify} submit="Onay e-postasını tekrar gönder" className="mt-3" buttonClass={btnGhost + " !py-1.5 text-xs"} />
          </Alert>
        )}
        {news.map((a) => (
          <Alert key={a.id} tone="diamond">
            <p className="font-medium">{a.title}</p>
            <p className="mt-1 whitespace-pre-wrap text-muted">{a.body}</p>
          </Alert>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Aktif hizmet" value={active} icon="server" hint={`${visible.length} toplam`} />
        <StatTile label="Bakiye" value={<Money usd={Number(user.balanceUsd)} />} icon="wallet" tone="diamond" href="/panel/bakiye" />
        <StatTile
          label="Ödenmemiş fatura"
          value={Number(unpaid.n)}
          icon="receipt"
          tone={Number(unpaid.n) ? "gold" : "emerald"}
          hint={Number(unpaid.n) ? <Money usd={Number(unpaid.sum)} /> : "Her şey ödendi"}
          href="/panel/faturalar"
        />
        <StatTile label="Açık destek" value={Number(openT.n)} icon="help" tone="gold" href="/panel/destek" />
      </div>

      <div className="mt-10 mb-4 flex items-center justify-between">
        <h2 className="text-lg">Hizmetlerim</h2>
      </div>
      {visible.length === 0 ? (
        <Empty icon="server">
          Henüz hizmetin yok. <Link href="/panel/ucretsiz" className="text-accent underline">Ücretsiz Minecraft sunucunu al</Link> ya da{" "}
          <Link href="/#paketler" className="text-accent underline">bir paket seç</Link>.
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map(({ s, p }) => {
            const cat = CAT[p.category] ?? CAT.minecraft;
            const address = s.subdomain ?? (s.serverIp ? `${s.serverIp}:${s.serverPort}` : s.domain);
            return (
              <Link key={s.id} href={`/panel/hizmet/${s.id}`} className="card-mc group block p-5 transition hover:-translate-y-0.5 hover:border-accent-3">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent ring-1 ring-accent/20">
                    <Icon name={cat.icon} className="h-5 w-5" />
                  </span>
                  <div className="flex items-center gap-2">
                    {s.sleeping && <span className="rounded-full bg-diamond/10 px-2 py-0.5 text-xs text-diamond ring-1 ring-diamond/25">Uykuda</span>}
                    <Badge status={s.status} />
                  </div>
                </div>
                <p className="mt-4 font-semibold">{p.name}</p>
                <p className="text-xs text-muted">{cat.label}{p.isFree ? " · Ücretsiz" : ""}</p>
                {address && <p className="mt-3 truncate rounded-md bg-black/30 px-2.5 py-1.5 font-mono text-xs text-foreground/80">{address}</p>}
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                  <span>{p.isFree ? "Süresiz" : s.billingCycle === "trial" ? `Deneme bitişi ${fmtDate(s.nextDueAt)}` : `Yenileme ${fmtDate(s.nextDueAt)}`}</span>
                  <span className="flex items-center gap-1 text-accent opacity-0 transition group-hover:opacity-100">Yönet <Icon name="arrow" className="h-3.5 w-3.5" /></span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
