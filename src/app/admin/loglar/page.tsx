import { desc, eq } from "drizzle-orm";
import { PageTitle, Table, Td, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";

export default async function LogsPage() {
  await requirePermission("settings.manage");
  const rows = await db
    .select({ l: auditLogs, email: users.email })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorId, users.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(300);
  return (
    <>
      <PageTitle description="Panelde yapılan önemli işlemlerin kaydı: kim, ne zaman, neyi değiştirdi.">İşlem kayıtları</PageTitle>
      <Table head={["Zaman", "Kim", "İşlem", "Hedef"]}>
        {rows.map(({ l, email }) => (
          <tr key={l.id}>
            <Td className="text-xs">{fmtDate(l.createdAt)}</Td>
            <Td className="text-xs">{email ?? "Sistem"}</Td>
            <Td className="font-mono text-xs">{l.action}</Td>
            <Td className="font-mono text-xs">{l.target ?? "-"}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
