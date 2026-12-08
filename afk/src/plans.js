'use strict';
/**
 * Planlar veritabanında tutulur ve admin panelinden (/admin/plans) yönetilir.
 * İlk çalıştırmada aşağıdaki varsayılanlar eklenir.
 */
const config = require('./config');
const db = require('./db');

const PERIOD_DAYS = { monthly: 30, yearly: 365 };
const ID_RE = /^[a-z0-9_-]{2,20}$/;

db.db.exec(`
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name_tr TEXT NOT NULL,
  name_en TEXT NOT NULL,
  rank INTEGER NOT NULL DEFAULT 0,
  bots INTEGER NOT NULL DEFAULT 1,
  servers INTEGER NOT NULL DEFAULT 1,
  macros INTEGER NOT NULL DEFAULT 1,
  movement INTEGER NOT NULL DEFAULT 0,
  inventory INTEGER NOT NULL DEFAULT 0,
  hold INTEGER NOT NULL DEFAULT 0,
  webhook INTEGER NOT NULL DEFAULT 0,
  proxy INTEGER NOT NULL DEFAULT 0,
  viewer INTEGER NOT NULL DEFAULT 1,
  session_hours INTEGER NOT NULL DEFAULT 0,
  min_macro_interval INTEGER NOT NULL DEFAULT 10,
  price_try REAL NOT NULL DEFAULT 0,
  price_usd REAL NOT NULL DEFAULT 0,
  yearly_months REAL NOT NULL DEFAULT 10,
  paddle_monthly TEXT,
  paddle_yearly TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`);

const DEFAULTS = [
  { id: 'free', name_tr: 'Ücretsiz', name_en: 'Free', rank: 0, bots: 1, servers: 1, macros: 1, movement: 0, inventory: 0, hold: 0, webhook: 0, proxy: 0, session_hours: config.FREE_SESSION_HOURS, min_macro_interval: 60, price_try: 0, price_usd: 0, featured: 0 },
  { id: 'starter', name_tr: 'Starter', name_en: 'Starter', rank: 1, bots: 1, servers: 1, macros: 3, movement: 0, inventory: 1, hold: 0, webhook: 1, proxy: 0, session_hours: 0, min_macro_interval: 15, price_try: 149, price_usd: 4.99, featured: 0 },
  { id: 'plus', name_tr: 'Plus', name_en: 'Plus', rank: 2, bots: 5, servers: 3, macros: 10, movement: 1, inventory: 1, hold: 0, webhook: 1, proxy: 1, session_hours: 0, min_macro_interval: 10, price_try: 299, price_usd: 9.99, featured: 0 },
  { id: 'pro', name_tr: 'Pro', name_en: 'Pro', rank: 3, bots: 15, servers: 999, macros: 999, movement: 1, inventory: 1, hold: 1, webhook: 1, proxy: 1, session_hours: 0, min_macro_interval: 5, price_try: 399, price_usd: 12.99, featured: 1 },
];

// Sonradan eklenen kolonlar
try {
  db.db.exec('ALTER TABLE plans ADD COLUMN viewer INTEGER NOT NULL DEFAULT 1');
  db.run("UPDATE plans SET viewer = 0 WHERE id = 'free'");
} catch { /* zaten var */ }
try {
  db.db.exec('ALTER TABLE plans ADD COLUMN scheduler INTEGER NOT NULL DEFAULT 1');
  db.run("UPDATE plans SET scheduler = 0 WHERE id = 'free'");
} catch { /* zaten var */ }

