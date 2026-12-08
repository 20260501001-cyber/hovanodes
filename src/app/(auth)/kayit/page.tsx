import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { FingerprintInput, Turnstile } from "@/components/antibot";
import { AuthAlt, AuthHeading } from "@/components/auth-ui";
import { PasswordInput } from "@/components/password-input";
import { Field, Input } from "@/components/ui";
import { getSetting } from "@/lib/settings";
import { register } from "../actions";

export const metadata: Metadata = { title: "Hesap aç" };

const STEPS = ["Hesabını aç", "E-postanı onayla", "Ücretsiz sunucunu kur"];

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/panel");
  const siteKey = await getSetting("turnstile.siteKey");
  return (
    <>
      <AuthHeading title="Hesap aç">Bir dakikadan kısa sürer. Kart bilgisi istemiyoruz.</AuthHeading>
      <ol className="mb-8 grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="rounded-2xl border border-border bg-surface/60 px-3 py-2.5">
            <span className="text-xs text-faint">Adım {i + 1}</span>
            <p className="mt-0.5 text-[13px] font-medium leading-snug">{s}</p>
          </li>
        ))}
      </ol>
      <ActionForm action={register} submit="Hesabımı oluştur" buttonClass="btn-mc w-full !py-3 !text-[15px]" className="space-y-5">
        <Field label="Ad soyad">
          <Input name="name" required autoComplete="name" placeholder="Adın ve soyadın" />
        </Field>
        <Field label="E-posta adresi" hint="Onay linki bu adrese gelir. Geçici e-posta servisleri kabul edilmez.">
          <Input name="email" type="email" required autoComplete="email" placeholder="ornek@mail.com" />
        </Field>
        <Field label="Şifre" hint="En az 8 karakter. Başka sitelerde kullanmadığın bir şifre seç.">
          <PasswordInput name="password" required minLength={8} autoComplete="new-password" placeholder="••••••••" />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface/60 p-4 text-sm leading-relaxed text-muted">
          <input type="checkbox" name="terms" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#34d399]" />
          <span>
            <Link href="/kullanim-sartlari" className="text-foreground underline underline-offset-2">Kullanım şartlarını</Link> okudum ve kabul ediyorum.
            Kişisel verilerimin <Link href="/gizlilik" className="text-foreground underline underline-offset-2">gizlilik politikasında</Link> anlatıldığı şekilde işleneceğini biliyorum.
          </span>
        </label>
        <Turnstile siteKey={siteKey} />
        <FingerprintInput />
      </ActionForm>
      <AuthAlt>
        Zaten hesabın var mı? <Link href="/giris" className="font-semibold text-foreground hover:underline">Giriş yap</Link>
      </AuthAlt>
    </>
  );
}
