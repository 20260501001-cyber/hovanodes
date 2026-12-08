import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { FingerprintInput, Turnstile } from "@/components/antibot";
import { Field, Input } from "@/components/ui";
import { getSetting } from "@/lib/settings";
import { register } from "../actions";

export const metadata: Metadata = { title: "Kayıt ol" };

export default async function RegisterPage() {
  const siteKey = await getSetting("turnstile.siteKey");
  return (
    <>
      <h1 className="text-xl font-bold">Hesap oluştur</h1>
      <p className="mb-6 mt-1 text-sm text-muted">E-postanı onayla, ücretsiz Minecraft sunucunu al.</p>
      <ActionForm action={register} submit="Kayıt ol" buttonClass="w-full rounded-lg bg-accent py-2 font-medium text-background">
        <Field label="Ad soyad">
          <Input name="name" required autoComplete="name" />
        </Field>
        <Field label="E-posta">
          <Input name="email" type="email" required autoComplete="email" />
        </Field>
        <Field label="Şifre" hint="En az 8 karakter">
          <Input name="password" type="password" required minLength={8} autoComplete="new-password" />
        </Field>
        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" name="terms" required className="mt-1" />
          <span>
            <Link href="/kullanim-sartlari" className="underline">Kullanım şartlarını</Link> ve{" "}
            <Link href="/gizlilik" className="underline">KVKK aydınlatma metnini</Link> okudum, kabul ediyorum.
          </span>
        </label>
        <Turnstile siteKey={siteKey} />
        <FingerprintInput />
      </ActionForm>
      <p className="mt-6 text-center text-sm text-muted">
        Hesabın var mı? <Link href="/giris" className="text-foreground">Giriş yap</Link>
      </p>
    </>
  );
}
