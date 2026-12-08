import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const inputCls =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-foreground/60";
export const btnPrimary =
  "inline-flex items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center justify-center rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface disabled:opacity-50";
export const btnDanger =
  "inline-flex items-center justify-center rounded-lg border border-red-900 px-4 py-2 text-sm font-medium text-red-400 hover:bg-red-950/40";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={inputCls + " " + (props.className ?? "")} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea {...props} className={inputCls + " font-mono " + (props.className ?? "")} />;
}

export function Select(props: ComponentProps<"select">) {
  return <select {...props} className={inputCls + " " + (props.className ?? "")} />;
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-6">
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-4">
          {title && <h2 className="font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">{children}</h1>
      {actions}
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className }: { children: ReactNode; className?: string }) => (
  <td className={"px-4 py-3 " + (className ?? "")}>{children}</td>
);

const STATUS: Record<string, string> = {
  active: "Aktif",
  pending: "Bekliyor",
  provisioning: "Kuruluyor",
  suspended: "Askıda",
  terminated: "Silindi",
  failed: "Hata",
  unpaid: "Ödenmedi",
  paid: "Ödendi",
  cancelled: "İptal",
  refunded: "İade",
  open: "Açık",
  answered: "Yanıtlandı",
  customer_reply: "Müşteri yanıtı",
  closed: "Kapalı",
};

export function Badge({ status }: { status: string }) {
  const good = ["active", "paid", "answered"].includes(status);
  const bad = ["suspended", "failed", "unpaid", "terminated", "customer_reply", "open"].includes(status);
  const cls = good ? "border-green-800 text-green-400" : bad ? "border-amber-800 text-amber-400" : "border-border text-muted";
  return <span className={"rounded-full border px-2 py-0.5 text-xs " + cls}>{STATUS[status] ?? status}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">{children}</p>;
}

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="block rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface hover:text-foreground">
      {children}
    </Link>
  );
}

export const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }) : "-";
