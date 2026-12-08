import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Admin panelinden girilen API anahtarlarını AES-256-GCM ile şifreler.
function key() {
  const k = Buffer.from(process.env.SETTINGS_ENCRYPTION_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("SETTINGS_ENCRYPTION_KEY 32 bayt (base64) olmalı");
  return k;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decrypt(payload: string): string {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}