if (!db.get('SELECT id FROM plans LIMIT 1')) {
  for (const d of DEFAULTS) {
    const pp = config.paddle.prices[d.id] || {};
    db.run(`INSERT INTO plans(id, name_tr, name_en, rank, bots, servers, macros, movement, inventory, hold, webhook, proxy,
      session_hours, min_macro_interval, price_try, price_usd, yearly_months, paddle_monthly, paddle_yearly, featured, visible, created)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      d.id, d.name_tr, d.name_en, d.rank, d.bots, d.servers, d.macros, d.movement, d.inventory, d.hold, d.webhook, d.proxy,
      d.session_hours, d.min_macro_interval, d.price_try, d.price_usd, 10, pp.monthly || null, pp.yearly || null, d.featured, 1, Date.now());
  }
  db.run("UPDATE plans SET viewer = CASE WHEN id = 'free' THEN 0 ELSE 1 END, scheduler = CASE WHEN id = 'free' THEN 0 ELSE 1 END");
}

function toPlan(r) {
  return {
    id: r.id, nameTr: r.name_tr, nameEn: r.name_en, rank: r.rank,
    bots: r.bots, servers: r.servers, macros: r.macros,
    movement: Boolean(r.movement), inventory: Boolean(r.inventory), hold: Boolean(r.hold),
    webhook: Boolean(r.webhook), proxy: Boolean(r.proxy), viewer: Boolean(r.viewer), scheduler: Boolean(r.scheduler),
    sessionHours: r.session_hours, minMacroInterval: r.min_macro_interval,
    priceTRY: r.price_try, priceUSD: r.price_usd, yearlyMonths: r.yearly_months,
    paddle: { monthly: r.paddle_monthly || '', yearly: r.paddle_yearly || '' },
    featured: Boolean(r.featured), visible: Boolean(r.visible), free: r.id === 'free',
  };
}

let cache = null;
function load() {
  const list = db.all('SELECT * FROM plans ORDER BY rank, id').map(toPlan);
  cache = { list, map: new Map(list.map((p) => [p.id, p])) };
  return cache;
}
function invalidate() { cache = null; }

const all = () => (cache || load()).list;
const get = (id) => (cache || load()).map.get(id) || null;
const free = () => get('free') || toPlan({ ...DEFAULTS[0], yearly_months: 10, visible: 1 });
/** Fiyat sayfasında gösterilen ücretli planlar */
const paid = () => all().filter((p) => !p.free && p.visible);

function planName(p, lang) {
  if (!p) return '—';
  return (lang === 'en' ? p.nameEn : p.nameTr) || p.nameTr || p.id;
}

function price(planOrId, period, cur) {
  const p = typeof planOrId === 'string' ? get(planOrId) : planOrId;
  if (!p) return null;
  const monthly = cur === 'TRY' ? p.priceTRY : p.priceUSD;
  return period === 'yearly' ? Math.round(monthly * (p.yearlyMonths || 12) * 100) / 100 : monthly;
}

/** Kullanıcının şu anda geçerli olan planı (süresi dolduysa ya da plan silindiyse free). */
function planOf(user) {
  if (!user) return free();
  const p = get(user.plan);
  if (!p) return free();
  if (!p.free && user.plan_expires && user.plan_expires < Date.now()) return free();
  return p;
}

function planByPaddlePrice(priceId) {
  if (!priceId) return null;
  for (const p of all()) {
    if (p.paddle.monthly === priceId) return { plan: p.id, period: 'monthly' };
    if (p.paddle.yearly === priceId) return { plan: p.id, period: 'yearly' };
  }
  return null;
}

// ---------- Site ayarları (admin panelinden) ----------
const settingsCache = new Map();
function setting(key, fallback) {
  if (!settingsCache.has(key)) {
    const r = db.get('SELECT value FROM settings WHERE key = ?', key);
    settingsCache.set(key, r ? r.value : null);
  }
  const v = settingsCache.get(key);
  return v === null || v === undefined || v === '' ? fallback : v;
}
function setSetting(key, value) {
  db.run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value == null ? null : String(value));
  settingsCache.delete(key);
}
const maxBots = () => Number(setting('max_bots_global', config.MAX_BOTS_GLOBAL)) || config.MAX_BOTS_GLOBAL;
const registerOpen = () => setting('register_open', '1') !== '0';
const announcement = (lang) => setting(lang === 'en' ? 'announce_en' : 'announce_tr', '') || setting('announce_tr', '');

module.exports = {
  PERIOD_DAYS, ID_RE, all, get, paid, free, planName, price, planOf, planByPaddlePrice, invalidate,
  setting, setSetting, maxBots, registerOpen, announcement,
};
