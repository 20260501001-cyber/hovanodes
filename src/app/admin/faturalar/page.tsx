import { desc, eq } from "drizzle-orm";
import { Badge, PageTitle, Table, Td, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { invoices, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { Money } from "@/components/currency";
import { cancelInvoice, markInvoicePaid } from "../actions";

export default async function AdminInvoices() {
  await requirePermission("billing.manage");
  const rows = await db
    .select({ i: invoices, email: users.email })
    .from(invoices)
    .innerJoin(users, eq(invoices.userId, users.id))
    .orderBy(desc(invoices.createdAt))
    .limit(200);
  return (
    <>
      <PageTitle description="Tüm siparişler ve yenilemeler. Ödemeler Polar webhook'u ile otomatik işaretlenir.">Faturalar</PageTitle>
      <Table head={["Fatura", "Müşteri", "Tutar", "Durum", "Tarih", "Polar sipariş", ""]}>
        {rows.map(({ i, email }) => (
          <tr key={i.id}>
            <Td className="font-mono text-xs">{i.number}</Td>
            <Td className="text-xs">{email}</Td>
            <Td><Money usd={Number(i.amountUsd)} /></Td>
            <Td><Badge status={i.status} /></Td>
            <Td className="text-xs">{fmtDate(i.paidAt ?? i.createdAt)}</Td>
            <Td className="font-mono text-xs">{i.polarOrderId ?? "-"}</Td>
            <Td className="space-x-3 text-xs">
              {i.status === "unpaid" && (
                <>
                  <form action={markInvoicePaid.bind(null, i.id)} className="inline"><button className="btn-xs btn-xs-ok">Ödendi işaretle</button></form>
                  <form action={cancelInvoice.bind(null, i.id)} className="inline"><button className="btn-xs btn-xs-bad">İptal</button></form>
                </>
              )}
            </Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
