import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/* ---------- Tasarım dili ----------
   Zemin #050505, panel #0c0c0d, yüzey #121214 / #18181b, kenar #1f1f23.
   Tek yazı ailesi (Plus Jakarta Sans). Vurgu zümrüt, bağlantı mavi, uyarı altın, hata kırmızı.
   Kartlar 20px köşe, düz yüzey, ince kenar. Gradyan ve parıltı yok. */

export const inputCls =
  "w-full rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-[15px] placeholder:text-faint outline-none transition focus:border-border-2 focus:bg-background";
export const btnPrimary = "btn-mc";
export const btnGhost = "btn-mc-ghost";
export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-redstone/30 bg-redstone/10 px-4 py-2.5 text-sm font-semibold text-redstone transition hover:bg-redstone/15";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-foreground/90">{label}</span>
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
        <header className="flex items-center justify-between gap-4 px-6 pt-5">
          <div className="flex min-w-0 items-center gap-3">
            {icon && <Icon name={icon} className="h-5 w-5 shrink-0 text-muted" />}
            <div className="min-w-0">
              {title && <h2 className="truncate text-xl font-bold">{title}</h2>}
              {description && <p className="mt-0.5 truncate text-sm text-muted">{description}</p>}
            </div>
          </div>
          {actions}
        </header>
      )}
      <div className="p-6 pt-5">{children}</div>
    </section>
  );
}

export function PageTitle({ children, actions, description }: { children: ReactNode; actions?: ReactNode; description?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[40px]">{children}</h1>
        {description && <p className="mt-2 text-base text-muted sm:text-lg">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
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
        "relative h-full overflow-hidden rounded-[20px] border p-6 transition " +
        (highlight ? "border-transparent bg-[#ececec] text-[#0a0a0a]" : "border-border bg-surface hover:border-border-2")
      }
    >
      {highlight && <div className="dot-map pointer-events-none absolute inset-0" aria-hidden />}
      <div className="relative flex items-start justify-between gap-3">
        <p className={"text-[15px] font-medium " + (highlight ? "text-[#2a2a2a]" : "text-foreground/85")}>{label}</p>
        {corner ? <span className={"text-sm " + (highlight ? "text-[#555]" : "text-muted")}>{corner}</span> : icon ? <Icon name={icon} className={"h-5 w-5 " + (highlight ? "text-[#555]" : TONES[tone])} /> : null}
      </div>
      <p className="relative mt-2 text-[34px] font-bold leading-tight tracking-tight tabular-nums">{value}</p>
      {hint && <p className={"relative mt-2 text-[15px] " + (highlight ? "text-[#333]" : "text-muted")}>{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="card-mc overflow-hidden !p-0">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-border text-[13px] text-muted">
            <tr>
              {head.map((h, i) => (
                <th key={h + i} className="px-5 py-3.5 font-medium">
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
  <td className={"px-5 py-3.5 align-middle " + (className ?? "")}>{children}</td>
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
    <span className={"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.04] px-2.5 py-1 text-[13px] font-medium " + cls}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {STATUS[status] ?? status}
    </span>
  );
}

export function Empty({ children, icon = "box" }: { children: ReactNode; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border-2 px-6 py-14 text-center text-[15px] text-muted">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-2 text-muted">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div>{children}</div>
    </div>
  );
}

export function Alert({ tone = "gold", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <div className={"flex gap-3 rounded-2xl border p-4 text-[15px] " + ALERT[tone]}>
      <Icon name="alert" className={"mt-0.5 h-5 w-5 shrink-0 " + TONES[tone]} />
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
