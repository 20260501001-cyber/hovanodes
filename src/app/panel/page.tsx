import { and, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { resendVerify } from "@/app/(auth)/actions";
import { ActionForm } from "@/components/action-form";
import { Money } from "@/components/currency";
import { InvoiceList, ServiceList, type InvoiceRow, type ServiceRow } from "@/components/dashboard-lists";
import { Icon } from "@/components/icons";
import { Alert, StatTile, btnGhost } from "@/components/ui";
import { db } from "@/db";
import { invoices, products, services } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import type { Cycle } from "@/lib/currency";

const day = (d: Date) => d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });

export default async function PanelHome() {
  const user = await requireUser();
  const [rows, inv, [unpaid]] = await Promise.all([
    db
      .select({ s: services, p: products })
      .from(services)
      .innerJoin(products, eq(services.productId, products.id))
      .where(eq(services.userId, user.id))
      .orderBy(desc(services.createdAt)),
    db.select().from(invoices).where(eq(invoices.userId, user.id)).orderBy(desc(invoices.createdAt)).limit(20),
    db
      .select({ n: sql<number>`count(*)`, sum: sql<string>`coalesce(sum(${invoices.amountUsd}),0)` })
      .from(invoices)
      .where(and(eq(invoices.userId, user.id), eq(invoices.status, "unpaid"))),
  ]);

  const visible = rows.filter((r) => r.s.status !== "terminated");
  const active = visible.filter((r) => r.s.status === "active").length;
  const attention = visible.filter((r) => ["failed", "suspended", "pending"].includes(r.s.status)).length;
  const priceOf = (r: (typeof rows)[number]) => Number(r.p.pricesUsd[(r.s.billingCycle ?? "monthly") as Cycle] ?? 0);
  const next = visible
    .filter((r) => r.s.status === "active" && !r.p.isFree && r.s.nextDueAt && r.s.billingCycle !== "trial")
    .sort((a, b) => a.s.nextDueAt!.getTime() - b.s.nextDueAt!.getTime())[0];
  const first = (user.name ?? "").trim().split(/\s+/)[0];

  const serviceRows: ServiceRow[] = visible.map((r) => ({
    id: r.s.id,
    name: r.p.name,
    category: r.p.category,
    status: r.s.status,
    sleeping: r.s.sleeping,
    address: r.s.subdomain ?? (r.s.serverIp ? `${r.s.serverIp}:${r.s.serverPort}` : r.s.domain),
    priceUsd: priceOf(r),
    cycle: r.s.billingCycle,
    isFree: r.p.isFree,
    reason: r.s.suspendReason,
    createdAt: r.s.createdAt.toISOString(),
  }));
  const invoiceRows: InvoiceRow[] = inv.map((i) => ({
    id: i.id,
    number: i.number,
    amountUsd: Number(i.amountUsd),
    status: i.status,
    date: day(i.paidAt ?? i.createdAt),
  }));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Kontrol paneli</h1>
          <p className="mt-1.5 text-[14px] text-muted">{first ? `Hoş geldin ${first}. ` : ""}Hizmetlerin ve faturaların burada.</p>
        </div>
        <Link href="/panel/market" className="btn-mc">Yeni hizmet</Link>
      </div>
      {!user.emailVerifiedAt && (
        <div className="mb-6">
          <Alert>
            <p>E-posta adresin henüz onaylanmadı. Ücretsiz sunucu almak ve pazar yerinde satış yapmak için onay gerekiyor.</p>
            <ActionForm action={resendVerify} submit="Onay e-postasını tekrar gönder" className="mt-3" buttonClass={btnGhost + " !h-8 text-sm"} />
          </Alert>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          highlight
          label="Aktif hizmetler"
          value={active}
          hint={attention ? `${attention} hizmet ilgi bekliyor` : visible.length ? "Hepsi yolunda" : "Henüz hizmet yok"}
        />
        <StatTile
          label="Sonraki ödeme"
          value={next ? <Money usd={priceOf(next)} /> : "Ödeme yok"}
          hint={next ? `${next.p.name}, ${day(next.s.nextDueAt!)} tarihinde` : "Yaklaşan yenileme ya da açık fatura yok."}
        />
        <StatTile
          label="Ödenmemiş tutar"
          value={<Money usd={Number(unpaid.sum)} />}
          corner={
            <Link href="/panel/bakiye" className="hover:text-foreground">
              <Money usd={Number(user.balanceUsd)} /> bakiye
            </Link>
          }
          hint={Number(unpaid.n) ? `${unpaid.n} fatura ödeme bekliyor` : "Tüm faturaların ödendi"}
        />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <section className="card-mc p-5">
          <header className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-[16px] font-semibold">Hizmetler</h2>
            <Link href="/panel/market" className="flex items-center gap-1.5 text-[14px] font-medium text-accent hover:underline">
              Hizmet satın al <Icon name="arrow" className="h-4 w-4" />
            </Link>
          </header>
          <ServiceList rows={serviceRows} />
          {visible.length === 0 && (
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Link href="/panel/ucretsiz" className="btn-mc">Ücretsiz Minecraft sunucusu al</Link>
              <Link href="/panel/market" className="btn-mc-ghost">Paketleri incele</Link>
            </div>
          )}
        </section>

        <section className="card-mc p-5">
          <header className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-[16px] font-semibold">Son faturalar</h2>
            <Link href="/panel/faturalar" className="flex items-center gap-1.5 text-[14px] font-medium text-accent hover:underline">
              Tüm faturalar <Icon name="arrow" className="h-4 w-4" />
            </Link>
          </header>
          <InvoiceList rows={invoiceRows} />
        </section>
      </div>
    </>
  );
}
