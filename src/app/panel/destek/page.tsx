import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Badge, Empty, fmtDate, PageTitle, Table, Td, btnPrimary } from "@/components/ui";
import { db } from "@/db";
import { tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";

export default async function TicketsPage() {
  const user = await requireUser();
  const rows = await db.select().from(tickets).where(eq(tickets.userId, user.id)).orderBy(desc(tickets.updatedAt));
  const discord = await getSetting("site.discordInvite");
  return (
    <>
      <PageTitle actions={<Link href="/panel/destek/yeni" className={btnPrimary}>Yeni talep</Link>}>Destek</PageTitle>
      {discord && (
        <p className="mb-4 text-sm text-muted">
          Hızlı destek için <a href={discord} target="_blank" className="underline">Discord sunucumuza</a> katılabilirsiniz.
        </p>
      )}
      {rows.length === 0 ? (
        <Empty>Destek talebiniz yok.</Empty>
      ) : (
        <Table head={["Konu", "Durum", "Son güncelleme"]}>
          {rows.map((t) => (
            <tr key={t.id}>
              <Td><Link href={`/panel/destek/${t.id}`} className="underline">{t.subject}</Link></Td>
              <Td><Badge status={t.status} /></Td>
              <Td>{fmtDate(t.updatedAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
