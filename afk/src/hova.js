'use strict';
/**
 * Hova Nodes köprüsü: tek hesap (SSO), plan senkronu ve iç istatistik uçları.
 * Giriş/kayıt/ödeme Hova Nodes'ta yapılır; bu servis yalnızca bot motorunu ve panelini sunar.
 */
const config = require('./config');
const db = require('./db');
const plans = require('./plans');
const { safeEqual } = require('./lib/security');
const { manager } = require('./bots/manager');

const h = config.hova;
const REVALIDATE_MS = 5 * 60 * 1000;

const hovaUrl = (p) => h.publicUrl + p;

async function lookup(token) {
  const r = await fetch(h.internalUrl + '/api/internal/afk-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hova-Secret': h.secret },
    body: JSON.stringify({ token }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error('hova ' + r.status);
  return (await r.json()).user;
}

function upsertUser(email, isAdmin) {
  const e = String(email).toLowerCase();
  let u = db.get('SELECT * FROM users WHERE email = ?', e);
  if (!u) {
    // Şifre Hova'da tutulur; buradaki parola alanı kullanılamaz bir değerdir.
    db.run("INSERT INTO users(email, pass, role, plan, created) VALUES(?, '!sso', ?, 'free', ?)", e, isAdmin ? 'admin' : 'user', Date.now());
    u = db.get('SELECT * FROM users WHERE email = ?', e);
  } else if (isAdmin !== undefined && (u.role === 'admin') !== isAdmin) {
    db.run('UPDATE users SET role = ? WHERE id = ?', isAdmin ? 'admin' : 'user', u.id);
  }
  return u;
}

/** Oturum yoksa (veya süresi geldiyse) Hova oturumunu doğrular. Kullanıcı middleware'inden önce çalışır. */
async function ssoMiddleware(req, res) {
  if (!h.enabled || req.path.startsWith('/static/') || req.path.startsWith('/internal/')) return;
  const token = req.cookies[h.cookie];
  if (!token) {
    if (req.session.sso) req.destroySession();
    return;
  }
  const fresh = req.session.sso && req.session.ssoTok === token.slice(0, 12) && Date.now() - req.session.ssoAt < REVALIDATE_MS;
  if (fresh) return;
  let user;
  try {
    user = await lookup(token);
  } catch (e) {
    console.error('[hova] oturum doğrulanamadı:', e.message);
    return; // Hova geçici olarak erişilemezse mevcut oturum korunur
  }
  if (!user) {
    if (req.session.sso) req.destroySession();
    return;
  }
  const u = upsertUser(user.email, Boolean(user.isAdmin));
  if (req.session.uid !== u.id) req.regenerateSession();
  req.session.uid = u.id;
  req.session.sso = true;
  req.session.ssoTok = token.slice(0, 12);
  req.session.ssoAt = Date.now();
}

function guardSecret(req, res) {
  const got = String(req.headers['x-hova-secret'] || '');
  if (!h.secret || !got || !safeEqual(got, h.secret)) return res.json({ error: 'forbidden' }, 403);
}

function routes(app) {
  if (!h.enabled) return;
  // Giriş, kayıt ve ödeme Hova Nodes'ta
  app.get('/login', (req, res) => res.redirect(hovaUrl('/giris?next=/afk/panel')));
  app.get('/register', (req, res) => res.redirect(hovaUrl('/kayit')));
  app.post('/login', (req, res) => res.redirect(hovaUrl('/giris?next=/afk/panel')));
  app.post('/register', (req, res) => res.redirect(hovaUrl('/kayit')));
  app.get('/pricing', (req, res) => res.redirect(hovaUrl('/afk#afk-paketler')));
  app.get('/billing', (req, res) => res.redirect(hovaUrl('/afk#afk-paketler')));
  app.get('/', (req, res) => res.redirect(req.user ? '/dashboard' : hovaUrl('/afk')));
  app.post('/logout', (req, res) => {
    req.destroySession();
    res.redirect(hovaUrl('/panel'));
  });

  // Hova → AFK iç uçları (ortak gizli anahtarla)
  app.get('/internal/stats', guardSecret, (req, res) => {
    res.json({
      running: manager.runningCount(),
      online: manager.onlineCount(),
      users: db.get('SELECT COUNT(*) AS n FROM users').n,
      plans: plans.all().map((p) => ({ id: p.id, name: p.nameTr, bots: p.bots })),
    });
  });

  app.post('/internal/plan', guardSecret, (req, res) => {
    const { email, plan, expires } = req.body || {};
    if (typeof email !== 'string' || !email.includes('@')) return res.json({ error: 'email' }, 400);
    if (typeof plan !== 'string' || !plans.get(plan)) return res.json({ error: 'plan' }, 400);
    const u = upsertUser(email, undefined);
    const exp = plan === 'free' ? null : Number.isFinite(expires) ? Number(expires) : null;
    db.run('UPDATE users SET plan = ?, plan_expires = ? WHERE id = ?', plan, exp, u.id);
    if (plan === 'free' && typeof manager.enforceUser === 'function') manager.enforceUser(u.id);
    res.json({ ok: true });
  });
}

module.exports = { ssoMiddleware, routes };
