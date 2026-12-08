import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/* ---------- Tasarım dili ----------
   Ayrıntı globals.css başındaki notta. Input/select 38px sabit yükseklik, kart 14px köşe,
   tek vurgu (zümrüt), durumlar tek rozet stilinde. */

export const inputCls =
  "w-full min-h-[38px] rounded-xl border border-border-2 bg-background px-3 py-2 text-[14px] placeholder:text-faint outline-none transition focus:border-accent/50";
export const btnPrimary = "btn-mc";
export const btnGhost = "btn-mc-ghost";
export const btnDanger =
  "inline-flex h-[38px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-redstone/35 bg-transparent px-4 text-[14px] font-semibold text-redstone transition hover:bg-redstone/10";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-[13px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="block text-[12px] leading-relaxed text-faint">{hint}</span>}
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
        <header className="flex min-h-[56px] items-center justify-between gap-4 border-b border-border px-5 py-3">
          <div className="min-w-0">
            {title && <h2 className="truncate text-[16px] font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 truncate text-[13px] text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageTitle({ children, actions, description }: { children: ReactNode; actions?: ReactNode; description?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{children}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-[14px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const ALERT = {
  emerald: "border-accent/25 bg-accent/[0.06]",
  gold: "border-gold/25 bg-gold/[0.06]",
  diamond: "border-link/25 bg-link/[0.06]",
  red: "border-redstone/25 bg-redstone/[0.06]",
} as const;

const TONES = {
  emerald: "text-accent",
  gold: "text-gold",
  diamond: "text-diamond",
  red: "text-redstone",
} as const;

/** Özet kartı: etiket, büyük değer, alt yazı. İsteğe bağlı vurgulu (açık zemin) hâl. */
export function StatTile({
  label,
  value,
  icon,
  hint,
  href,
  tone = "emerald",
  highlight,
  corner,
}: {
  label: string;
  value: ReactNode;
  icon?: IconName;
  hint?: ReactNode;
  href?: string;
  tone?: keyof typeof TONES;
  highlight?: boolean;
  corner?: ReactNode;
}) {
  const body = (
    <div
      className={
        "relative flex h-full min-h-[112px] flex-col rounded-3xl border border-border bg-surface p-5 transition " +
        (href ? "hover:border-border-2 " : "") +
        (highlight ? "before:absolute before:inset-x-5 before:top-0 before:h-px before:bg-accent/60" : "")
      }
    >
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-[13px] font-medium text-muted">{label}</p>
        {corner ? <span className="truncate text-[12px] text-faint">{corner}</span> : icon ? <Icon name={icon} className={"h-4 w-4 shrink-0 " + TONES[tone]} /> : null}
      </div>
      <p className="mt-2 truncate text-[28px] font-semibold leading-tight tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-auto truncate pt-1 text-[13px] text-faint">{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="card-mc overflow-hidden !p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[14px]">
          <thead className="border-b border-border bg-panel text-[12px] uppercase tracking-wide text-faint">
            <tr>
              {head.map((h, i) => (
                <th key={h + i} className="h-10 whitespace-nowrap px-4 font-medium">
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
  <td className={"h-12 px-4 py-2.5 align-middle " + (className ?? "")}>{children}</td>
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
  const cls = good ? "text-accent" : bad ? "text-redstone" : warn ? "text-gold" : "text-muted";
  return (
    <span className={"inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-current/20 px-2.5 text-[12px] font-medium " + cls}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS[status] ?? status}
    </span>
  );
}

export function Empty({ children, icon = "box" }: { children: ReactNode; icon?: IconName }) {
  return (
    <div data-icon={icon} className="rounded-xl border border-dashed border-border-2 px-6 py-10 text-center text-[14px] text-muted">
      {children}
    </div>
  );
}

export function Alert({ tone = "gold", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <div className={"flex items-start gap-3 rounded-xl border px-4 py-3 text-[14px] " + ALERT[tone]}>
      <Icon name="alert" className={"mt-0.5 h-4 w-4 shrink-0 " + TONES[tone]} />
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
