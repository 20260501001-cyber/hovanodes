import QRCode from "@/components/qr";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, btnGhost } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { totpUri } from "@/lib/security";
import { changePassword, confirmTotp, disableTotp, startTotp } from "../actions";

export default async function AccountPage() {
  const user = await requireUser();
  const secret = user.totpSecret ? decrypt(user.totpSecret) : null;
  return (
    <div className="space-y-6">
      <PageTitle>Hesabım</PageTitle>
      <Card title="Bilgiler">
        <p className="text-sm">{user.name}</p>
        <p className="text-sm text-muted">{user.email} {user.emailVerifiedAt ? "· onaylı" : "· onaysız"}</p>
      </Card>
      <Card title="Şifre değiştir">
        <ActionForm action={changePassword} submit="Şifreyi güncelle">
          <Field label="Mevcut şifre"><Input name="current" type="password" required /></Field>
          <Field label="Yeni şifre"><Input name="next" type="password" required minLength={8} /></Field>
        </ActionForm>
      </Card>
      <Card title="İki adımlı doğrulama (2FA)">
        {user.totpEnabled ? (
          <ActionForm action={disableTotp} submit="2FA'yı kapat" buttonClass={btnGhost}>
            <p className="text-sm text-green-400">2FA açık.</p>
            <Field label="Kapatmak için güncel kod"><Input name="code" inputMode="numeric" required /></Field>
          </ActionForm>
        ) : secret ? (
          <ActionForm action={confirmTotp} submit="Doğrula ve aç">
            <p className="text-sm text-muted">Google Authenticator veya benzeri bir uygulamayla QR kodu okutun.</p>
            <QRCode value={totpUri(secret, user.email)} />
            <p className="font-mono text-xs text-muted">{secret}</p>
            <Field label="Uygulamadaki 6 haneli kod"><Input name="code" inputMode="numeric" required /></Field>
          </ActionForm>
        ) : (
          <ActionForm action={startTotp} submit="2FA kurulumunu başlat">
            <p className="text-sm text-muted">Hesabınızı korumak için 2FA açmanızı öneririz.</p>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
