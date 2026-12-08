import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { resetPassword } from "../actions";

export const metadata = { title: "Yeni şifre", robots: { index: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1 className="mb-6 text-xl font-bold">Yeni şifre belirle</h1>
      <ActionForm action={resetPassword} submit="Şifreyi güncelle">
        <input type="hidden" name="token" value={token} />
        <Field label="Yeni şifre">
          <Input name="password" type="password" required minLength={8} />
        </Field>
      </ActionForm>
    </>
  );
}
