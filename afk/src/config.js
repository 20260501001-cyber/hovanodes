'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(m[1] in process.env)) process.env[m[1]] = v;
  }
}
loadEnv(path.join(ROOT, '.env'));

const env = (k, d = '') => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const num = (k, d) => {
  const n = Number(env(k, d));
  return Number.isFinite(n) ? n : d;
};

const BASE_URL = env('BASE_URL', 'http://localhost:3000').replace(/\/+$/, '');

const config = {
  ROOT,
  DATA_DIR: path.resolve(ROOT, env('DATA_DIR', 'data')),
  PORT: num('PORT', 3000),
  HOST: env('HOST', '127.0.0.1'),
  BASE_URL,
  ORIGIN: new URL(BASE_URL).origin,
  SECURE_COOKIES: BASE_URL.startsWith('https://'),
  BRAND: env('BRAND_NAME', 'HovaAFK'),
  ADMIN_EMAILS: env('ADMIN_EMAILS').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),

  MAX_BOTS_GLOBAL: num('MAX_BOTS_GLOBAL', 150),
  BOT_MEMORY_MB: num('BOT_MEMORY_MB', 384),
  MIN_FREE_MEMORY_MB: num('MIN_FREE_MEMORY_MB', 1536),
  FREE_SESSION_HOURS: num('FREE_SESSION_HOURS', 12),
  ALLOW_PRIVATE_HOSTS: env('ALLOW_PRIVATE_HOSTS', '0') === '1',
  REGISTER_PER_IP_PER_DAY: num('REGISTER_PER_IP_PER_DAY', 3),
  VIEWER_PORT_BASE: num('VIEWER_PORT_BASE', 31000),
  VIEWER_DISTANCE: num('VIEWER_DISTANCE', 4),

  TURNSTILE_SITE_KEY: env('TURNSTILE_SITE_KEY'),
  TURNSTILE_SECRET: env('TURNSTILE_SECRET'),

  paddle: {
    env: env('PADDLE_ENV', 'sandbox'),
    clientToken: env('PADDLE_CLIENT_TOKEN'),
    webhookSecret: env('PADDLE_WEBHOOK_SECRET'),
    prices: {
      starter: { monthly: env('PADDLE_PRICE_STARTER_MONTHLY'), yearly: env('PADDLE_PRICE_STARTER_YEARLY') },
      plus: { monthly: env('PADDLE_PRICE_PLUS_MONTHLY'), yearly: env('PADDLE_PRICE_PLUS_YEARLY') },
      pro: { monthly: env('PADDLE_PRICE_PRO_MONTHLY'), yearly: env('PADDLE_PRICE_PRO_YEARLY') },
    },
  },
  shopier: {
    // Yeni Shopier REST API (Personal Access Token)
    pat: env('SHOPIER_PAT'),
    webhookToken: env('SHOPIER_WEBHOOK_TOKEN'),
    shopSlug: env('SHOPIER_SHOP_SLUG'),
    image: env('SHOPIER_PRODUCT_IMAGE', `${BASE_URL}/static/shopier-cover.png`),
    // Eski entegrasyon (api_pay4) — sadece API key/secret verilmiş eski hesaplar için
    apiKey: env('SHOPIER_API_KEY'),
    apiSecret: env('SHOPIER_API_SECRET'),
    websiteIndex: env('SHOPIER_WEBSITE_INDEX', '1'),
  },

  // Hova Nodes entegrasyonu: giriş/ödeme Hova'da, bu servis bot motorunu çalıştırır
  hova: {
    internalUrl: env('HOVA_INTERNAL_URL').replace(/\/+$/, ''),
    publicUrl: env('HOVA_PUBLIC_URL').replace(/\/+$/, ''),
    secret: env('HOVA_SHARED_SECRET'),
    cookie: env('HOVA_COOKIE', 'hova_session'),
  },

  LEGAL_NAME: env('LEGAL_NAME', 'Hova Network'),
  LEGAL_ADDRESS: env('LEGAL_ADDRESS', ''),
  SUPPORT_EMAIL: env('SUPPORT_EMAIL', ''),
  DISCORD_URL: env('DISCORD_URL', ''),
  VERSION: require('../package.json').version,
};

config.hova.enabled = Boolean(config.hova.internalUrl && config.hova.publicUrl && config.hova.secret);
config.paddle.enabled = Boolean(config.paddle.clientToken && config.paddle.webhookSecret);
config.shopier.mode = config.shopier.pat ? 'pat' : config.shopier.apiKey && config.shopier.apiSecret ? 'legacy' : null;
config.shopier.enabled = Boolean(config.shopier.mode);

fs.mkdirSync(config.DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(config.DATA_DIR, 'msa'), { recursive: true });

module.exports = config;
