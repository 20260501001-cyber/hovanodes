import { fmtDate } from "./ui";

export function TicketThread({
  messages,
}: {
  messages: { id: string; body: string; createdAt: Date; name: string | null; staff: boolean }[];
}) {
  return (
    <div className="space-y-3">
      {messages.map((m) => (
        <div key={m.id} className={"rounded-2xl border p-4 " + (m.staff ? "border-foreground/30 bg-surface" : "border-border")}>
          <p className="mb-2 text-xs text-muted">
            {m.staff ? `${m.name ?? "Destek"} · Hova Nodes ekibi` : m.name ?? "Müşteri"} · {fmtDate(m.createdAt)}
          </p>
          <p className="whitespace-pre-wrap text-sm">{m.body}</p>
        </div>
      ))}
    </div>
  );
}
