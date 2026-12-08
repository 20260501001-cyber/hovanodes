import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Badge, PageTitle, Table, Td, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { tickets, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";

export default async function AdminTickets() {
  await requirePermission("tickets.reply");
  const rows = await db
    .select({ t: tickets, email: users.email })
    .from(tickets)
    .innerJoin(users, eq(tickets.userId, users.id))
    .orderBy(desc(tickets.updatedAt))
    .limit(200);
  const order = ["customer_reply", "open", "answered", "closed"];
  rows.sort((a, b) => order.indexOf(a.t.status) - order.indexOf(b.t.status));
  return (
    <>
      <PageTitle description="Müşterilerden gelen talepler. Yanıtladığında müşteriye e-posta gider.">Destek talepleri</PageTitle>
      <Table head={["Konu", "Müşteri", "Departman", "Öncelik", "Durum", "Güncelleme"]}>
        {rows.map(({ t, email }) => (
          <tr key={t.id}>
            <Td><Link href={`/admin/destek/${t.id}`} className="font-semibold text-accent hover:underline">{t.subject}</Link></Td>
            <Td className="text-xs">{email}</Td>
            <Td>{t.department}</Td>
            <Td>{t.priority}</Td>
            <Td><Badge status={t.status} /></Td>
            <Td className="text-xs">{fmtDate(t.updatedAt)}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
