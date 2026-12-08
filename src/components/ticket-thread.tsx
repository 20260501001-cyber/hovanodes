import Image from "next/image";
import { fmtDate } from "./ui";

/** Destek yazışması: kendi mesajların sağda, karşı tarafınkiler solda. */
export function TicketThread({
  messages,
  viewer = "customer",
}: {
  messages: { id: string; body: string; createdAt: Date; name: string | null; staff: boolean }[];
  viewer?: "customer" | "staff";
}) {
  return (
    <div className="card-mc space-y-5 p-5 sm:p-6">
      {messages.map((m) => {
        const mine = viewer === "staff" ? m.staff : !m.staff;
        const initials = (m.name || "?").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
        return (
          <div key={m.id} className={"flex gap-3 " + (mine ? "flex-row-reverse" : "")}>
            {m.staff ? (
              <Image src="/logo.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-xl" />
            ) : (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#38bdf8] to-[#0284c7] text-[13px] font-bold text-white">
                {initials}
              </span>
            )}
            <div className={"max-w-[78%] " + (mine ? "text-right" : "")}>
              <p className="mb-1.5 text-[13px] text-muted">
                <span className="font-semibold text-foreground/90">{m.staff ? `${m.name ?? "Destek"} · Hova Nodes` : (m.name ?? "Müşteri")}</span>
                <span className="mx-1.5 text-faint">·</span>
                {fmtDate(m.createdAt)}
              </p>
              <div
                className={
                  "inline-block whitespace-pre-wrap rounded-2xl px-4 py-3 text-left text-[15px] leading-relaxed " +
                  (mine ? "rounded-tr-md bg-accent/[0.12] text-foreground" : "rounded-tl-md bg-surface-2 text-foreground")
                }
              >
                {m.body}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
