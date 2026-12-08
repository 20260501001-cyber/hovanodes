import { desc, eq } from "drizzle-orm";
import { Badge, Empty, fmtDate, PageTitle, Table, Td } from "@/components/ui";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatTry, formatUsd, getTryRate } from "@/lib/currency";
import { payInvoice } from "../actions";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ odeme?: string }> }) {
  const user = await requireUser();
  const { odeme } = await searchParams;
  const rate = await getTryRate();
  const rows = await db.select().from(invoices).where(eq(invoices.userId, user.id)).orderBy(desc(invoices.createdAt));
  return (
    <>
      <PageTitle>Faturalar</PageTitle>
      {odeme === "tamam" && (
        <p className="mb-6 rounded-2xl border border-green-800 bg-green-950/30 p-4 text-sm">
          Ödemeniz alındı. Hizmetiniz birkaç dakika içinde kurulacak.
        </p>
      )}
      {rows.length === 0 ? (
        <Empty>Henüz faturanız yok.</Empty>
      ) : (
        <Table head={["Fatura", "Tutar", "Durum", "Tarih", ""]}>
          {rows.map((i) => (
            <tr key={i.id}>
              <Td className="font-mono">{i.number}</Td>
              <Td>
                {formatUsd(i.amountUsd)} <span className="text-xs text-muted">{formatTry(i.amountUsd, Number(i.tryRate ?? rate))}</span>
              </Td>
              <Td><Badge status={i.status} /></Td>
              <Td>{fmtDate(i.paidAt ?? i.createdAt)}</Td>
              <Td className="text-right">
                {i.status === "unpaid" && (
                  <form action={payInvoice.bind(null, i.id)}>
                    <button className="underline">Öde</button>
                  </form>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      )}
      <p className="mt-4 text-xs text-muted">
        Ödemeler Polar (Merchant of Record) üzerinden USD olarak alınır. Resmi faturanız Polar tarafından e-postanıza gönderilir.
      </p>
    </>
  );
}
