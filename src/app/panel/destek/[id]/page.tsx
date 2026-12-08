import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { TicketThread } from "@/components/ticket-thread";
import { Badge, Card, PageTitle, Textarea } from "@/components/ui";
import { db } from "@/db";
import { ticketMessages, tickets, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { closeTicket, replyTicket } from "../../actions";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, id), eq(tickets.userId, user.id)));
  if (!ticket) notFound();
  const messages = await db
    .select({ m: ticketMessages, name: users.name, staff: users.roleId })
    .from(ticketMessages)
    .innerJoin(users, eq(ticketMessages.authorId, users.id))
    .where(eq(ticketMessages.ticketId, id))
    .orderBy(asc(ticketMessages.createdAt));
  return (
    <div className="space-y-6">
      <PageTitle actions={<Badge status={ticket.status} />}>{ticket.subject}</PageTitle>
      <TicketThread messages={messages.map((x) => ({ ...x.m, name: x.name, staff: !!x.staff }))} />
      {ticket.status !== "closed" && (
        <Card title="Yanıt yaz">
          <ActionForm action={replyTicket} submit="Gönder">
            <input type="hidden" name="ticketId" value={ticket.id} />
            <Textarea name="body" rows={5} required className="font-sans" />
          </ActionForm>
          <form action={closeTicket.bind(null, ticket.id)} className="mt-4">
            <button className="text-sm text-muted underline">Talebi kapat</button>
          </form>
        </Card>
      )}
    </div>
  );
}
