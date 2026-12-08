'use strict';
const os = require('os');
const db = require('../db');
const { hashPassword } = require('../lib/security');
const { manager, availableMem } = require('../bots/manager');
const plans = require('../plans');
const { requireUser, requireAdmin } = require('./guards');
const view = require('../views/admin');
const mk = require('../views/marketing');

const DAY = 24 * 3600 * 1000;

function refreshAllRunning() {
  for (const r of db.all('SELECT DISTINCT user_id FROM bots WHERE enabled = 1')) manager.refreshUser(r.user_id);
}

function parsePlan(body, isFree) {
  const n = (k, min, max, def) => {
    const v = Number(body[k]);
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
  };
  const on = (k) => (body[k] ? 1 : 0);
  const name = (k) => String(body[k] || '').trim().slice(0, 30);
  const pri = (k) => {
    const v = String(body[k] || '').trim();
    return /^pri_[A-Za-z0-9]+$/.test(v) ? v : null;
  };
  const p = {
    name_tr: name('name_tr'), name_en: name('name_en') || name('name_tr'),
    rank: Math.round(n('rank', 0, 999, 0)),
    bots: Math.round(n('bots', 1, 999, 1)), servers: Math.round(n('servers', 1, 999, 1)), macros: Math.round(n('macros', 0, 999, 1)),
    session_hours: Math.round(n('session_hours', 0, 720, 0)), min_macro_interval: Math.round(n('min_macro_interval', 1, 3600, 10)),
    movement: on('movement'), inventory: on('inventory'), hold: on('hold'), webhook: on('webhook'), proxy: on('proxy'), viewer: on('viewer'), scheduler: on('scheduler'),
    price_try: isFree ? 0 : Math.round(n('price_try', 0, 1e6, 0) * 100) / 100,
    price_usd: isFree ? 0 : Math.round(n('price_usd', 0, 1e5, 0) * 100) / 100,
    yearly_months: isFree ? 10 : n('yearly_months', 1, 12, 10),
    paddle_monthly: isFree ? null : pri('paddle_monthly'),
    paddle_yearly: isFree ? null : pri('paddle_yearly'),
    featured: isFree ? 0 : on('featured'),
    visible: isFree ? 1 : on('visible'),
  };
  if (!p.name_tr) throw new Error('adm.name_tr');
  return p;
}

const PLAN_COLS = ['name_tr', 'name_en', 'rank', 'bots', 'servers', 'macros', 'session_hours', 'min_macro_interval', 'movement', 'inventory', 'hold', 'webhook', 'proxy', 'viewer', 'scheduler', 'price_try', 'price_usd', 'yearly_months', 'paddle_monthly', 'paddle_yearly', 'featured', 'visible'];

