import { describe, expect, it } from "vitest";
import { billingAction, sleepAction, trialAllowed } from "@/lib/rules";
import { splitCommission } from "@/lib/wallet";
import { validSubdomain } from "@/lib/cloudflare";

const now = new Date("2026-12-08T12:00:00Z");
const min = (m: number) => new Date(now.getTime() - m * 60_000);

describe("otomatik uyku", () => {
  it("oyuncu varsa görüldü işaretler", () => {
    expect(sleepAction({ running: true, players: 2, lastPlayerSeenAt: null, startedAt: min(100) }, now, 15)).toBe("seen");
  });
  it("süre dolunca uyutur, dolmadan dokunmaz", () => {
    expect(sleepAction({ running: true, players: 0, lastPlayerSeenAt: min(20), startedAt: min(100) }, now, 15)).toBe("sleep");
    expect(sleepAction({ running: true, players: 0, lastPlayerSeenAt: min(5), startedAt: min(100) }, now, 15)).toBeNull();
  });
  it("kapalı sunucuya bir şey yapmaz", () => {
    expect(sleepAction({ running: false, players: 0, lastPlayerSeenAt: null, startedAt: min(100) }, now, 15)).toBeNull();
  });
});

describe("premium deneme", () => {
  it("bekleme süresi dolmadan tekrar verilmez", () => {
    expect(trialAllowed(null, now, 30)).toBe(true);
    expect(trialAllowed(min(60 * 24 * 10), now, 30)).toBe(false);
    expect(trialAllowed(min(60 * 24 * 31), now, 30)).toBe(true);
  });
  it("deneme süresi bitince silinir", () => {
    const cfg = { reminderDays: 3, suspendAfterDays: 1, terminateAfterDays: 7 };
    const s = { reminderSentAt: null as Date | null, billingCycle: "trial", nextDueAt: min(1), status: "active" };
    expect(billingAction(s, now, cfg)).toBe("terminate");
    expect(billingAction({ ...s, nextDueAt: min(-60) }, now, cfg)).toBeNull();
  });
});

describe("pazar komisyonu", () => {
  it("kuruş hassasiyetinde böler", () => {
    expect(splitCommission(10, 15)).toEqual({ commission: 1.5, seller: 8.5 });
    expect(splitCommission(4.99, 10)).toEqual({ commission: 0.5, seller: 4.49 });
    expect(splitCommission(0, 15)).toEqual({ commission: 0, seller: 0 });
  });
});

describe("subdomain", () => {
  it("geçerli adları kabul eder", () => {
    expect(validSubdomain("survival-tr")).toBeNull();
    expect(validSubdomain("-kotu")).not.toBeNull();
    expect(validSubdomain("www")).not.toBeNull();
    expect(validSubdomain("a")).not.toBeNull();
  });
});
