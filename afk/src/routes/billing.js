'use strict';
const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { get: getPlan, PERIOD_DAYS, price, planByPaddlePrice, planName } = require('../plans');
const { manager } = require('../bots/manager');
const { requireUser } = require('./guards');
const av = require('../views/app');
const shopier = require('../lib/shopier');

const DAY = 24 * 3600 * 1000;

/** Planı ver/uzat. Aynı plan ve süresi devam ediyorsa mevcut bitişe eklenir. */
function grantDays(userId, plan, days) {
  const u = db.get('SELECT * FROM users WHERE id = ?', userId);
  if (!u) return;
  const now = Date.now();
  const base = u.plan === plan && u.plan_expires && u.plan_expires > now ? u.plan_expires : now;
  db.run('UPDATE users SET plan = ?, plan_expires = ? WHERE id = ?', plan, base + days * DAY, userId);
  manager.refreshUser(userId);
}

function setPlanUntil(userId, plan, until) {
  db.run('UPDATE users SET plan = ?, plan_expires = ? WHERE id = ?', plan, until, userId);
  manager.refreshUser(userId);
}

// ---------------- Paddle ----------------
function verifyPaddleSignature(raw, header, secret) {
  if (!header || !secret) return false;
  let ts = null;
  const h1 = [];
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 'ts') ts = v;
    else if (k === 'h1') h1.push(v);
  }
  if (!ts || !h1.length || !/^\d+$/.test(ts)) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${ts}:`).update(raw).digest('hex');
  const e = Buffer.from(expected, 'hex');
  return h1.some((sig) => {
    const s = Buffer.from(sig, 'hex');
    return s.length === e.length && crypto.timingSafeEqual(s, e);
  });
}

function paddleUser(d) {
  const cd = d.custom_data || {};
  const id = Number(cd.user_id);
  if (id && db.get('SELECT id FROM users WHERE id = ?', id)) return id;
  if (d.subscription_id || (d.id && String(d.id).startsWith('sub_'))) {
    const sub = d.subscription_id || d.id;
    const u = db.get('SELECT id FROM users WHERE paddle_sub = ?', sub);
    if (u) return u.id;
  }
  if (d.customer_id) {
    const u = db.get('SELECT id FROM users WHERE paddle_customer = ?', d.customer_id);
    if (u) return u.id;
  }
  return null;
}

function handlePaddleEvent(ev) {
  const d = ev.data || {};
  const type = ev.event_type;

  if (type === 'transaction.completed' || type === 'transaction.paid') {
    const userId = paddleUser(d);
    const item = (d.items || [])[0];
    const pp = item && item.price ? planByPaddlePrice(item.price.id) : null;
    if (!userId || !pp) return console.warn('[paddle] eşleşmeyen transaction', d.id);
    const ends = d.billing_period && d.billing_period.ends_at ? Date.parse(d.billing_period.ends_at) : Date.now() + PERIOD_DAYS[pp.period] * DAY;
    db.run('UPDATE users SET paddle_customer = COALESCE(?, paddle_customer), paddle_sub = COALESCE(?, paddle_sub) WHERE id = ?',
      d.customer_id || null, d.subscription_id || null, userId);
    setPlanUntil(userId, pp.plan, ends + 2 * DAY);
    const total = d.details && d.details.totals ? Number(d.details.totals.grand_total || d.details.totals.total) / 100 : null;
    db.run(`INSERT INTO orders(user_id, provider, ref, plan, period, amount, currency, status, created, paid)
      VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(ref) DO UPDATE SET status = 'paid', paid = excluded.paid`,
      userId, 'paddle', d.id, pp.plan, pp.period, total, d.currency_code || 'USD', 'paid', Date.now(), Date.now());
    return;
  }

  if (type && type.startsWith('subscription.')) {
    const userId = paddleUser(d);
    if (!userId) return console.warn('[paddle] eşleşmeyen abonelik', d.id);
    const mu = d.management_urls || {};
    db.run(`UPDATE users SET paddle_sub = ?, paddle_customer = COALESCE(?, paddle_customer), sub_status = ?,
      paddle_cancel_url = COALESCE(?, paddle_cancel_url), paddle_update_url = COALESCE(?, paddle_update_url) WHERE id = ?`,
      d.id, d.customer_id || null, d.status || null, mu.cancel || null, mu.update_payment_method || null, userId);

    if (d.status === 'active' || d.status === 'trialing') {
      const item = (d.items || [])[0];
      const pp = item && item.price ? planByPaddlePrice(item.price.id) : null;
      const ends = d.current_billing_period && d.current_billing_period.ends_at ? Date.parse(d.current_billing_period.ends_at) : null;
      if (pp && ends) setPlanUntil(userId, pp.plan, ends + 2 * DAY);
    } else if (d.status === 'canceled' || d.status === 'paused') {
      const u = db.get('SELECT paddle_sub FROM users WHERE id = ?', userId);
      if (u && u.paddle_sub === d.id) setPlanUntil(userId, 'free', null);
    }
  }
}

// ---------------- Shopier ----------------
function shopierSign(data) {
  return crypto.createHmac('sha256', config.shopier.apiSecret).update(data).digest();
}

module.exports = function billing(app) {
  app.post('/billing/paddle/webhook', (req, res) => {
    if (!config.paddle.webhookSecret) return res.json({ error: 'disabled' }, 404);
    if (!verifyPaddleSignature(req.rawBody || Buffer.alloc(0), req.headers['paddle-signature'], config.paddle.webhookSecret)) {
      return res.json({ error: 'bad_signature' }, 401);
    }
    let ev;
    try { ev = JSON.parse(req.rawBody.toString('utf8')); } catch { return res.json({ error: 'bad_json' }, 400); }
    if (ev.event_id) {
      if (db.get('SELECT id FROM webhook_events WHERE id = ?', ev.event_id)) return res.json({ ok: true, duplicate: true });
      db.run('INSERT INTO webhook_events(id, created) VALUES(?, ?)', ev.event_id, Date.now());
    }
    try {
      handlePaddleEvent(ev);
    } catch (e) {
      console.error('[paddle] webhook işlenemedi', e);
      if (ev.event_id) db.run('DELETE FROM webhook_events WHERE id = ?', ev.event_id);
      return res.json({ error: 'failed' }, 500);
    }
    res.json({ ok: true });
  });

  app.post('/billing/shopier', requireUser, async (req, res) => {
    if (!config.shopier.enabled) return res.redirect('/billing?failed=1');
    const plan = String(req.body.plan);
    const period = req.body.period === 'yearly' ? 'yearly' : 'monthly';
    const P = getPlan(plan);
    if (!P || P.free || !P.visible || !(P.priceTRY > 0)) return res.redirect('/billing?failed=1');
    const amount = price(plan, period, 'TRY');
    const ref = `HA${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (config.shopier.mode === 'pat') {
      const r = db.run(`INSERT INTO orders(user_id, provider, ref, plan, period, amount, currency, status, created)
        VALUES(?,?,?,?,?,?,?,?,?)`, req.user.id, 'shopier', ref, plan, period, amount, 'TRY', 'pending', Date.now());
      let product;
      try {
        product = await shopier.createProduct({
          title: `${config.BRAND} ${planName(P, 'tr')} - ${period === 'yearly' ? '12 ay' : '1 ay'} (${ref})`,
          description: `${config.BRAND} ${planName(P, 'tr')} planı, ${period === 'yearly' ? '365' : '30'} gün. Hesap: ${req.user.email}. Sipariş: ${ref}`,
          priceTRY: amount,
        });
      } catch (e) {
        console.error('[shopier]', e.message);
        db.run("UPDATE orders SET status = 'failed', meta = ? WHERE id = ?", JSON.stringify({ error: e.message.slice(0, 300) }), Number(r.lastInsertRowid));
        return res.redirect('/billing?failed=1');
      }
      db.run('UPDATE orders SET ext_id = ?, meta = ? WHERE id = ?', String(product.id), JSON.stringify({ url: product.url || null }), Number(r.lastInsertRowid));
      if (config.shopier.shopSlug) {
        return res.html(av.shopierRedirectPage(req.ctx, { product_id: String(product.id), quantity: '1' },
          `https://www.shopier.com/s/shipping/${encodeURIComponent(config.shopier.shopSlug)}`));
      }
      if (product.url) return res.redirect(product.url);
      return res.redirect('/billing?failed=1');
    }

    const name = String(req.body.name || '').trim().slice(0, 40) || 'Musteri';
    const surname = String(req.body.surname || '').trim().slice(0, 40) || 'Musteri';
    const phone = String(req.body.phone || '').replace(/[^\d+]/g, '').slice(0, 20) || '05000000000';

    db.run(`INSERT INTO orders(user_id, provider, ref, plan, period, amount, currency, status, created, meta)
      VALUES(?,?,?,?,?,?,?,?,?,?)`, req.user.id, 'shopier', ref, plan, period, amount, 'TRY', 'pending', Date.now(), JSON.stringify({ name, surname }));

    const total = amount.toFixed(2);
    const currency = '0'; // 0 = TRY
    const randomNr = String(crypto.randomInt(100000, 999999));
    const signature = shopierSign(randomNr + ref + total + currency).toString('base64');
    const days = Math.max(0, Math.floor((Date.now() - req.user.created) / DAY));

    const fields = {
      API_key: config.shopier.apiKey,
      website_index: config.shopier.websiteIndex,
      platform_order_id: ref,
      product_name: `${config.BRAND} ${planName(P, 'tr')} (${period === 'yearly' ? '12 ay' : '1 ay'})`,
      product_type: '1',
      buyer_name: name,
      buyer_surname: surname,
      buyer_email: req.user.email,
      buyer_account_age: String(days),
      buyer_id_nr: String(req.user.id),
      buyer_phone: phone,
      billing_address: 'Dijital hizmet',
      billing_city: 'Istanbul',
      billing_country: 'Turkey',
      billing_postcode: '34000',
      shipping_address: 'Dijital hizmet',
      shipping_city: 'Istanbul',
      shipping_country: 'Turkey',
      shipping_postcode: '34000',
      total_order_value: total,
      currency,
      platform: '0',
      is_in_frame: '0',
      current_language: req.ctx.lang === 'tr' ? '0' : '1',
      modul_version: '1.0.4',
      random_nr: randomNr,
      signature,
      callback: `${config.BASE_URL}/billing/shopier/callback`,
    };
    res.html(av.shopierRedirectPage(req.ctx, fields, 'https://www.shopier.com/ShowProduct/api_pay4.php'));
  });

  // Shopier ödeme sonrası kullanıcının tarayıcısıyla buraya POST eder.
  app.post('/billing/shopier/callback', (req, res) => {
    if (config.shopier.mode !== 'legacy') return res.redirect('/billing?failed=1');
    const b = req.body || {};
    const ref = String(b.platform_order_id || '');
    const randomNr = String(b.random_nr || '');
    const order = db.get("SELECT * FROM orders WHERE ref = ? AND provider = 'shopier'", ref);
    if (!order || !b.signature) return res.redirect('/billing?failed=1');

    const got = Buffer.from(String(b.signature), 'base64');
    const candidates = [
      shopierSign(randomNr + ref),
      shopierSign(randomNr + ref + Number(order.amount).toFixed(2) + '0'),
    ];
    const valid = candidates.some((c) => c.length === got.length && crypto.timingSafeEqual(c, got));
    if (!valid) {
      console.warn('[shopier] geçersiz imza', ref);
      return res.redirect('/billing?failed=1');
    }
    if (String(b.status || '').toLowerCase() !== 'success') {
      db.run("UPDATE orders SET status = 'failed' WHERE id = ? AND status = 'pending'", order.id);
      return res.redirect('/billing?failed=1');
    }
    const changed = db.run("UPDATE orders SET status = 'paid', paid = ?, meta = ? WHERE id = ? AND status != 'paid'",
      Date.now(), JSON.stringify({ payment_id: b.payment_id || null, installment: b.installment || null }), order.id).changes;
    if (changed) grantDays(order.user_id, order.plan, PERIOD_DAYS[order.period]);
    res.redirect('/dashboard?paid=1');
  });

  // Yeni Shopier API: sipariş webhook'u (order.created)
  app.post(shopier.WEBHOOK_PATH, (req, res) => {
    if (config.shopier.mode !== 'pat') return res.json({ error: 'disabled' }, 404);
    const raw = req.rawBody || Buffer.alloc(0);
    if (!shopier.verifyWebhook(raw, req.headers['shopier-signature'])) {
      console.warn('[shopier] geçersiz webhook imzası');
      return res.json({ error: 'bad_signature' }, 401);
    }
    let body;
    try { body = JSON.parse(raw.toString('utf8')); } catch { return res.json({ error: 'bad_json' }, 400); }
    const event = String(req.headers['shopier-event'] || body.event || body.type || '');
    if (event !== 'order.created') return res.json({ ok: true, ignored: event });
    const order = body && body.data && body.data.lineItems ? body.data : body;
    if (order.paymentStatus && order.paymentStatus !== 'paid') return res.json({ ok: true, unpaid: true });
    let matched = 0;
    for (const li of order.lineItems || []) {
      if (!li || !li.productId) continue;
      const o = db.get("SELECT * FROM orders WHERE provider = 'shopier' AND ext_id = ?", String(li.productId));
      if (!o) continue;
      matched++;
      const changed = db.run("UPDATE orders SET status = 'paid', paid = ?, meta = ? WHERE id = ? AND status != 'paid'",
        Date.now(), JSON.stringify({ shopier_order: order.id || null, total: order.totals || null }), o.id).changes;
      if (changed) {
        grantDays(o.user_id, o.plan, PERIOD_DAYS[o.period]);
        console.log(`[shopier] ödeme alındı: ${o.ref} → kullanıcı ${o.user_id}, ${o.plan}/${o.period}`);
      }
      shopier.deleteProduct(li.productId);
    }
    if (!matched) console.warn('[shopier] webhook eşleşen sipariş bulamadı', order.id);
    res.json({ ok: true, matched });
  });

  // Ödenmeyen (24 saati geçen) Shopier ürünlerini temizle
  if (config.shopier.mode === 'pat') {
    setInterval(() => {
      const old = db.all("SELECT id, ext_id FROM orders WHERE provider = 'shopier' AND status = 'pending' AND ext_id IS NOT NULL AND created < ?", Date.now() - DAY);
      for (const o of old) {
        db.run("UPDATE orders SET status = 'expired' WHERE id = ?", o.id);
        shopier.deleteProduct(o.ext_id);
      }
    }, 3600 * 1000).unref();
  }
};

module.exports.verifyPaddleSignature = verifyPaddleSignature;
module.exports.handlePaddleEvent = handlePaddleEvent;
module.exports.grantDays = grantDays;
