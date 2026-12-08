import { and, eq, gte, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { invoices, services, tickets, users } from "@/db/schema";
import { formatUsd } from "@/lib/currency";

export default async function AdminHome() {
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const count = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
  const [userCount, active, suspended, failed, openTickets, flagged] = await Promise.all([
    count(db.select({ n: sql<number>`count(*)` }).from(users)),
    count(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "active"))),
    count(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "suspended"))),
    count(db.select({ n: sql<number>`count(*)` }).from(services).where(eq(services.status, "failed"))),
    count(db.select({ n: sql<number>`count(*)` }).from(tickets).where(inArray(tickets.status, ["open", "customer_reply"]))),
    count(db.select({ n: sql<number>`count(*)` }).from(users).where(eq(users.flaggedForReview, true))),
  ]);
  const [{ total }] = await db
    .select({ total: sql<string>`coalesce(sum(${invoices.amountUsd}), 0)` })
    .from(invoices)
    .where(and(eq(invoices.status, "paid"), gte(invoices.paidAt, monthStart)));

  const tiles: [string, string | number, string][] = [
    ["Bu ay gelir", formatUsd(total), "/admin/faturalar"],
    ["Kullanıcı", userCount, "/admin/kullanicilar"],
    ["Aktif hizmet", active, "/admin/hizmetler"],
    ["Askıda", suspended, "/admin/hizmetler?status=suspended"],
    ["Kurulum hatası", failed, "/admin/hizmetler?status=failed"],
    ["Bekleyen destek", openTickets, "/admin/destek"],
    ["Onay bekleyen hesap", flagged, "/admin/kullanicilar?flagged=1"],
  ];
  return (
    <>
      <PageTitle>Genel bakış</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([label, value, href]) => (
          <Link key={label} href={href}>
            <Card>
              <p className="text-sm text-muted">{label}</p>
              <p className="mt-1 text-3xl font-bold">{value}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
