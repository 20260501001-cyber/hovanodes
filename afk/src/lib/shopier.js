'use strict';
/**
 * Shopier REST API (Personal Access Token) istemcisi.
 * Akış: her ödeme için gizli (customListing) tek stoklu bir dijital ürün oluşturulur,
 * kullanıcı o ürünün ödeme sayfasına gönderilir, "order.created" webhook'u gelince
 * ürün id'si ile sipariş eşleştirilir ve ürün silinir.
 */
const crypto = require('crypto');
const config = require('../config');
const plans = require('../plans');

const API = 'https://api.shopier.com/v1';
const WEBHOOK_PATH = '/billing/shopier/webhook';

async function api(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${config.shopier.pat}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!r.ok) {
    const detail = typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data || {}).slice(0, 400);
    throw Object.assign(new Error(`Shopier API ${method} ${path} → ${r.status}: ${detail}`), { status: r.status });
  }
  return data && typeof data === 'object' && !Array.isArray(data) && data.data !== undefined && !data.id ? data.data : data;
}

async function createProduct({ title, description, priceTRY }) {
  const product = await api('POST', '/products', {
    title,
    description: description || title,
    type: 'digital',
    shippingPayer: 'sellerPays',
    priceData: { currency: 'TRY', price: Number(priceTRY).toFixed(2) },
    media: [{ type: 'image', url: config.shopier.image, placement: 1 }],
    stockQuantity: 1,
    customListing: true,
  });
  if (!product || !product.id) throw new Error('Shopier ürün yanıtında id yok: ' + JSON.stringify(product).slice(0, 300));
  return product;
}

function deleteProduct(id) {
  return api('DELETE', `/products/${encodeURIComponent(id)}`).catch((e) => console.warn('[shopier] ürün silinemedi', id, e.message));
}

function webhookToken() {
  return config.shopier.webhookToken || plans.setting('shopier_webhook_token', '');
}

/** order.created webhook'unu Shopier'e kaydeder (bir kere), token'ı saklar. */
async function ensureWebhook() {
  if (config.shopier.mode !== 'pat') return null;
  if (config.shopier.webhookToken) return 'env';
  const url = config.BASE_URL + WEBHOOK_PATH;
  let list = await api('GET', '/webhooks');
  if (!Array.isArray(list)) list = (list && (list.items || list.webhooks)) || [];
  const mine = list.filter((w) => w.url === url && w.event === 'order.created');
  const storedId = plans.setting('shopier_webhook_id', '');
  if (mine.length === 1 && mine[0].id === storedId && plans.setting('shopier_webhook_token', '')) return 'ok';
  for (const w of mine) await api('DELETE', `/webhooks/${encodeURIComponent(w.id)}`).catch(() => {});
  const created = await api('POST', '/webhooks', { event: 'order.created', url });
  if (!created || !created.token) throw new Error('Webhook oluşturuldu ama token dönmedi: ' + JSON.stringify(created).slice(0, 300));
  plans.setSetting('shopier_webhook_id', created.id);
  plans.setSetting('shopier_webhook_token', created.token);
  return 'created';
}

function verifyWebhook(raw, signature) {
  const token = webhookToken();
  if (!token || !signature) return false;
  const mac = crypto.createHmac('sha256', token).update(raw).digest();
  const sig = String(signature).trim();
  const candidates = [Buffer.from(mac.toString('hex')), Buffer.from(mac.toString('base64'))];
  const got = Buffer.from(/^[0-9a-f]+$/i.test(sig) ? sig.toLowerCase() : sig);
  return candidates.some((c) => c.length === got.length && crypto.timingSafeEqual(c, got));
}

function status() {
  if (config.shopier.mode === 'legacy') return 'legacy';
  if (config.shopier.mode !== 'pat') return 'off';
  return webhookToken() ? 'ready' : 'no_webhook';
}

module.exports = { api, createProduct, deleteProduct, ensureWebhook, verifyWebhook, webhookToken, status, WEBHOOK_PATH };
