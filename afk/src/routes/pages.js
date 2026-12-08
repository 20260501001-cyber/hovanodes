'use strict';
const db = require('../db');
const config = require('../config');
const { hashPassword, verifyPassword, rateLimiter } = require('../lib/security');
const { manager } = require('../bots/manager');
const mk = require('../views/marketing');
const av = require('../views/app');
const { requireUser } = require('./guards');
const plans = require('../plans');

const loginLimit = rateLimiter({ windowMs: 10 * 60 * 1000, max: 10 });
const registerLimit = rateLimiter({ windowMs: 60 * 60 * 1000, max: 10 });
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

async function verifyTurnstile(token, ip) {
  if (!config.TURNSTILE_SECRET) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    return Boolean(j.success);
  } catch {
    return false;
  }
}

function safeNext(n) {
  return typeof n === 'string' && /^\/[a-z0-9/_-]*$/i.test(n) && !n.startsWith('//') ? n : '/dashboard';
}

module.exports = function pages(app) {
  app.get('/', (req, res) => res.html(mk.landing(req.ctx, { online: manager.onlineCount() })));
  app.get('/pricing', (req, res) => res.html(mk.pricingPage(req.ctx)));
  app.get('/docs', (req, res) => res.html(mk.docsPage(req.ctx)));
  app.get('/terms', (req, res) => res.html(mk.legalPage(req.ctx, 'terms')));
  app.get('/privacy', (req, res) => res.html(mk.legalPage(req.ctx, 'privacy')));
  app.get('/refund', (req, res) => res.html(mk.legalPage(req.ctx, 'refund')));
  app.get('/robots.txt', (req, res) => res.send(200, `User-agent: *\nDisallow: /dashboard\nDisallow: /bots/\nDisallow: /admin\nDisallow: /api/\nSitemap: ${config.BASE_URL}/sitemap.xml\n`, 'text/plain'));
  app.get('/sitemap.xml', (req, res) => {
    const urls = ['/', '/pricing', '/docs', '/terms', '/privacy', '/refund'];
    res.send(200, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${config.BASE_URL}${u}</loc></url>`).join('')}</urlset>`, 'application/xml');
  });
  app.get('/healthz', (req, res) => res.json({ ok: true, running: manager.runningCount() }));

  // ---------- Giriş ----------
  app.get('/login', (req, res) => {
    if (req.user) return res.redirect('/dashboard');
    res.html(av.authPage(req.ctx, 'login'));
  });

  app.post('/login', async (req, res) => {
    const { t } = req.ctx;
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!loginLimit(req.ip) || !loginLimit('e:' + email)) {
      return res.html(av.authPage(req.ctx, 'login', { error: t('err.rate_limited'), email }), 429);
    }
    const u = db.get('SELECT * FROM users WHERE email = ?', email);
    if (!u || !(await verifyPassword(password, u.pass))) {
      return res.html(av.authPage(req.ctx, 'login', { error: t('err.invalid_login'), email }), 401);
    }
    if (u.banned) return res.html(av.authPage(req.ctx, 'login', { error: t('err.banned'), email }), 403);
    db.run('UPDATE users SET last_login = ? WHERE id = ?', Date.now(), u.id);
    req.regenerateSession();
    req.session = { uid: u.id };
    res.redirect(safeNext(req.query.next));
  });

  app.get('/register', (req, res) => {
    if (req.user) return res.redirect('/dashboard');
    res.html(av.authPage(req.ctx, 'register', plans.registerOpen() ? {} : { error: req.ctx.t('err.register_closed') }));
  });

  app.post('/register', async (req, res) => {
    const { t } = req.ctx;
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const fail = (key, status = 400) => res.html(av.authPage(req.ctx, 'register', { error: t(key), email }), status);

    if (!plans.registerOpen() && !config.ADMIN_EMAILS.includes(email)) return fail('err.register_closed', 403);
    if (!registerLimit(req.ip)) return fail('err.rate_limited', 429);
    if (!EMAIL_RE.test(email) || email.length > 120) return fail('err.invalid_email');
    if (password.length < 8 || password.length > 200) return fail('err.weak_password');
    if (password !== String(req.body.password2 || '')) return fail('err.password_mismatch');
    if (!(await verifyTurnstile(req.body['cf-turnstile-response'], req.ip))) return fail('err.captcha');
    if (db.get('SELECT id FROM users WHERE email = ?', email)) return fail('err.email_taken', 409);
    const recent = db.get('SELECT COUNT(*) AS n FROM users WHERE reg_ip = ? AND created > ?', req.ip, Date.now() - 24 * 3600 * 1000).n;
    if (recent >= config.REGISTER_PER_IP_PER_DAY) return fail('err.ip_limit', 429);

    const role = config.ADMIN_EMAILS.includes(email) ? 'admin' : 'user';
    const r = db.run('INSERT INTO users(email, pass, role, lang, reg_ip, created, last_login) VALUES(?,?,?,?,?,?,?)',
      email, await hashPassword(password), role, req.ctx.lang, req.ip, Date.now(), Date.now());
    req.regenerateSession();
    req.session = { uid: Number(r.lastInsertRowid) };
    res.redirect(req.query.plan ? `/billing?plan=${encodeURIComponent(req.query.plan)}` : '/dashboard');
  });

  app.post('/logout', (req, res) => {
    req.destroySession();
    res.redirect('/');
  });

  // ---------- Panel ----------
  app.get('/dashboard', requireUser, (req, res) => {
    res.html(av.dashboardPage(req.ctx, {}));
  });

  app.get('/bots/:id', requireUser, (req, res) => {
    const bot = db.get('SELECT * FROM bots WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
    if (!bot) return res.html(mk.errorPage(req.ctx, 404, req.ctx.t('err.not_found')), 404);
    const server = bot.server_id ? db.get('SELECT * FROM servers WHERE id = ?', bot.server_id) : null;
    const servers = db.all('SELECT id, name, host, port FROM servers WHERE user_id = ? ORDER BY id', req.user.id);
    const plan = req.ctx.plan;
    res.html(av.botPage(req.ctx, {
      bot: publicBot(bot), server, servers,
      plan: { id: plan.id, macros: plan.macros, movement: plan.movement, inventory: plan.inventory, hold: plan.hold, webhook: plan.webhook, proxy: plan.proxy, viewer: plan.viewer, scheduler: plan.scheduler, minMacroInterval: plan.minMacroInterval },
    }));
  });

  // ---------- Hesap ----------
  app.get('/account', requireUser, (req, res) => {
    const orders = db.all("SELECT * FROM orders WHERE user_id = ? AND status != 'pending' ORDER BY id DESC LIMIT 50", req.user.id);
    res.html(av.accountPage(req.ctx, { orders, msg: req.query.ok ? req.ctx.t('acc.pw_changed') : null }));
  });

  app.post('/account/password', requireUser, async (req, res) => {
    const { t } = req.ctx;
    const orders = db.all("SELECT * FROM orders WHERE user_id = ? AND status != 'pending' ORDER BY id DESC LIMIT 50", req.user.id);
    if (!loginLimit('pw:' + req.user.id)) return res.html(av.accountPage(req.ctx, { orders, error: t('err.rate_limited') }), 429);
    if (!(await verifyPassword(String(req.body.current || ''), req.user.pass))) {
      return res.html(av.accountPage(req.ctx, { orders, error: t('err.wrong_password') }), 400);
    }
    const pw = String(req.body.password || '');
    if (pw.length < 8 || pw.length > 200) return res.html(av.accountPage(req.ctx, { orders, error: t('err.weak_password') }), 400);
    db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(pw), req.user.id);
    db.run('DELETE FROM sessions WHERE id != ? AND (data LIKE ? OR data LIKE ?)', req.sid || '', `%"uid":${req.user.id},%`, `%"uid":${req.user.id}}%`);
    res.redirect('/account?ok=1');
  });

  app.get('/billing', requireUser, (req, res) => res.html(av.billingPage(req.ctx)));
};

function publicBot(b) {
  return {
    id: b.id, auth: b.auth, username: b.username, mc_name: b.mc_name, label: b.label, server_id: b.server_id,
    enabled: Boolean(b.enabled), auto_reconnect: Boolean(b.auto_reconnect), reconnect_delay: b.reconnect_delay,
    anti_afk: Boolean(b.anti_afk), webhook: b.webhook || '', webhook_events: b.webhook_events || '', proxy: b.proxy || '',
    auto_eat: Boolean(b.auto_eat), eat_threshold: b.eat_threshold || 14,
    auto_attack: Boolean(b.auto_attack), attack_mode: b.attack_mode || 'hostile', attack_interval: b.attack_interval || 650,
    auto_fish: Boolean(b.auto_fish),
    home: b.home_x !== null && b.home_x !== undefined ? { x: b.home_x, y: b.home_y, z: b.home_z, dim: b.home_dim || null } : null,
    return_home: Boolean(b.return_home),
  };
}
module.exports.publicBot = publicBot;
