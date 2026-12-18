// Saf karar fonksiyonları: test edilebilir, veritabanına dokunmaz.

const DAY = 86400_000;
const HOUR = 3600_000;

export type BillingInput = {
  status: string;
  billingCycle: string | null;
  nextDueAt: Date | null;
  reminderSentAt: Date | null;
};
export type BillingCfg = { reminderDays: number; suspendAfterDays: number; terminateAfterDays: number };

export function billingAction(s: BillingInput, now: Date, cfg: BillingCfg): "remind" | "suspend" | "terminate" | null {
  if (!s.billingCycle || !s.nextDueAt) return null; // ücretsiz hizmet
  const due = s.nextDueAt.getTime();
  const t = now.getTime();
  if (s.billingCycle === "trial") return t >= due && s.status !== "terminated" ? "terminate" : null;
  if (s.status === "suspended" && t >= due + cfg.terminateAfterDays * DAY) return "terminate";
  if (s.status !== "active") return null;
  if (t >= due + cfg.suspendAfterDays * DAY) return "suspend";
  const remindFrom = due - cfg.reminderDays * DAY;
  if (t >= remindFrom && (!s.reminderSentAt || s.reminderSentAt.getTime() < remindFrom)) return "remind";
  return null;
}

export type FreeInput = { status: string; lastActivityAt: Date | null; createdAt: Date; reminderSentAt: Date | null };
export type FreeCfg = { autoStopHours: number; deleteDays: number };

/** Ücretsiz sunucu: panel aktivitesi yoksa kapat, uyar, sonra sil. */
export function freeServerAction(s: FreeInput, now: Date, cfg: FreeCfg): "stop" | "warn" | "terminate" | null {
  if (s.status !== "active" && s.status !== "suspended") return null;
  const last = (s.lastActivityAt ?? s.createdAt).getTime();
  const idle = now.getTime() - last;
  if (idle >= cfg.deleteDays * DAY) return "terminate";
  const warnAt = last + Math.max(cfg.deleteDays - 2, 0) * DAY;
  if (now.getTime() >= warnAt && (!s.reminderSentAt || s.reminderSentAt.getTime() < last)) return "warn";
  if (idle >= cfg.autoStopHours * HOUR) return "stop";
  return null;
}

export type FreeClaimInput = {
  enabled: boolean;
  emailVerified: boolean;
  disposable: boolean;
  alreadyClaimed: boolean; // bu hesap veya aynı kanonik e-posta daha önce aldı
  sameIpClaims: number; // aynı IP'den alınmış ücretsiz sunucu sayısı
  maxPerIp: number;
  sameDeviceClaims: number;
};

export function freeClaimDecision(i: FreeClaimInput): { ok: true; review: boolean } | { ok: false; error: string } {
  if (!i.enabled) return { ok: false, error: "Ücretsiz sunucu şu an verilmiyor." };
  if (!i.emailVerified) return { ok: false, error: "Önce e-posta adresinizi onaylayın." };
  if (i.disposable) return { ok: false, error: "Geçici e-posta adresleriyle ücretsiz sunucu alınamaz." };
  if (i.alreadyClaimed) return { ok: false, error: "Bu hesap ücretsiz sunucu hakkını kullandı." };
  if (i.sameIpClaims >= i.maxPerIp) return { ok: false, error: "Bu ağdan zaten ücretsiz sunucu alınmış." };
  // Aynı cihazdan başka hesapla alınmışsa otomatik reddetmek yerine admin onayına düşer
  return { ok: true, review: i.sameDeviceClaims > 0 };
}

export type SleepInput = { running: boolean; players: number; lastPlayerSeenAt: Date | null; startedAt: Date };

/**
 * Ücretsiz sunucu otomatik uyku: oyuncu yokken belirli süre sonra kapat.
 * Süre, son görülen oyuncudan ya da sunucunun açıldığı andan (hangisi daha yeniyse) sayılır;
 * böylece yeniden başlatılan sunucu eski bir "son oyuncu" zamanı yüzünden hemen kapanmaz.
 */
