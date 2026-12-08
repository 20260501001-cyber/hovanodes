import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { FingerprintInput } from "@/components/antibot";
import { Field, Input } from "@/components/ui";
import { login } from "../actions";

export const metadata: Metadata = { title: "Giriş yap", robots: { index: false } };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-6 text-xl font-bold">Giriş yap</h1>
      <ActionForm action={login} submit="Giriş yap" buttonClass="w-full rounded-lg bg-accent py-2 font-medium text-background">
        <Field label="E-posta">
          <Input name="email" type="email" required autoComplete="email" />
        </Field>
        <Field label="Şifre">
          <Input name="password" type="password" required autoComplete="current-password" />
        </Field>
        <Field label="2FA kodu" hint="Sadece iki adımlı doğrulama açıksa">
          <Input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" />
        </Field>
        <FingerprintInput />
      </ActionForm>
      <div className="mt-6 flex justify-between text-sm text-muted">
        <Link href="/sifremi-unuttum" className="hover:text-foreground">Şifremi unuttum</Link>
        <Link href="/kayit" className="hover:text-foreground">Hesap oluştur</Link>
      </div>
    </>
  );
}