module.exports = function admin(app) {
  const guard = [requireUser, requireAdmin];

  // ---------- Genel ----------
  app.get('/admin', ...guard, (req, res) => {
    const running = [];
    for (const r of manager.rt.values()) {
      if (r.status === 'stopped') continue;
      const b = db.get('SELECT b.id, b.user_id, b.username, b.mc_name, s.host, u.email FROM bots b LEFT JOIN servers s ON s.id = b.server_id JOIN users u ON u.id = b.user_id WHERE b.id = ?', r.id);
      if (b) running.push({ ...b, status: r.status });
    }
    res.html(view.overviewPage(req.ctx, {
      running,
      orders: db.all('SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 30'),
      stats: {
        users: db.get('SELECT COUNT(*) AS n FROM users').n,
        paid: db.get("SELECT COUNT(*) AS n FROM users WHERE plan != 'free' AND (plan_expires IS NULL OR plan_expires > ?)", Date.now()).n,
        running: manager.runningCount(),
        freeMem: availableMem(), totalMem: os.totalmem(), load: os.loadavg()[0], cpus: os.cpus().length,
      },
      charts: require('../lib/stats').adminStats(30),
    }));
  });

  // ---------- Kullanıcılar ----------
  app.get('/admin/users', ...guard, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const users = (q
      ? db.all('SELECT * FROM users WHERE email LIKE ? ORDER BY id DESC LIMIT 200', `%${q}%`)
      : db.all('SELECT * FROM users ORDER BY id DESC LIMIT 200'))
      .map((u) => {
        const bots = db.all('SELECT id FROM bots WHERE user_id = ?', u.id);
        return { ...u, bots: bots.length, running: bots.filter((b) => manager.brief(b.id).status !== 'stopped').length };
      });
    res.html(view.usersPage(req.ctx, users));
  });

  app.get('/admin/users/:id', ...guard, (req, res) => {
    const u = db.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
    if (!u) return res.html(mk.errorPage(req.ctx, 404, req.ctx.t('err.not_found')), 404);
    const bots = db.all('SELECT b.*, s.host FROM bots b LEFT JOIN servers s ON s.id = b.server_id WHERE b.user_id = ? ORDER BY b.id', u.id)
      .map((b) => ({ ...b, status: manager.brief(b.id).status }));
    const orders = db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 30', u.id);
    res.html(view.userPage(req.ctx, u, bots, orders));
  });

  app.post('/admin/users/:id', ...guard, async (req, res) => {
    const u = db.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
    if (!u) return res.redirect('/admin/users');
    const plan = plans.get(req.body.plan) ? req.body.plan : u.plan;
    let expires = u.plan_expires;
    const addDays = Math.min(3650, Math.max(0, Math.floor(Number(req.body.add_days) || 0)));
    if (addDays > 0) {
      const base = plan === u.plan && u.plan_expires && u.plan_expires > Date.now() ? u.plan_expires : Date.now();
      expires = base + addDays * DAY;
    } else if (req.body.expires && /^\d{4}-\d{2}-\d{2}$/.test(req.body.expires)) {
      expires = Date.parse(req.body.expires + 'T23:59:59Z');
    } else {
      expires = null;
    }
    if (plan === 'free') expires = null;
    const self = u.id === req.user.id;
    const role = self ? 'admin' : req.body.role === 'admin' ? 'admin' : 'user';
    const banned = self ? 0 : req.body.banned ? 1 : 0;
    db.run('UPDATE users SET plan = ?, plan_expires = ?, role = ?, banned = ? WHERE id = ?', plan, expires, role, banned, u.id);
    const pw = String(req.body.password || '');
    if (pw.length >= 8) db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(pw), u.id);
    if (banned || pw.length >= 8) {
      db.run('DELETE FROM sessions WHERE data LIKE ? OR data LIKE ?', `%"uid":${u.id},%`, `%"uid":${u.id}}%`);
    }
    manager.refreshUser(u.id);
    res.redirect(`/admin/users/${u.id}?ok=1`);
  });

  app.post('/admin/bots/:id/stop', ...guard, (req, res) => {
    manager.stop(Number(req.params.id), 'Yönetici tarafından durduruldu.');
    res.redirect('/admin');
  });

  // ---------- Planlar ----------
  const planCounts = () => {
    const out = {};
    for (const r of db.all('SELECT plan, COUNT(*) AS n FROM users GROUP BY plan')) out[r.plan] = r.n;
    return out;
  };

  app.get('/admin/plans', ...guard, (req, res) => res.html(view.plansPage(req.ctx, planCounts())));

  app.get('/admin/plans/new', ...guard, (req, res) => res.html(view.planForm(req.ctx, null, { isNew: true })));

  app.post('/admin/plans', ...guard, (req, res) => {
    const { t } = req.ctx;
    const id = String(req.body.id || '').trim().toLowerCase();
    const draft = () => ({
      id, nameTr: req.body.name_tr || '', nameEn: req.body.name_en || '', rank: req.body.rank, bots: req.body.bots, servers: req.body.servers,
      macros: req.body.macros, sessionHours: req.body.session_hours, minMacroInterval: req.body.min_macro_interval, priceTRY: req.body.price_try,
      priceUSD: req.body.price_usd, yearlyMonths: req.body.yearly_months, paddle: { monthly: req.body.paddle_monthly || '', yearly: req.body.paddle_yearly || '' },
      viewer: !!req.body.viewer, scheduler: !!req.body.scheduler, movement: !!req.body.movement, inventory: !!req.body.inventory, hold: !!req.body.hold, webhook: !!req.body.webhook, proxy: !!req.body.proxy,
      visible: !!req.body.visible, featured: !!req.body.featured,
    });
    if (!plans.ID_RE.test(id)) return res.html(view.planForm(req.ctx, draft(), { isNew: true, error: t('adm.plan_bad_id') }), 400);
    if (plans.get(id)) return res.html(view.planForm(req.ctx, draft(), { isNew: true, error: t('adm.plan_exists') }), 409);
    let p;
    try { p = parsePlan(req.body, false); } catch (e) { return res.html(view.planForm(req.ctx, draft(), { isNew: true, error: t('err.invalid', { f: t(e.message) }) }), 400); }
    db.run(`INSERT INTO plans(id, ${PLAN_COLS.join(', ')}, created) VALUES(?, ${PLAN_COLS.map(() => '?').join(', ')}, ?)`,
      id, ...PLAN_COLS.map((c) => p[c]), Date.now());
    plans.invalidate();
    res.redirect('/admin/plans?ok=1');
  });

  app.get('/admin/plans/:id', ...guard, (req, res) => {
    const p = plans.get(req.params.id);
    if (!p) return res.html(mk.errorPage(req.ctx, 404, req.ctx.t('err.not_found')), 404);
    res.html(view.planForm(req.ctx, p, { usersOnPlan: planCounts()[p.id] || 0 }));
  });

  app.post('/admin/plans/:id', ...guard, (req, res) => {
    const cur = plans.get(req.params.id);
    if (!cur) return res.redirect('/admin/plans');
    let p;
    try { p = parsePlan(req.body, cur.free); } catch (e) {
      return res.html(view.planForm(req.ctx, cur, { error: req.ctx.t('err.invalid', { f: req.ctx.t(e.message) }), usersOnPlan: planCounts()[cur.id] || 0 }), 400);
    }
    db.run(`UPDATE plans SET ${PLAN_COLS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...PLAN_COLS.map((c) => p[c]), cur.id);
    plans.invalidate();
    refreshAllRunning();
    res.redirect(`/admin/plans/${cur.id}?ok=1`);
  });

  app.post('/admin/plans/:id/delete', ...guard, (req, res) => {
    const p = plans.get(req.params.id);
    if (!p || p.free) return res.redirect('/admin/plans');
    const n = db.get('SELECT COUNT(*) AS n FROM users WHERE plan = ?', p.id).n;
    if (n > 0) return res.html(view.planForm(req.ctx, p, { error: req.ctx.t('adm.plan_in_use', { n }), usersOnPlan: n }), 409);
    db.run('DELETE FROM plans WHERE id = ?', p.id);
    plans.invalidate();
    res.redirect('/admin/plans?ok=1');
  });

  app.post('/admin/shopier/webhook', ...guard, async (req, res) => {
    const shopier = require('../lib/shopier');
    plans.setSetting('shopier_webhook_id', '');
    plans.setSetting('shopier_webhook_token', '');
    try {
      await shopier.ensureWebhook();
      res.redirect('/admin/settings?ok=1');
    } catch (e) {
      res.redirect('/admin/settings?err=' + encodeURIComponent(e.message.slice(0, 300)));
    }
  });

  // ---------- Site ayarları ----------
  app.get('/admin/settings', ...guard, (req, res) => res.html(view.settingsPage(req.ctx)));

  app.post('/admin/settings', ...guard, (req, res) => {
    plans.setSetting('register_open', req.body.register_open ? '1' : '0');
    const mb = Math.min(5000, Math.max(1, Math.floor(Number(req.body.max_bots_global) || 0)));
    if (mb) plans.setSetting('max_bots_global', mb);
    plans.setSetting('announce_tr', String(req.body.announce_tr || '').trim().slice(0, 300));
    plans.setSetting('announce_en', String(req.body.announce_en || '').trim().slice(0, 300));
    res.redirect('/admin/settings?ok=1');
  });
};
