import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/* ---------- Tasarım dili ----------
   Zemin #08090a, yüzey #111413 → #171b19, kenar #232a26.
   Vurgu zümrüt (#34d399 / #10b981), uyarı altın, hata kızıltaş.
   Başlıklar piksel yazı (Pixelify Sans), gövde Rubik.
   Kartlar 12px köşe, ince kenar + üstte ışık çizgisi. */

export const inputCls =
  "w-full rounded-lg border border-border-2 bg-[#0b0d0c] px-3 py-2.5 text-sm placeholder:text-muted/60 outline-none transition focus:border-accent-2 focus:ring-2 focus:ring-accent/15";
export const btnPrimary = "btn-mc";
export const btnGhost = "btn-mc-ghost";
export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-redstone/40 bg-redstone/10 px-4 py-2 text-sm font-medium text-red-300 transition hover:bg-redstone/20";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-medium text-foreground/90">{label}</span>
      {children}
      {hint && <span className="block text-xs leading-relaxed text-muted">{hint}</span>}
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

export function Card({
  title,
  description,
  icon,
  children,
  actions,
  className = "",
}: {
  title?: string;
  description?: string;
  icon?: IconName;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={"card-mc " + className}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent ring-1 ring-accent/20">
                <Icon name={icon} />
              </span>
            )}
            <div className="min-w-0">
              {title && <h2 className="truncate font-sans text-[15px] font-semibold [text-shadow:none]">{title}</h2>}
              {description && <p className="truncate text-xs text-muted">{description}</p>}
            </div>
          </div>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageTitle({ children, actions, description }: { children: ReactNode; actions?: ReactNode; description?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl leading-tight sm:text-[28px]">{children}</h1>
        {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  emerald: "bg-accent/10 text-accent ring-accent/25",
  gold: "bg-gold/10 text-gold ring-gold/25",
  diamond: "bg-diamond/10 text-diamond ring-diamond/25",
  red: "bg-redstone/10 text-red-300 ring-redstone/25",
} as const;

/** Özet kutucuğu: ikon, etiket, değer ve isteğe bağlı alt yazı. */
export function StatTile({
  label,
  value,
  icon,
  hint,
  href,
  tone = "emerald",
}: {
  label: string;
  value: ReactNode;
  icon: IconName;
  hint?: ReactNode;
  href?: string;
  tone?: keyof typeof TONES;
}) {
  const body = (
    <div className="card-mc group flex h-full items-start gap-4 p-5 transition hover:border-border-2">
      <span className={"grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 " + TONES[tone]}>
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wider text-muted">{label}</p>
        <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
      </div>
      {href && <Icon name="arrow" className="h-4 w-4 text-muted opacity-0 transition group-hover:opacity-100" />}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="card-mc overflow-hidden !p-0">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-white/[0.02] text-[11px] uppercase tracking-wider text-muted">
            <tr>
              {head.map((h, i) => (
                <th key={h + i} className="px-4 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border [&>tr]:transition [&>tr:hover]:bg-white/[0.02]">{children}</tbody>
        </table>
      </div>
    </div>
  );
}

export const Td = ({ children, className }: { children: ReactNode; className?: string }) => (
  <td className={"px-4 py-3 align-middle " + (className ?? "")}>{children}</td>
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
  const warn = ["suspended", "unpaid", "customer_reply", "open", "pending", "provisioning"].includes(status);
  const bad = ["failed", "terminated"].includes(status);
  const cls = good
    ? "bg-accent/10 text-accent ring-accent/25"
    : bad
      ? "bg-redstone/10 text-red-300 ring-redstone/25"
      : warn
        ? "bg-gold/10 text-gold ring-gold/25"
        : "bg-white/5 text-muted ring-border-2";
  return (
    <span className={"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 " + cls}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS[status] ?? status}
    </span>
  );
}

export function Empty({ children, icon = "box" }: { children: ReactNode; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-2 bg-white/[0.01] px-6 py-12 text-center text-sm text-muted">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/[0.04] text-muted ring-1 ring-border-2">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div>{children}</div>
    </div>
  );
}

export function Alert({ tone = "gold", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <div className={"flex gap-3 rounded-xl p-4 text-sm ring-1 " + TONES[tone]}>
      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 text-foreground/90">{children}</div>
    </div>
  );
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
