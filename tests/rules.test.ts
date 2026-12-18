import { describe, expect, it } from "vitest";
import { addMonths } from "@/lib/currency";
import { billingAction, freeClaimDecision, freeServerAction, sleepAction } from "@/lib/rules";

const DAY = 86400_000;
const cfg = { reminderDays: 3, suspendAfterDays: 1, terminateAfterDays: 7 };
const due = new Date("2027-01-10T00:00:00Z");
const at = (days: number) => new Date(due.getTime() + days * DAY);
const svc = (o: Partial<Parameters<typeof billingAction>[0]> = {}) => ({
  status: "active",
  billingCycle: "monthly",
  nextDueAt: due,
  reminderSentAt: null,
  ...o,
});

describe("faturalama kuralları", () => {
  it("ücretsiz hizmete dokunmaz", () => {
    expect(billingAction(svc({ billingCycle: null }), at(30), cfg)).toBeNull();
  });
  it("vadeden 3 gün önce hatırlatır, bir kez", () => {
    expect(billingAction(svc(), at(-5), cfg)).toBeNull();
    expect(billingAction(svc(), at(-2), cfg)).toBe("remind");
    expect(billingAction(svc({ reminderSentAt: at(-2) }), at(-1), cfg)).toBeNull();
  });
  it("vade + 1 günde askıya alır, vade + 7 günde siler", () => {
    expect(billingAction(svc({ reminderSentAt: at(-2) }), at(0.5), cfg)).toBeNull();
    expect(billingAction(svc(), at(1), cfg)).toBe("suspend");
    expect(billingAction(svc({ status: "suspended" }), at(3), cfg)).toBeNull();
    expect(billingAction(svc({ status: "suspended" }), at(7), cfg)).toBe("terminate");
  });
});

describe("ücretsiz sunucu hareketsizlik", () => {
  const fc = { autoStopHours: 24, deleteDays: 10 };
  const created = new Date("2027-01-01T00:00:00Z");
  const base = { status: "active", lastActivityAt: created, createdAt: created, reminderSentAt: null };
  const after = (d: number) => new Date(created.getTime() + d * DAY);
  it("24 saat sonra kapatır, 8. gün uyarır, 10. gün siler", () => {
    expect(freeServerAction(base, after(0.5), fc)).toBeNull();
    expect(freeServerAction(base, after(2), fc)).toBe("stop");
    expect(freeServerAction(base, after(8), fc)).toBe("warn");
    expect(freeServerAction({ ...base, reminderSentAt: after(8) }, after(9), fc)).toBe("stop");
    expect(freeServerAction(base, after(10), fc)).toBe("terminate");
  });
  it("silinmiş sunucuya dokunmaz", () => {
    expect(freeServerAction({ ...base, status: "terminated" }, after(30), fc)).toBeNull();
  });
});

describe("ücretsiz sunucu uyku modu", () => {
  const t0 = new Date("2027-01-01T12:00:00Z");
  const min = (m: number) => new Date(t0.getTime() + m * 60_000);
  it("oyuncu yokken 15 dk sonra uyutur", () => {
    const i = { running: true, players: 0, lastPlayerSeenAt: t0, startedAt: t0 };
    expect(sleepAction(i, min(10), 15)).toBeNull();
    expect(sleepAction(i, min(16), 15)).toBe("sleep");
  });
  it("oyuncu varken uyutmaz", () => {
    expect(sleepAction({ running: true, players: 2, lastPlayerSeenAt: t0, startedAt: t0 }, min(60), 15)).toBe("seen");
  });
  it("kapalı sunucuya dokunmaz", () => {
    expect(sleepAction({ running: false, players: 0, lastPlayerSeenAt: t0, startedAt: t0 }, min(60), 15)).toBeNull();
  });
  it("yeniden açılan sunucuyu eski oyuncu zamanı yüzünden hemen kapatmaz", () => {
    const i = { running: true, players: 0, lastPlayerSeenAt: min(-600), startedAt: min(0) };
    expect(sleepAction(i, min(5), 15)).toBeNull();
    expect(sleepAction(i, min(20), 15)).toBe("sleep");
  });
});

describe("ücretsiz sunucu talebi", () => {
  const ok = { enabled: true, emailVerified: true, disposable: false, alreadyClaimed: false, sameIpClaims: 0, maxPerIp: 1, sameDeviceClaims: 0 };
  it("temiz hesaba verir", () => expect(freeClaimDecision(ok)).toEqual({ ok: true, review: false }));
  it("onaysız e-postayı reddeder", () => expect(freeClaimDecision({ ...ok, emailVerified: false }).ok).toBe(false));
  it("ikinci talebi reddeder", () => expect(freeClaimDecision({ ...ok, alreadyClaimed: true }).ok).toBe(false));
  it("aynı IP limitini uygular", () => expect(freeClaimDecision({ ...ok, sameIpClaims: 1 }).ok).toBe(false));
  it("aynı cihazı admin onayına düşürür", () => expect(freeClaimDecision({ ...ok, sameDeviceClaims: 1 })).toEqual({ ok: true, review: true }));
});

describe("tarih", () => {
  it("ay sonunu doğru taşır", () => {
    expect(addMonths(new Date("2027-01-31T10:00:00Z"), 1).toISOString()).toBe("2027-02-28T10:00:00.000Z");
    expect(addMonths(new Date("2027-01-15T00:00:00Z"), 12).toISOString()).toBe("2028-01-15T00:00:00.000Z");
  });
});

import { shouldProvisionPending } from "@/lib/rules";

describe("bekleyen kurulumlar", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  const base = { status: "pending", createdAt: ago(30), billingCycle: null, isFree: true, userFlagged: false, hasPaidInvoice: false };
  const opts = { minAgeMs: 5 * 60_000 };
  it("ücretsiz hizmeti kurar, onay bekleyeni kurmaz", () => {
    expect(shouldProvisionPending(base, now, opts)).toBe(true);
    expect(shouldProvisionPending({ ...base, userFlagged: true }, now, opts)).toBe(false);
  });
  it("ücretli hizmeti sadece ödenmişse kurar", () => {
    const paid = { ...base, isFree: false, billingCycle: "monthly" };
    expect(shouldProvisionPending(paid, now, opts)).toBe(false);
    expect(shouldProvisionPending({ ...paid, hasPaidInvoice: true }, now, opts)).toBe(true);
  });
  it("deneme sunucusunu kurar", () => {
    expect(shouldProvisionPending({ ...base, isFree: false, billingCycle: "trial" }, now, opts)).toBe(true);
  });
  it("çok yeni ya da sınırdan eski olanlara ve başka durumlara dokunmaz", () => {
    expect(shouldProvisionPending({ ...base, createdAt: ago(1) }, now, opts)).toBe(false);
    expect(shouldProvisionPending({ ...base, createdAt: ago(600) }, now, { ...opts, maxAgeMs: 120 * 60_000 })).toBe(false);
    expect(shouldProvisionPending({ ...base, status: "failed" }, now, opts)).toBe(false);
  });
});
