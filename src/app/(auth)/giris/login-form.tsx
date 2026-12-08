"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { FingerprintInput } from "@/components/antibot";
import { Icon } from "@/components/icons";
import { PasswordInput } from "@/components/password-input";
import { Field, Input } from "@/components/ui";
import { login } from "../actions";

/** İki aşamalı giriş: önce e-posta + şifre, 2FA açıksa aynı formda kod adımı. Yazılanlar hiçbir adımda silinmez. */
export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, null);
  const need2fa = !!state?.need2fa;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <div className={need2fa ? "hidden" : "space-y-5"}>
        <Field label="E-posta adresi">
          <Input name="email" type="email" required autoComplete="email" placeholder="ornek@mail.com" />
        </Field>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-foreground/90">Şifre</label>
            <Link href="/sifremi-unuttum" className="text-sm text-link hover:underline">Şifremi unuttum</Link>
          </div>
          <PasswordInput id="password" name="password" required autoComplete="current-password" placeholder="••••••••" />
        </div>
      </div>

      {need2fa && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface/60 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2">
              <Icon name="shield" className="h-[18px] w-[18px]" />
            </span>
            <div className="text-[14.5px] leading-relaxed">
              <p className="font-semibold">İki adımlı doğrulama</p>
              <p className="text-muted">Doğrulama uygulamandaki (Google Authenticator, Authy vb.) 6 haneli kodu gir.</p>
            </div>
          </div>
          <Field label="Doğrulama kodu">
            <Input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={6}
              autoFocus
              required
              className="text-center font-mono !text-xl tracking-[0.4em]"
            />
          </Field>
        </div>
      )}

      <FingerprintInput />
      {next && <input type="hidden" name="next" value={next} />}

      {state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-redstone/25 bg-redstone/[0.07] px-3.5 py-2.5 text-sm text-redstone">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-mc w-full !py-3 !text-[15px]">
        {pending ? "Kontrol ediliyor..." : need2fa ? "Doğrula ve giriş yap" : "Giriş yap"}
      </button>
      {need2fa && (
        <p className="text-center text-sm text-muted">
          Uygulamana erişemiyor musun? <Link href="/kurumsal" className="text-link hover:underline">Bize ulaş</Link>
        </p>
      )}
    </form>
  );
}
