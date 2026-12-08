import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Money } from "@/components/currency";
import { Icon } from "@/components/icons";
import { Alert, Badge, Empty, fmtDate, PageTitle, StatTile } from "@/components/ui";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { payInvoice } from "../actions";

export const metadata = { title: "Faturalar" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ odeme?: string }> }) {
  const user = await requireUser();
  const { odeme } = await searchParams;
  const rows = await db.select().from(invoices).where(eq(invoices.userId, user.id)).orderBy(desc(invoices.createdAt));
  const unpaid = rows.filter((i) => i.status === "unpaid");
  const unpaidSum = unpaid.reduce((a, i) => a + Number(i.amountUsd), 0);
  const year = new Date().getFullYear();
  const paidYear = rows.filter((i) => i.status === "paid" && (i.paidAt ?? i.createdAt).getFullYear() === year).reduce((a, i) => a + Number(i.amountUsd), 0);

  return (
    <>
      <PageTitle description="Siparişlerin ve yenilemelerin. Resmi faturan ödeme sonrası Polar tarafından e-postana gönderilir.">Faturalar</PageTitle>
      {odeme === "tamam" && (
        <div className="mb-6">
          <Alert tone="emerald">Ödemen alındı, teşekkürler. Hizmetin birkaç dakika içinde otomatik olarak kurulacak.</Alert>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile highlight label="Ödenmemiş" value={<Money usd={unpaidSum} />} hint={unpaid.length ? `${unpaid.length} fatura ödeme bekliyor` : "Hepsi ödendi"} />
        <StatTile label={`${year} yılında ödenen`} value={<Money usd={paidYear} />} icon="receipt" hint="Bu yılki toplam harcaman" />
        <StatTile label="Toplam fatura" value={rows.length} icon="file" hint="Hesabın açıldığından beri" />
      </div>

      <section className="card-mc p-3">
        <p className="px-3 pb-3 pt-2 text-[16px] font-semibold">Tüm faturalar</p>
        {rows.length === 0 ? (
          <Empty icon="receipt">Henüz faturan yok. İlk siparişinden sonra burada görünecek.</Empty>
        ) : (
          <ul className="space-y-1.5">
            {rows.map((i) => (
              <li key={i.id} className="row-item">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                  <Icon name="file" className="h-[18px] w-[18px]" />
                </span>
                <Link href={`/panel/faturalar/${i.id}`} className="min-w-0 flex-1">
                  <span className="block font-mono text-[14px] font-semibold">{i.number}</span>
                  <span className="block text-[13px] text-muted">
                    {i.status === "paid" ? `Ödendi: ${fmtDate(i.paidAt)}` : `Oluşturuldu: ${fmtDate(i.createdAt)}`}
                  </span>
                </Link>
                <span className="hidden text-right text-[14px] font-semibold tabular-nums sm:block">
                  <Money usd={Number(i.amountUsd)} />
                </span>
                <Badge status={i.status} />
                {i.status === "unpaid" ? (
                  <form action={payInvoice.bind(null, i.id)}>
                    <button className="btn-mc !h-8 text-sm">Öde</button>
                  </form>
                ) : (
                  <Link href={`/panel/faturalar/${i.id}`} className="btn-mc-ghost !h-8 text-sm">Görüntüle</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
