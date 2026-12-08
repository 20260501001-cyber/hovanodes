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

async function polarFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const c = await cfg();
  const res = await fetch(`${c.base}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", "Polar-Version": API_VERSION, ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Polar ${init.method ?? "GET"} ${path} hatası ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

export type PolarProduct = {
  id: string;
  name: string;
  is_archived: boolean;
  prices: { id: string; amount_type: string; price_amount?: number; is_archived?: boolean }[];
};

/** Polar'da ürün oluşturur. interval verilirse abonelik, verilmezse tek seferlik ürün olur. Fiyat sent cinsindendir. */
export function createProduct(p: {
  name: string;
  description?: string | null;
  priceCents: number;
  interval?: { unit: "month" | "year"; count: number };
  metadata?: Record<string, string>;
}) {
  return polarFetch<PolarProduct>("/v1/products/", {
    method: "POST",
    body: JSON.stringify({
      name: p.name.slice(0, 64),
      description: p.description || null,
      visibility: "public",
      ...(p.interval ? { recurring_interval: p.interval.unit, recurring_interval_count: p.interval.count } : {}),
      prices: [{ amount_type: "fixed", price_currency: "usd", price_amount: p.priceCents }],
      metadata: p.metadata ?? {},
    }),
  });
}

export const getProduct = (id: string) => polarFetch<PolarProduct>(`/v1/products/${encodeURIComponent(id)}`);

/** Ürünün adını/açıklamasını günceller. Fiyat değiştiyse yeni fiyat eklenir, eski fiyat arşivlenir (mevcut aboneler eski fiyattan devam eder). */
export async function updateProduct(id: string, p: { name?: string; description?: string | null; priceCents?: number; archived?: boolean }) {
  const body: Record<string, unknown> = {};
  if (p.name) body.name = p.name.slice(0, 64);
  if (p.description !== undefined) body.description = p.description || null;
  if (p.archived !== undefined) body.is_archived = p.archived;
  if (p.priceCents !== undefined) {
    const cur = await getProduct(id);
    const active = cur.prices.find((x) => !x.is_archived && x.amount_type === "fixed");
    if (!active || active.price_amount !== p.priceCents) {
      body.prices = [{ amount_type: "fixed", price_currency: "usd", price_amount: p.priceCents }];
    }
  }
  return polarFetch<PolarProduct>(`/v1/products/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) });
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

/* ---------- Organizasyon: çoklu abonelik ----------
 * Polar varsayılan olarak müşteri başına tek aktif abonelik izin verir ("You already have an active subscription").
 * Her sunucu ayrı abonelik olduğu için Settings > Subscriptions > "Allow multiple subscriptions" açık olmalı.
 */
type SubscriptionSettings = {
  allow_multiple_subscriptions: boolean;
  proration_behavior: string;
  benefit_revocation_grace_period: number;
  prevent_trial_abuse: boolean;
  allow_customer_updates: boolean;
};
type PolarOrg = { id: string; name: string; subscription_settings?: SubscriptionSettings | null };

export async function polarOrganization(): Promise<PolarOrg | null> {
  const r = await polarFetch<{ items: PolarOrg[] }>("/v1/organizations/?limit=1");
  return r.items?.[0] ?? null;
}

/** Çoklu aboneliği API ile açar. Token'da organizations:write izni yoksa hata verir. */
export async function enableMultipleSubscriptions() {
  const org = await polarOrganization();
  if (!org) throw new Error("Polar organizasyonu bulunamadı");
  const cur = org.subscription_settings;
  const settings: SubscriptionSettings = {
    allow_multiple_subscriptions: true,
    proration_behavior: cur?.proration_behavior ?? "prorate",
    benefit_revocation_grace_period: cur?.benefit_revocation_grace_period ?? 0,
    prevent_trial_abuse: cur?.prevent_trial_abuse ?? false,
    allow_customer_updates: cur?.allow_customer_updates ?? true,
  };
  await polarFetch(`/v1/organizations/${org.id}`, { method: "PATCH", body: JSON.stringify({ subscription_settings: settings }) });
}
