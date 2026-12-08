import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/** Giriş/kayıt ekranlarının başlık bloğu. */
export function AuthHeading({ title, children, icon }: { title: string; children?: ReactNode; icon?: IconName }) {
  return (
    <div className="mb-6">
      {icon && (
        <span className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-border bg-surface text-foreground">
          <Icon name={icon} className="h-5 w-5" />
        </span>
      )}
      <h1 className="text-[20px] font-semibold leading-tight tracking-tight">{title}</h1>
      {children && <p className="mt-2.5 text-[14px] leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

/** Formun altındaki ayırıcı + alternatif yol. */
export function AuthAlt({ children }: { children: ReactNode }) {
  return <div className="mt-6 border-t border-border pt-5 text-center text-[14px] text-muted">{children}</div>;
}

/** Başarı / bilgi durumu kutusu (çıkış yapıldı, link gönderildi vb.). */
export function AuthNotice({ tone = "ok", children }: { tone?: "ok" | "info"; children: ReactNode }) {
  const cls = tone === "ok" ? "border-accent/25 bg-accent/[0.07] text-accent" : "border-border-2 bg-surface text-muted";
  return (
    <div className={"mb-6 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-[14px] " + cls}>
      <Icon name={tone === "ok" ? "check" : "alert"} className="mt-0.5 h-[18px] w-[18px] shrink-0" />
      <div className="text-foreground/90">{children}</div>
    </div>
  );
}
