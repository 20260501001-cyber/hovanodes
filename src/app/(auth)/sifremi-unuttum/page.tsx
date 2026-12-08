import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { requestReset } from "../actions";

export const metadata = { title: "Şifremi unuttum", robots: { index: false } };

export default function ForgotPage() {
  return (
    <>
      <h1 className="mb-6 text-xl font-bold">Şifremi unuttum</h1>
      <ActionForm action={requestReset} submit="Sıfırlama linki gönder">
        <Field label="E-posta">
          <Input name="email" type="email" required />
        </Field>
      </ActionForm>
    </>
  );
}
