import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  canonicalEmail,
  hashPassword,
  isDisposableEmail,
  totpAt,
  verifyPassword,
  verifyTotp,
} from "@/lib/security";

describe("şifre", () => {
  it("doğru şifreyi kabul eder, yanlışı reddeder", async () => {
    const h = await hashPassword("gizli-sifre-123");
    expect(await verifyPassword("gizli-sifre-123", h)).toBe(true);
    expect(await verifyPassword("yanlis", h)).toBe(false);
    expect(await verifyPassword("x", "bozuk")).toBe(false);
  });
});

describe("TOTP", () => {
  // RFC 6238 test vektörü (SHA1, secret "12345678901234567890")
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it("RFC 6238 vektörleriyle eşleşir", () => {
    expect(totpAt(secret, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(secret, Math.floor(2000000000 / 30))).toBe("279037");
  });
  it("±30 sn toleransla doğrular", () => {
    const now = 1111111109 * 1000;
    expect(verifyTotp(secret, "081804", now)).toBe(true);
    expect(verifyTotp(secret, "081804", now + 30_000)).toBe(true);
    expect(verifyTotp(secret, "081804", now + 120_000)).toBe(false);
    expect(verifyTotp(secret, "abc", now)).toBe(false);
  });
  it("base32 çift yönlü çalışır", () => {
    const buf = Buffer.from([1, 2, 3, 250, 99]);
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
  });
});

describe("e-posta", () => {
  it("gmail takma adlarını aynı sayar", () => {
    expect(canonicalEmail("A.Li+test@Gmail.com")).toBe("ali@gmail.com");
    expect(canonicalEmail("ali@googlemail.com")).toBe("ali@gmail.com");
    expect(canonicalEmail("a.li+x@outlook.com")).toBe("a.li@outlook.com");
  });
  it("geçici e-postaları yakalar", () => {
    expect(isDisposableEmail("x@mailinator.com")).toBe(true);
    expect(isDisposableEmail("x@ornek.com", ["ornek.com"])).toBe(true);
    expect(isDisposableEmail("x@gmail.com")).toBe(false);
  });
});
