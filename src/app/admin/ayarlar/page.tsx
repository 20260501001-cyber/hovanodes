import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { getSettings, SETTING_DEFS, type SettingKey } from "@/lib/settings";
import { saveSettings } from "../actions";

const GROUPS: [string, string][] = [
  ["site.", "Site"],
  ["company.", "Şirket bilgileri (alt bilgi ve yasal sayfalarda görünür)"],
  ["polar.", "Polar ödeme"],
  ["resend.", "E-posta (Resend)"],
  ["mail.", "E-posta (Resend)"],
  ["discord.", "Discord"],
  ["turnstile.", "Robot koruması (Cloudflare Turnstile)"],
  ["currency.", "Kur"],
  ["billing.", "Faturalama otomasyonu"],
  ["free.", "Ücretsiz sunucu"],
  ["sleep.", "Ücretsiz sunucu"],
  ["trial.", "Premium deneme"],
  ["market.", "Pazar yeri ve bakiye"],
  ["wallet.", "Pazar yeri ve bakiye"],
  ["afk.", "AFK servisi"],
  ["ptero.", "Sunucu yazılımları (Pterodactyl)"],
  ["cloudflare.", "Cloudflare (subdomain)"],
  ["abuse.", "Kötüye kullanım izleme"],
];

export default async function SettingsPage() {
  await requirePermission("settings.manage");
  const keys = Object.keys(SETTING_DEFS) as SettingKey[];
  const values = await getSettings(keys);
  const groups = [...new Set(GROUPS.map(([, g]) => g))];
  return (
    <>
      <PageTitle description="Ödeme, e-posta, şirket bilgileri, otomasyon ve tüm bağlantılar. Gizli anahtarlar şifreli saklanır.">Ayarlar</PageTitle>
      <ActionForm action={saveSettings} submit="Tümünü kaydet" className="space-y-6">
        {groups.map((g) => (
          <Card key={g} title={g}>
            <div className="grid gap-4 sm:grid-cols-2">
              {keys
                .filter((k) => GROUPS.find(([p]) => k.startsWith(p))?.[1] === g)
                .map((k) => {
                  const def = SETTING_DEFS[k] as { label: string; secret?: boolean };
                  return (
                    <Field key={k} label={def.label} hint={def.secret ? (values[k] ? "Kayıtlı. Değiştirmek için yenisini yazın." : "Girilmemiş") : undefined}>
                      <Input name={k} type={def.secret ? "password" : "text"} defaultValue={def.secret ? "" : values[k]} autoComplete="off" />
                    </Field>
                  );
                })}
            </div>
          </Card>
        ))}
        <Card title="Polar webhook adresi">
          <p className="text-sm text-muted">
            Polar panelinde webhook olarak <code className="text-foreground">{process.env.APP_URL}/api/webhooks/polar</code> adresini ekleyin ve
            order.paid ile subscription.* olaylarını seçin.
          </p>
        </Card>
      </ActionForm>
    </>
  );
}
