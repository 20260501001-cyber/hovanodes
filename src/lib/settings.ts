import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { decrypt, encrypt } from "./crypto";

// Admin panelinden düzenlenen tüm ayarlar. secret=true olanlar şifreli saklanır ve formda gösterilmez.
export const SETTING_DEFS = {
  "site.name": { label: "Site adı", default: "Hova Nodes" },
  "site.discordInvite": { label: "Discord davet linki", default: "" },
  "company.legalName": { label: "Şirket unvanı", default: "Hova Network Ltd" },
  "company.jurisdiction": { label: "Kayıt yeri", default: "İngiltere ve Galler" },
  "company.number": { label: "Şirket numarası (Companies House)", default: "" },
  "company.address": { label: "Kayıtlı ofis adresi", default: "" },
  "company.vatNumber": { label: "VAT numarası (varsa)", default: "" },
  "company.icoNumber": { label: "ICO kayıt numarası (veri koruma, varsa)", default: "" },
  "company.email": { label: "Genel iletişim e-postası", default: "" },
  "company.legalEmail": { label: "Hukuki ve veri talepleri e-postası", default: "" },
  "company.phone": { label: "Telefon (isteğe bağlı)", default: "" },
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
  "abuse.enabled": { label: "Kötüye kullanım izleme açık (true/false)", default: "true" },
  "abuse.autoSuspend": { label: "Tespit edilince otomatik askıya al (true/false)", default: "true" },
  "abuse.cpuPercent": { label: "Yüksek CPU eşiği (sunucu limitinin %'si)", default: "95" },
  "abuse.cpuMinutes": { label: "Yüksek CPU bu kadar dakika sürerse (dakika)", default: "30" },
  "abuse.freeCpuMinutes": { label: "Ücretsiz sunucularda yüksek CPU süresi (dakika)", default: "10" },
  "abuse.diskLimitGb": { label: "Tüm sunucular için disk sınırı (GB, 0 = kapalı)", default: "0" },
  "abuse.freeDiskLimitGb": { label: "Ücretsiz sunucular için disk sınırı (GB, 0 = kapalı)", default: "20" },
  "abuse.minerScan": { label: "Saatlik madenci (miner) dosya taraması (true/false)", default: "true" },
  "sleep.enabled": { label: "Ücretsiz sunucularda otomatik uyku (true/false)", default: "true" },
  "sleep.idleMinutes": { label: "Oyuncu yokken uykuya geçme (dakika)", default: "15" },
  "trial.enabled": { label: "Premium deneme açık (true/false)", default: "true" },
  "trial.hours": { label: "Deneme süresi (saat)", default: "3" },
  "trial.cooldownDays": { label: "Aynı kullanıcı tekrar deneme (gün)", default: "3" },
  "market.enabled": { label: "Pazar yeri açık (true/false)", default: "true" },
  "market.commissionPercent": { label: "Pazar yeri komisyonu (%)", default: "15" },
  "market.minWithdrawUsd": { label: "En az para çekme (USD)", default: "10" },
  "market.maxFileMb": { label: "En büyük dosya (MB)", default: "100" },
  "wallet.topupProducts": {
    label: 'Bakiye yükleme Polar ürünleri (JSON, örn. {"5":"prod_id","10":"prod_id"})',
    default: "{}",
  },
  "ptero.softwareEggs": {
    label: 'Panelden seçilebilen Minecraft yazılımları (JSON, ad: "nestId:eggId", örn. {"Paper":"1:3","Fabric":"1:16"})',
    default: "{}",
  },
  "cloudflare.apiToken": { label: "Cloudflare API token (DNS düzenleme yetkili)", default: "", secret: true },
  "cloudflare.zoneId": { label: "Cloudflare Zone ID", default: "" },
  "cloudflare.domain": { label: "Subdomain alan adı (örn. hovanodes.net)", default: "" },
  "afk.internalUrl": { label: "AFK servisi iç adresi", default: "http://127.0.0.1:3200" },
  "afk.publicUrl": { label: "AFK paneli adresi", default: "https://afk.hovanodes.com" },
  "afk.sharedSecret": { label: "AFK servisi ortak gizli anahtar", default: "", secret: true },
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
