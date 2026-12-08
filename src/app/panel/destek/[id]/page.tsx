import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { ActionForm } from "@/components/action-form";
import { TicketThread } from "@/components/ticket-thread";
import { Badge, Card, fmtDate, Textarea } from "@/components/ui";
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
      <div>
        <Link href="/panel/destek" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
          <Icon name="arrow" className="h-4 w-4 rotate-180" /> Destek talepleri
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight sm:text-[34px]">{ticket.subject}</h1>
            <p className="mt-1.5 text-[15px] text-muted">
              Talep açıldı: {fmtDate(ticket.createdAt)} · {messages.length} mesaj
            </p>
          </div>
          <Badge status={ticket.status} />
        </div>
      </div>
      <TicketThread messages={messages.map((x) => ({ ...x.m, name: x.name, staff: !!x.staff }))} />
      {ticket.status !== "closed" && (
        <Card title="Yanıt yaz" icon="headset">
          <ActionForm action={replyTicket} submit="Yanıtı gönder">
            <input type="hidden" name="ticketId" value={ticket.id} />
            <Textarea name="body" rows={5} required className="!font-sans" placeholder="Mesajını yaz..." />
          </ActionForm>
          <form action={closeTicket.bind(null, ticket.id)} className="mt-5 flex items-center justify-between gap-4 border-t border-border pt-5">
            <p className="text-sm text-muted">Sorunun çözüldüyse talebi kapatabilirsin.</p>
            <button className="btn-mc-ghost !py-2 text-sm">Talebi kapat</button>
          </form>
        </Card>
      )}
      {ticket.status === "closed" && (
        <p className="text-center text-sm text-muted">
          Bu talep kapatıldı. Yeni bir sorun için <Link href="/panel/destek/yeni" className="text-link hover:underline">yeni talep aç</Link>.
        </p>
      )}
    </div>
  );
}
