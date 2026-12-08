import QRCode from "@/components/qr";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { PasswordInput } from "@/components/password-input";
import { Card, Field, fmtDate, Input, PageTitle, btnGhost } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { totpUri } from "@/lib/security";
import { resendVerify } from "@/app/(auth)/actions";
import { changePassword, confirmTotp, disableTotp, startTotp } from "../actions";

export const metadata = { title: "Hesabım" };

export default async function AccountPage() {
  const user = await requireUser();
  const secret = user.totpSecret ? decrypt(user.totpSecret) : null;
  const name = user.name || user.email.split("@")[0];
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      <PageTitle description="Hesap bilgilerin, şifren ve giriş güvenliğin.">Hesabım</PageTitle>
      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Profil özeti */}
        <div className="space-y-6">
          <section className="card-mc p-6">
            <div className="flex items-center gap-4">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-accent text-[16px] font-semibold text-accent-ink">{initials}</span>
              <div className="min-w-0">
                <p className="truncate text-[16px] font-semibold">{name}</p>
                <p className="truncate text-[14px] text-muted">{user.email}</p>
              </div>
            </div>
            <dl className="mt-6 space-y-3 border-t border-border pt-5 text-[14px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">E-posta durumu</dt>
                <dd className={user.emailVerifiedAt ? "text-accent" : "text-gold"}>{user.emailVerifiedAt ? "Onaylı" : "Onay bekliyor"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">İki adımlı doğrulama</dt>
                <dd className={user.totpEnabled ? "text-accent" : "text-muted"}>{user.totpEnabled ? "Açık" : "Kapalı"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Üyelik tarihi</dt>
                <dd>{fmtDate(user.createdAt).split(" ").slice(0, 3).join(" ")}</dd>
              </div>
              {user.roleName && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Rol</dt>
                  <dd>{user.roleName}</dd>
                </div>
              )}
            </dl>
            {!user.emailVerifiedAt && (
              <div className="mt-5">
                <ActionForm action={resendVerify} submit="Onay e-postasını tekrar gönder" buttonClass={btnGhost + " w-full"} />
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <Card title="Şifre değiştir" icon="key" description="Başka sitelerde kullanmadığın, en az 8 karakterli bir şifre seç">
            <ActionForm action={changePassword} submit="Şifreyi güncelle" className="space-y-4">
              <Field label="Mevcut şifre">
                <PasswordInput name="current" required autoComplete="current-password" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Yeni şifre">
                  <PasswordInput name="next" required minLength={8} autoComplete="new-password" />
                </Field>
                <Field label="Yeni şifre (tekrar)">
                  <PasswordInput name="next2" required minLength={8} autoComplete="new-password" />
                </Field>
              </div>
            </ActionForm>
          </Card>

          <Card title="İki adımlı doğrulama" icon="shield" description="Şifren ele geçirilse bile hesabına başkası giremez">
            {user.totpEnabled ? (
              <ActionForm key="off" action={disableTotp} submit="İki adımlı doğrulamayı kapat" buttonClass={btnGhost} className="space-y-4">
                <div className="flex items-start gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] p-4 text-[14px]">
                  <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                  <p>Açık. Her girişte doğrulama uygulamandaki kodu soruyoruz.</p>
                </div>
                <Field label="Kapatmak için uygulamadaki güncel kod">
                  <Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className="max-w-[220px] font-mono tracking-[0.3em]" />
                </Field>
              </ActionForm>
            ) : secret ? (
              <ActionForm key="confirm" action={confirmTotp} submit="Doğrula ve aç" className="space-y-5">
                <ol className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)]">
                  <li className="rounded-2xl bg-white p-3">
                    <QRCode value={totpUri(secret, user.email)} />
                  </li>
                  <li className="space-y-4 text-[14px]">
                    <div>
                      <p className="font-semibold">1. QR kodu okut</p>
                      <p className="mt-1 text-muted">Google Authenticator, Authy, 1Password ya da benzeri bir uygulamada yeni hesap ekle ve kodu okut.</p>
                    </div>
                    <div>
                      <p className="font-semibold">Okutamıyor musun?</p>
                      <p className="mt-1 text-muted">Anahtarı elle gir:</p>
                      <code className="mt-2 block break-all rounded-xl bg-panel px-3 py-2 font-mono text-sm">{secret}</code>
                    </div>
                    <Field label="2. Uygulamada görünen 6 haneli kodu yaz">
                      <Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className="max-w-[220px] font-mono tracking-[0.3em]" />
                    </Field>
                  </li>
                </ol>
              </ActionForm>
            ) : (
              <ActionForm key="start" action={startTotp} submit="Kurulumu başlat" className="space-y-4" resetOnSuccess={false}>
                <p className="max-w-2xl text-[14px] leading-relaxed text-muted">
                  Açtığında girişte şifrenin yanında telefonundaki doğrulama uygulamasının ürettiği 6 haneli kodu da isteriz. Kurulum bir dakika sürer.
                </p>
              </ActionForm>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
