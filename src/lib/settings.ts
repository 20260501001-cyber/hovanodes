import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { decrypt, encrypt } from "./crypto";

// Admin panelinden düzenlenen tüm ayarlar. secret=true olanlar şifreli saklanır ve formda gösterilmez.
export const SETTING_DEFS = {
  "site.name": { label: "Site adı", default: "Hova Nodes" },
  "site.discordInvite": { label: "Discord davet linki", default: "" },
  "polar.accessToken": { label: "Polar erişim anahtarı (OAT)", default: "", secret: true },
  "polar.webhookSecret": { label: "Polar webhook secret", default: "", secret: true },
  "polar.sandbox": { label: "Polar sandbox modu (true/false)", default: "true" },
  "resend.apiKey": { label: "Resend API anahtarı", default: "", secret: true },
  "mail.from": { label: "Gönderen e-posta", default: "Hova Nodes <noreply@hovanodes.com>" },
  "discord.webhookUrl": { label: "Discord bildirim webhook URL", default: "", secret: true },
  "turnstile.siteKey": { label: "Cloudflare Turnstile site key", default: "" },
  "turnstile.secretKey": { label: "Cloudflare Turnstile secret key", default: "", secret: true },
  "currency.tryRate": { label: "USD/TRY kuru (boşsa otomatik)", default: "" },
  "billing.reminderDays": { label: "Vade hatırlatması (gün önce)", default: "3" },
  "billing.suspendAfterDays": { label: "Ödenmezse askıya alma (vade + gün)", default: "1" },
  "billing.terminateAfterDays": { label: "Askıdan sonra silme (vade + gün)", default: "7" },
  "free.enabled": { label: "Ücretsiz sunucu açık (true/false)", default: "true" },
  "free.autoStopHours": { label: "Ücretsiz: panel aktivitesi yoksa kapatma (saat)", default: "24" },
  "free.inactiveDeleteDays": { label: "Ücretsiz: hareketsizlikte silme (gün)", default: "10" },
  "free.maxPerIp": { label: "Ücretsiz: aynı IP'den en fazla sunucu", default: "1" },
  "free.extraBlockedDomains": { label: "Ek engelli e-posta alan adları (virgülle)", default: "" },
} as const satisfies Record<string, { label: string; default: string; secret?: boolean }>;

export type SettingKey = keyof typeof SETTING_DEFS;

export async function getSettings<K extends SettingKey>(keys: K[]): Promise<Record<K, string>> {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys));
  const out = {} as Record<K, string>;
  for (const k of keys) {
    const row = rows.find((r) => r.key === k);
    out[k] = row ? (row.encrypted ? decrypt(row.value) : row.value) : SETTING_DEFS[k].default;
  }
  return out;
}

export async function getSetting(key: SettingKey): Promise<string> {
  return (await getSettings([key]))[key];
}

export const getNumber = async (key: SettingKey) => Number(await getSetting(key)) || 0;
export const getBool = async (key: SettingKey) => (await getSetting(key)) === "true";

export async function setSetting(key: SettingKey, value: string) {
  const def = SETTING_DEFS[key] as { secret?: boolean };
  const secret = !!def.secret;
  const stored = secret && value ? encrypt(value) : value;
  await db
    .insert(settings)
    .values({ key, value: stored, encrypted: secret && !!value })
    .onConflictDoUpdate({ target: settings.key, set: { value: stored, encrypted: secret && !!value } });
}

export async function hasSetting(key: SettingKey) {
  const [row] = await db.select({ v: settings.value }).from(settings).where(eq(settings.key, key));
  return !!row?.v;
}
