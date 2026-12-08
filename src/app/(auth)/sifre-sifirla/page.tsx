import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthAlt, AuthHeading } from "@/components/auth-ui";
import { PasswordInput } from "@/components/password-input";
import { Field } from "@/components/ui";
import { resetPassword } from "../actions";

export const metadata = { title: "Yeni şifre", robots: { index: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <AuthHeading title="Yeni şifreni belirle" icon="lock">
        Şifren değiştiğinde diğer cihazlardaki oturumların açık kalır. Şüpheli bir durum varsa giriş yaptıktan sonra Hesap sayfasından iki adımlı doğrulamayı aç.
      </AuthHeading>
      <ActionForm action={resetPassword} submit="Şifremi güncelle" buttonClass="btn-mc w-full !h-10 !text-[14px]" className="space-y-5">
        <input type="hidden" name="token" value={token} />
        <Field label="Yeni şifre" hint="En az 8 karakter.">
          <PasswordInput name="password" required minLength={8} autoComplete="new-password" />
        </Field>
        <Field label="Yeni şifre (tekrar)">
          <PasswordInput name="password2" required minLength={8} autoComplete="new-password" />
        </Field>
      </ActionForm>
      <AuthAlt>
        <Link href="/giris" className="font-semibold text-foreground hover:underline">Giriş sayfasına dön</Link>
      </AuthAlt>
    </>
  );
}
