'use strict';
const http = require('http');
const path = require('path');
const config = require('./config');
const db = require('./db');
const { App, serveStatic } = require('./lib/web');
const { token, safeEqual } = require('./lib/security');
const { translator, detectLang, LANGS } = require('./i18n');
const { planOf } = require('./plans');
const { manager } = require('./bots/manager');
const mk = require('./views/marketing');
const hova = require('./hova');

const app = new App();

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.paddle.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.paddle.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https:",
  "connect-src 'self' https://*.paddle.com",
  "frame-src 'self' https://*.paddle.com https://challenges.cloudflare.com",
  "form-action 'self' https://www.shopier.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

const CSRF_EXEMPT = new Set(['/billing/paddle/webhook', '/billing/shopier/callback', '/billing/shopier/webhook']);

// Statik dosyalar
app.use(serveStatic(path.join(config.ROOT, 'public'), '/static/'));

// Hova Nodes tek hesap (SSO)
app.use(hova.ssoMiddleware);

// Güvenlik başlıkları, kullanıcı, dil
app.use((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CSP);
  if (config.SECURE_COOKIES) res.setHeader('Strict-Transport-Security', 'max-age=31536000');

  req.user = null;
  if (req.session.uid) {
    req.user = db.get('SELECT * FROM users WHERE id = ?', req.session.uid) || null;
    if (!req.user || req.user.banned) { req.user = null; req.destroySession(); }
  }

  const lang = detectLang(req, req.user);
  if (req.query.lang && LANGS.includes(req.query.lang)) {
    res.cookie('lang', lang, { maxAge: 365 * 24 * 3600 * 1000 });
    if (req.user && req.user.lang !== lang) db.run('UPDATE users SET lang = ? WHERE id = ?', lang, req.user.id);
  }

  req.ctx = {
    t: translator(lang),
    lang,
    user: req.user,
    plan: planOf(req.user),
    path: req.path,
    query: req.query,
    get csrf() {
      if (!req.session.csrf) req.session.csrf = token(16);
      return req.session.csrf;
    },
  };
});

// Minecraft eşya/blok dokuları (/mc-assets/<sürüm>/...)
app.use(require('./lib/mcAssets').middleware);

// Canlı görüntü proxy'si (/viewer/<botId>/...)
const viewerProxy = require('./lib/viewerProxy');
app.use(viewerProxy.httpMiddleware);

// CSRF + Origin kontrolü
app.use((req, res) => {
  if (req.method === 'GET' || req.method === 'HEAD' || CSRF_EXEMPT.has(req.path) || req.path.startsWith('/internal/')) return;
  const origin = req.headers.origin;
  const tok = req.headers['x-csrf-token'] || req.body._csrf;
  const ok = (!origin || origin === config.ORIGIN) && req.session.csrf && tok && safeEqual(tok, req.session.csrf);
  if (ok) return;
  if (req.path.startsWith('/api/')) return res.json({ error: 'err.csrf', message: req.ctx.t('err.csrf') }, 403);
  res.html(mk.errorPage(req.ctx, 403, req.ctx.t('err.csrf')), 403);
});

hova.routes(app);
require('./routes/pages')(app);
require('./routes/api')(app);
require('./routes/billing')(app);
require('./routes/admin')(app);

app.notFound = (req, res) => {
  if (req.path.startsWith('/api/')) return res.json({ error: 'err.not_found' }, 404);
  res.html(mk.errorPage(req.ctx || fallbackCtx(), 404, (req.ctx || fallbackCtx()).t('err.not_found')), 404);
};
app.onError = (err, req, res) => {
  if (req.path && req.path.startsWith('/api/')) return res.json({ error: 'err.generic' }, 500);
  const ctx = req.ctx || fallbackCtx();
  res.html(mk.errorPage(ctx, 500, ctx.t('err.generic')), 500);
};
function fallbackCtx() {
  return { t: translator('tr'), lang: 'tr', user: null, plan: planOf(null), path: '/', query: {}, csrf: '' };
}

const server = http.createServer((req, res) => app.handle(req, res));
server.on('upgrade', viewerProxy.handleUpgrade);
server.keepAliveTimeout = 65000;
server.headersTimeout = 70000;
server.requestTimeout = 0; // SSE bağlantıları uzun sürer

server.listen(config.PORT, config.HOST, () => {
  console.log(`[${config.BRAND} v${config.VERSION}] http://${config.HOST}:${config.PORT} (${config.BASE_URL})`);
  console.log(`[${config.BRAND}] Paddle: ${config.paddle.enabled ? config.paddle.env : 'kapalı'} · Shopier: ${config.shopier.mode || 'kapalı'}`);
  try { console.log(`[mc-assets] ${require('./lib/mcAssets').describe()}`); } catch (e) { console.error('[mc-assets]', e.message); }
  setTimeout(() => manager.resumeAll().catch((e) => console.error('[manager] resume', e)), 1500);
  if (config.shopier.mode === 'pat') {
    const shopier = require('./lib/shopier');
    const setup = () => shopier.ensureWebhook()
      .then((r) => console.log(`[shopier] PAT modu, webhook: ${r}`))
      .catch((e) => { console.error('[shopier] webhook kurulamadı:', e.message); setTimeout(setup, 10 * 60 * 1000); });
    setup();
  }
});

let closing = false;
async function shutdown(sig) {
  if (closing) return;
  closing = true;
  console.log(`[${config.BRAND}] ${sig} alındı, botlar kapatılıyor…`);
  server.close();
  await manager.shutdown();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
