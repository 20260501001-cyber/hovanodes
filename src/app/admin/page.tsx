import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Badge, Card, Empty, fmtDate, PageTitle, StatTile } from "@/components/ui";
import { db } from "@/db";
import { abuseEvents, invoices, marketItems, products, services, tickets, users, withdrawals } from "@/db/schema";
import { Money } from "@/components/currency";

export default async function AdminHome() {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const weekAgo = new Date(now.getTime() - 7 * 86400_000);
  const count = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
  const [userCount, newUsers, active, suspended, failed, openTickets, flagged, pendingItems, pendingWd, abuse] = await Promise.all([
    count(db.select({ n: sql<number>`count(*)` }).from(users)),
    count(db.select({ n: sql<number>`count(*)` }).from(users).where(gte(users.createdAt, weekAgo))),
    count(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "active"))),
    count(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "suspended"))),
    count(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "failed"))),
    count(db.select({ n: sql<number>`count(*)` }).from(tickets).where(inArray(tickets.status, ["open", "customer_reply"]))),
    count(db.select({ n: sql<number>`count(*)` }).from(users).where(eq(users.flaggedForReview, true))),
    count(db.select({ n: sql<number>`count(*)` }).from(marketItems).where(eq(marketItems.status, "pending"))),
    count(db.select({ n: sql<number>`count(*)` }).from(withdrawals).where(eq(withdrawals.status, "pending"))),
    count(db.select({ n: sql<number>`count(*)` }).from(abuseEvents).where(isNull(abuseEvents.resolvedAt))),
  ]);
  const [{ total }] = await db
    .select({ total: sql<string>`coalesce(sum(${invoices.amountUsd}), 0)` })
    .from(invoices)
    .where(and(eq(invoices.status, "paid"), gte(invoices.paidAt, monthStart)));
  const [recent, recentTickets] = await Promise.all([
    db
      .select({ s: services, p: products.name, email: users.email })
      .from(services)
      .innerJoin(products, eq(services.productId, products.id))
      .innerJoin(users, eq(services.userId, users.id))
      .orderBy(desc(services.createdAt))
      .limit(6),
    db
      .select({ t: tickets, email: users.email })
      .from(tickets)
      .innerJoin(users, eq(tickets.userId, users.id))
      .where(inArray(tickets.status, ["open", "customer_reply"]))
      .orderBy(desc(tickets.updatedAt))
      .limit(6),
  ]);

  const todo: [number, string, string][] = [
    [abuse, "kötüye kullanım uyarısı", "/admin/guvenlik"],
    [failed, "kurulumu başarısız hizmet", "/admin/hizmetler?status=failed"],
    [openTickets, "yanıt bekleyen destek talebi", "/admin/destek"],
    [flagged, "onay bekleyen hesap", "/admin/kullanicilar?flagged=1"],
    [pendingItems, "onay bekleyen pazar ürünü", "/admin/pazar"],
    [pendingWd, "para çekme talebi", "/admin/pazar"],
  ];
  const open = todo.filter(([n]) => n > 0);

  return (
    <>
      <PageTitle description={now.toLocaleDateString("tr-TR", { dateStyle: "full", timeZone: "Europe/Istanbul" }) + ", işletmenin özeti."}>Genel bakış</PageTitle>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile highlight label="Bu ay gelir" value={<Money usd={Number(total)} />} hint="Ödenen faturalar" href="/admin/faturalar" />
        <StatTile label="Kullanıcı" value={userCount} hint={`Son 7 günde ${newUsers} yeni kayıt`} href="/admin/kullanicilar" />
        <StatTile label="Aktif hizmet" value={active} hint={suspended ? `${suspended} hizmet askıda` : "Askıda hizmet yok"} href="/admin/hizmetler" />
        <StatTile label="Bekleyen destek" value={openTickets} hint={openTickets ? "Yanıt bekleyen talepler" : "Bekleyen talep yok"} href="/admin/destek" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Yapılacaklar" icon="alert" className="lg:col-span-1">
          {open.length === 0 ? (
            <p className="text-[14px] text-muted">Bekleyen iş yok, her şey yolunda.</p>
          ) : (
            <ul className="space-y-2">
              {open.map(([n, label, href]) => (
                <li key={label}>
                  <Link href={href} className="row-item !bg-panel text-[14px]">
                    <span className="grid h-8 min-w-8 place-items-center rounded-lg bg-redstone px-1.5 text-sm font-bold text-white">{n}</span>
                    <span className="flex-1">{label}</span>
                    <Icon name="arrow" className="h-4 w-4 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Son siparişler" icon="server" className="lg:col-span-2" actions={<Link href="/admin/hizmetler" className="text-[14px] font-medium text-accent hover:underline">Tümü</Link>}>
          {recent.length === 0 ? (
            <Empty>Henüz sipariş yok.</Empty>
          ) : (
            <ul className="space-y-2">
              {recent.map(({ s, p, email }) => (
                <li key={s.id} className="row-item !bg-panel text-[14px]">
                  <div className="min-w-0 flex-1">
                    <Link href={`/panel/hizmet/${s.id}`} className="font-medium hover:text-accent">{p}</Link>
                    <p className="truncate text-xs text-muted">{email}</p>
                  </div>
                  <span className="hidden text-xs text-muted sm:block">{fmtDate(s.createdAt)}</span>
                  <Badge status={s.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title="Yanıt bekleyen talepler" icon="help" actions={<Link href="/admin/destek" className="text-[14px] font-medium text-accent hover:underline">Tümü</Link>}>
          {recentTickets.length === 0 ? (
            <p className="text-sm text-muted">Bekleyen talep yok.</p>
          ) : (
            <ul className="space-y-2">
              {recentTickets.map(({ t, email }) => (
                <li key={t.id} className="row-item !bg-panel text-[14px]">
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/destek/${t.id}`} className="font-medium hover:text-accent">{t.subject}</Link>
                    <p className="truncate text-xs text-muted">{email}</p>
                  </div>
                  <span className="hidden text-xs text-muted sm:block">{fmtDate(t.updatedAt)}</span>
                  <Badge status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
