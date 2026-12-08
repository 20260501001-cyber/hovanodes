import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { AuthAlt, AuthHeading } from "@/components/auth-ui";
import { Field, Input } from "@/components/ui";
import { requestReset } from "../actions";

export const metadata = { title: "Şifremi unuttum", robots: { index: false } };

export default function ForgotPage() {
  return (
    <>
      <AuthHeading title="Şifreni mi unuttun?" icon="key">
        Hesabına kayıtlı e-posta adresini yaz. Yeni şifre belirlemen için bir link gönderelim. Link bir saat geçerlidir.
      </AuthHeading>
      <ActionForm action={requestReset} submit="Sıfırlama linkini gönder" buttonClass="btn-mc w-full !py-3 !text-[15px]" className="space-y-5">
        <Field label="E-posta adresi">
          <Input name="email" type="email" required autoComplete="email" placeholder="ornek@mail.com" />
        </Field>
      </ActionForm>
      <p className="mt-6 text-sm leading-relaxed text-faint">
        E-posta birkaç dakika içinde gelmezse gereksiz (spam) klasörüne bak. Hesabına artık erişimin olmayan bir adresle açtıysan destek ekibine yaz.
      </p>
      <AuthAlt>
        Şifreni hatırladın mı? <Link href="/giris" className="font-semibold text-foreground hover:underline">Giriş yap</Link>
      </AuthAlt>
    </>
  );
}
