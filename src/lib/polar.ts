import { createHmac, timingSafeEqual } from "node:crypto";
import { getSettings } from "./settings";

const API_VERSION = "2026-10";

async function cfg() {
  const s = await getSettings(["polar.accessToken", "polar.sandbox"]);
  if (!s["polar.accessToken"]) throw new Error("Polar erişim anahtarı admin panelinden girilmemiş");
  return {
    token: s["polar.accessToken"],
    base: s["polar.sandbox"] === "true" ? "https://sandbox-api.polar.sh" : "https://api.polar.sh",
  };
}

export async function createCheckout(p: {
  productId: string;
  email: string;
  externalCustomerId: string;
  metadata: Record<string, string>;
  successUrl: string;
  returnUrl: string;
  discountId?: string | null;
}): Promise<{ id: string; url: string }> {
  const c = await cfg();
  const res = await fetch(`${c.base}/v1/checkouts/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.token}`,
      "Content-Type": "application/json",
      "Polar-Version": API_VERSION,
    },
    body: JSON.stringify({
      products: [p.productId],
      customer_email: p.email,
      external_customer_id: p.externalCustomerId,
      metadata: p.metadata,
      success_url: p.successUrl,
      return_url: p.returnUrl,
      ...(p.discountId ? { discount_id: p.discountId } : {}),
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Polar checkout hatası ${res.status}: ${text.slice(0, 300)}`);
  const data = JSON.parse(text) as { id: string; url: string };
  return { id: data.id, url: data.url };
}

/** Aboneliği dönem sonunda iptal eder (cancel=true) ya da iptali geri alır (cancel=false). */
export async function setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean) {
  const c = await cfg();
  const res = await fetch(`${c.base}/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", "Polar-Version": API_VERSION },
    body: JSON.stringify({ cancel_at_period_end: cancel }),
  });
  if (!res.ok) throw new Error(`Polar abonelik hatası ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/**
 * Standard Webhooks imza doğrulaması (Polar SDK ile aynı mantık):
 * imzalanan içerik = `${webhook-id}.${webhook-timestamp}.${body}`, HMAC-SHA256.
 * Anahtar olarak secret'ın kendisi ve (base64 ise) çözülmüş hali denenir.
 */
export function verifyWebhookSignature(
  body: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSec = Date.now() / 1000,
): boolean {
  if (!secret || !headers.id || !headers.timestamp || !headers.signature) return false;
  const ts = Number(headers.timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300) return false;
  const signed = `${headers.id}.${Math.floor(ts)}.${body}`;

  const keys: Buffer[] = [Buffer.from(secret, "utf8")];
  const rest = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(rest)) {
    const decoded = Buffer.from(rest, "base64");
    if (decoded.length && !decoded.equals(keys[0])) keys.push(decoded);
  }

  for (const part of headers.signature.split(" ")) {
    const [version, sig] = part.split(",", 2);
    if (version !== "v1" || !sig) continue;
    const given = Buffer.from(sig, "base64");
    for (const key of keys) {
      const expected = createHmac("sha256", key).update(signed).digest();
      if (expected.length === given.length && timingSafeEqual(expected, given)) return true;
    }
  }
  return false;
}

export async function getWebhookSecret() {
  return (await getSettings(["polar.webhookSecret"]))["polar.webhookSecret"];
}

export type PolarOrder = {
  id: string;
  subscription_id: string | null;
  product_id?: string | null;
  metadata?: Record<string, string | number | boolean>;
  total_amount?: number;
  customer?: { email?: string; external_id?: string | null };
};

export type PolarSubscription = {
  id: string;
  status: string;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  metadata?: Record<string, string | number | boolean>;
};
