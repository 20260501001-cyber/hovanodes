import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/polar";

const sign = (key: Buffer, id: string, ts: number, body: string) =>
  "v1," + createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");

describe("Polar webhook imzası", () => {
  const body = JSON.stringify({ type: "order.paid", data: { id: "o1" } });
  const ts = 1_800_000_000;
  it("ham secret ile imzalanmış isteği kabul eder", () => {
    const secret = "polar_whs_abc123";
    const sig = sign(Buffer.from(secret), "msg_1", ts, body);
    expect(verifyWebhookSignature(body, { id: "msg_1", timestamp: String(ts), signature: sig }, secret, ts)).toBe(true);
  });
  it("whsec_ base64 secret ile imzalanmış isteği kabul eder", () => {
    const raw = Buffer.from("cok-gizli-anahtar");
    const secret = "whsec_" + raw.toString("base64");
    const sig = sign(raw, "msg_2", ts, body);
    expect(verifyWebhookSignature(body, { id: "msg_2", timestamp: String(ts), signature: `v1,yanlis ${sig}` }, secret, ts)).toBe(true);
  });
  it("değiştirilmiş gövdeyi, eski zamanı ve eksik başlığı reddeder", () => {
    const secret = "s3cret";
    const sig = sign(Buffer.from(secret), "m", ts, body);
    expect(verifyWebhookSignature(body + " ", { id: "m", timestamp: String(ts), signature: sig }, secret, ts)).toBe(false);
    expect(verifyWebhookSignature(body, { id: "m", timestamp: String(ts), signature: sig }, secret, ts + 3600)).toBe(false);
    expect(verifyWebhookSignature(body, { id: null, timestamp: String(ts), signature: sig }, secret, ts)).toBe(false);
  });
});
