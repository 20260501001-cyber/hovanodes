import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";

process.env.SETTINGS_ENCRYPTION_KEY = randomBytes(32).toString("base64");

describe("ayar şifreleme", () => {
  it("şifreler ve geri çözer, her seferinde farklı çıktı üretir", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const a = encrypt("ptla_gizli");
    const b = encrypt("ptla_gizli");
    expect(a).not.toBe(b);
    expect(decrypt(a)).toBe("ptla_gizli");
  });
  it("değiştirilmiş veriyi reddeder", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const [iv, tag] = encrypt("x").split(".");
    expect(() => decrypt([iv, tag, Buffer.from("y").toString("base64")].join("."))).toThrow();
  });
});
