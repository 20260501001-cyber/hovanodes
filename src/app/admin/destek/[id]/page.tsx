import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { TicketThread } from "@/components/ticket-thread";
import { Badge, Card, PageTitle, Textarea } from "@/components/ui";
import { db } from "@/db";
import { ticketMessages, tickets, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { staffCloseTicket, staffReply } from "../../actions";

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("tickets.reply");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [row] = await db
    .select({ t: tickets, email: users.email })
    .from(tickets)
    .innerJoin(users, eq(tickets.userId, users.id))
    .where(eq(tickets.id, id));
  if (!row) notFound();
  const messages = await db
    .select({ m: ticketMessages, name: users.name, staff: users.roleId })
    .from(ticketMessages)
    .innerJoin(users, eq(ticketMessages.authorId, users.id))
    .where(eq(ticketMessages.ticketId, id))
    .orderBy(asc(ticketMessages.createdAt));
  return (
    <div className="space-y-6">
      <PageTitle actions={<Badge status={row.t.status} />}>{row.t.subject}</PageTitle>
      <p className="text-sm text-muted">
        {row.email} · {row.t.department} · {row.t.priority}
        {row.t.serviceId && <> · <Link href={`/panel/hizmet/${row.t.serviceId}`} className="font-semibold text-accent hover:underline">İlgili hizmet</Link></>}
      </p>
      <TicketThread viewer="staff" messages={messages.map((x) => ({ ...x.m, name: x.name, staff: !!x.staff }))} />
      <Card title="Yanıt">
        <ActionForm action={staffReply} submit="Yanıtla">
          <input type="hidden" name="ticketId" value={id} />
          <Textarea name="body" rows={6} required className="font-sans" />
        </ActionForm>
        {row.t.status !== "closed" && (
          <form action={staffCloseTicket.bind(null, id)} className="mt-4">
            <button className="text-sm text-muted underline">Talebi kapat</button>
          </form>
        )}
      </Card>
    </div>
  );
}