export function sleepAction(i: SleepInput, now: Date, idleMinutes: number): "sleep" | "seen" | null {
  if (i.players > 0) return "seen";
  if (!i.running) return null;
  const last = Math.max(i.lastPlayerSeenAt?.getTime() ?? 0, i.startedAt.getTime());
  return now.getTime() - last >= idleMinutes * 60_000 ? "sleep" : null;
}

export function trialAllowed(lastTrialAt: Date | null, now: Date, cooldownDays: number): boolean {
  return !lastTrialAt || now.getTime() - lastTrialAt.getTime() >= cooldownDays * 86400_000;
}

/* ---------- Kötüye kullanım ---------- */

export type AbuseCfg = { cpuPercent: number; cpuMinutes: number; diskLimitGb: number };

/** CPU: sınırın %X'ini aşan kullanım belirli süre sürerse ihlal. Disk: GB sınırı aşılırsa ihlal. */
export function abuseCheck(
  i: { cpuAbsolute: number; cpuLimit: number; diskBytes: number; cpuHighSince: Date | null },
  now: Date,
  cfg: AbuseCfg,
): { cpuHighSince: Date | null; cpu: string | null; disk: string | null } {
  const ratio = i.cpuLimit > 0 ? (i.cpuAbsolute / i.cpuLimit) * 100 : i.cpuAbsolute;
  const high = cfg.cpuPercent > 0 && ratio >= cfg.cpuPercent;
  const since = high ? (i.cpuHighSince ?? now) : null;
  const mins = since ? (now.getTime() - since.getTime()) / 60_000 : 0;
  const cpu = high && mins >= cfg.cpuMinutes ? `CPU %${Math.round(ratio)} seviyesinde ${Math.round(mins)} dakikadır` : null;
  const gb = i.diskBytes / 1024 ** 3;
  const disk = cfg.diskLimitGb > 0 && gb > cfg.diskLimitGb ? `Disk ${gb.toFixed(1)} GB (sınır ${cfg.diskLimitGb} GB)` : null;
  return { cpuHighSince: since, cpu, disk };
}

const MINER_NAME = /(xmrig|minerd|cpuminer|nbminer|t-rex|lolminer|phoenixminer|ethminer|cgminer|bfgminer|srbminer|gminer|nanominer|teamredminer|ccminer|kawpow|xmr-stak|cryptonight)/i;
const MINER_TEXT = /(stratum\+(tcp|ssl|tls)|xmrig|nicehash|minexmr|supportxmr|moneroocean|hashvault|unmineable|2miners|nanopool|herominers|"donate-level")/i;

export const minerName = (name: string) => MINER_NAME.test(name);
export const minerText = (text: string) => MINER_TEXT.exec(text)?.[0] ?? null;

/* ---------- Bekleyen kurulumlar ---------- */

export type PendingInput = {
  status: string;
  createdAt: Date;
  billingCycle: string | null;
  isFree: boolean;
  userFlagged: boolean; // ücretsiz sunucu admin onayı bekliyor
  hasPaidInvoice: boolean;
};

/**
 * Bekliyor'da kalmış bir hizmet kuruluma gönderilmeli mi?
 * Ücretsiz/deneme: kullanıcı onay beklemiyorsa. Ücretli: ödenmiş faturası varsa.
 * minAgeMs: yeni siparişin kendi işine fırsat tanır. maxAgeMs: verilirse daha eskilere dokunmaz.
 */
export function shouldProvisionPending(s: PendingInput, now: Date, opts: { minAgeMs: number; maxAgeMs?: number }): boolean {
  if (s.status !== "pending") return false;
  const age = now.getTime() - s.createdAt.getTime();
  if (age < opts.minAgeMs) return false;
  if (opts.maxAgeMs !== undefined && age > opts.maxAgeMs) return false;
  if (s.isFree || s.billingCycle === null || s.billingCycle === "trial") return !s.userFlagged;
  return s.hasPaidInvoice;
}
