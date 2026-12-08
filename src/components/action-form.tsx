"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/lib/form";
import { Icon } from "./icons";
import { btnPrimary } from "./ui";

/**
 * Sunucu aksiyonu formu.
 * React varsayılan olarak her gönderimden sonra formu sıfırlar; hata durumunda kullanıcının yazdıkları kaybolmasın diye
 * gönderimi elle yapıyoruz ve formu yalnızca başarılı sonuçta temizliyoruz.
 */
export function ActionForm({
  action,
  children,
  submit = "Kaydet",
  className = "space-y-4",
  buttonClass = btnPrimary,
  confirm,
  resetOnSuccess = true,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  children?: ReactNode;
  submit?: string;
  className?: string;
  buttonClass?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  // Satır içi (flex) formlarda mesajlar küçük metin olarak gösterilir.
  const compact = /^(inline-)?flex\b/.test(className);

  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {compact && (state?.error || state?.ok) && (
        <span role={state?.error ? "alert" : "status"} className={"text-xs " + (state?.error ? "text-redstone" : "text-accent")}>
          {state?.error ?? state?.ok}
        </span>
      )}
      {!compact && state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-redstone/25 bg-redstone/[0.07] px-3.5 py-2.5 text-sm text-redstone">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </p>
      )}
      {!compact && state?.ok && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-accent/25 bg-accent/[0.07] px-3.5 py-2.5 text-sm text-accent">
          <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" /> {state.ok}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Bekle..." : submit}
      </button>
    </form>
  );
}
