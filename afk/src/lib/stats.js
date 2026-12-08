'use strict';
/**
 * İstatistik kaydı ve sorguları.
 *   bot_samples   dakikalık örnek (ping, can, açlık, oyuncu sayısı) — 7 gün
 *   bot_daily     gün başına çevrim içi süre, kopma, ölüm — 400 gün
 *   bot_events    bağlandı / koptu / öldü / başlatıldı / durduruldu — 30 gün
 *   system_samples 5 dakikalık sistem örneği (çalışan / çevrim içi bot, boş RAM) — 30 gün
 */
const db = require('../db');

const TZ = process.env.TIMEZONE || 'Europe/Istanbul';
const DAY = 86400 * 1000;
let dayFmt;
try { dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }); } catch { dayFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }); }
const dayKey = (t) => dayFmt.format(new Date(t));

const EVENT_KINDS = new Set(['start', 'stop', 'connect', 'disconnect', 'death', 'error', 'schedule']);

function event(botId, kind, detail) {
  if (!EVENT_KINDS.has(kind)) return;
  const t = Date.now();
  try {
    db.run('INSERT INTO bot_events (bot_id, t, kind, detail) VALUES (?, ?, ?, ?)', botId, t, kind, detail ? String(detail).slice(0, 300) : null);
    if (kind === 'disconnect' || kind === 'death') {
      const col = kind === 'disconnect' ? 'disconnects' : 'deaths';
      db.run(`INSERT INTO bot_daily (bot_id, day, ${col}) VALUES (?, ?, 1) ON CONFLICT(bot_id, day) DO UPDATE SET ${col} = ${col} + 1`, botId, dayKey(t));
    }
  } catch (e) { console.error('[stats] event', e.message); }
}

/** Çevrim içi süreyi biriktir (r.accAt'ten şimdiye; en fazla 2 dk — uyku/donma sonrası şişmesin). */
function accrue(r, now = Date.now()) {
  if (!r.onlineAt) return;
  const from = Math.max(r.accAt || 0, r.onlineAt);
  const sec = Math.round(Math.min(now - from, 120 * 1000) / 1000);
  r.accAt = now;
  if (sec <= 0) return;
  try {
    db.run('INSERT INTO bot_daily (bot_id, day, online_sec) VALUES (?, ?, ?) ON CONFLICT(bot_id, day) DO UPDATE SET online_sec = online_sec + ?',
      r.id, dayKey(now), sec, sec);
  } catch (e) { console.error('[stats] accrue', e.message); }
}

function sample(r, now = Date.now()) {
  const s = r.stats || {};
  try {
    db.run('INSERT INTO bot_samples (bot_id, t, ping, health, food, players) VALUES (?, ?, ?, ?, ?, ?)',
      r.id, now, Number.isFinite(s.ping) ? Math.round(s.ping) : null,
      Number.isFinite(s.health) ? Math.round(s.health * 10) / 10 : null,
      Number.isFinite(s.food) ? s.food : null,
      Array.isArray(r.players) ? r.players.length : null);
  } catch (e) { console.error('[stats] sample', e.message); }
}

let lastSystem = 0;
let lastCleanup = 0;
function systemSample(running, online, memFree) {
  const now = Date.now();
  if (now - lastSystem < 5 * 60 * 1000 - 5000) return;
  lastSystem = now;
  try { db.run('INSERT OR REPLACE INTO system_samples (t, running, online, mem_free) VALUES (?, ?, ?, ?)', now, running, online, Math.round(memFree / 1048576)); } catch { /* ignore */ }
  if (now - lastCleanup > 6 * 3600 * 1000) {
    lastCleanup = now;
    try {
      db.run('DELETE FROM bot_samples WHERE t < ?', now - 7 * DAY);
      db.run('DELETE FROM bot_events WHERE t < ?', now - 30 * DAY);
      db.run('DELETE FROM system_samples WHERE t < ?', now - 30 * DAY);
      db.run('DELETE FROM bot_daily WHERE day < ?', dayKey(now - 400 * DAY));
    } catch (e) { console.error('[stats] cleanup', e.message); }
  }
}

function forgetBot(botId) {
  for (const tbl of ['bot_samples', 'bot_daily', 'bot_events']) {
    try { db.run(`DELETE FROM ${tbl} WHERE bot_id = ?`, botId); } catch { /* ignore */ }
  }
}

/** Son N günün gün anahtarları (eskiden yeniye). */
function lastDays(n, now = Date.now()) {
  const out = [];
  const seen = new Set();
  for (let i = n - 1; i >= 0; i--) {
    const k = dayKey(now - i * DAY);
    if (!seen.has(k)) { seen.add(k); out.push(k); }
  }
  return out;
}

/** Zaman serisini kovalara ortala (ör. 24 saat → 5 dk'lık 288 nokta). */
function bucket(rows, from, to, step, fields) {
  const n = Math.ceil((to - from) / step);
  const acc = Array.from({ length: n }, () => ({ c: 0 }));
  for (const r of rows) {
    const i = Math.floor((r.t - from) / step);
    if (i < 0 || i >= n) continue;
    const a = acc[i];
    a.c++;
    for (const f of fields) if (r[f] !== null && r[f] !== undefined) { a[f] = (a[f] || 0) + r[f]; a[f + '_n'] = (a[f + '_n'] || 0) + 1; }
  }
  return acc.map((a, i) => {
    const p = { t: from + i * step + step / 2 };
    for (const f of fields) p[f] = a[f + '_n'] ? Math.round((a[f] / a[f + '_n']) * 10) / 10 : null;
    return p;
  });
}

function botStats(bot, days = 14) {
  const now = Date.now();
  const keys = lastDays(days, now);
  const rows = db.all('SELECT day, online_sec, disconnects, deaths FROM bot_daily WHERE bot_id = ? AND day >= ?', bot.id, keys[0]);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const daily = keys.map((k) => {
    const r = byDay.get(k);
    return { day: k, online: r ? r.online_sec : 0, disconnects: r ? r.disconnects : 0, deaths: r ? r.deaths : 0 };
  });
  const from24 = now - DAY;
  const samples = db.all('SELECT t, ping, health, food, players FROM bot_samples WHERE bot_id = ? AND t >= ? ORDER BY t', bot.id, from24);
  const series = bucket(samples, from24, now, 10 * 60 * 1000, ['ping', 'health', 'food', 'players']);
  const events = db.all('SELECT t, kind, detail FROM bot_events WHERE bot_id = ? ORDER BY t DESC LIMIT 60', bot.id);

  const last7 = daily.slice(-7);
  const online7 = last7.reduce((s, d) => s + d.online, 0);
  // Payda: son 7 gün ya da bot daha yeniyse oluşturulduğundan beri
  const span = Math.max(3600, Math.min(7 * 86400, Math.round((now - bot.created) / 1000)));
  const pings = samples.map((s) => s.ping).filter((p) => Number.isFinite(p));
  return {
    tz: TZ,
    kpi: {
      uptime7: Math.min(100, Math.round((online7 / span) * 1000) / 10),
      online7,
      onlineTotal: daily.reduce((s, d) => s + d.online, 0),
      disconnects7: last7.reduce((s, d) => s + d.disconnects, 0),
      deaths7: last7.reduce((s, d) => s + d.deaths, 0),
      avgPing: pings.length ? Math.round(pings.reduce((a, b) => a + b, 0) / pings.length) : null,
    },
    daily,
    series,
    events,
  };
}

function adminStats(days = 30) {
  const now = Date.now();
  const keys = lastDays(days, now);
  const from = now - days * DAY - DAY;
  const paid = db.all("SELECT paid, amount, currency FROM orders WHERE status = 'paid' AND paid >= ?", from);
  const rev = new Map(keys.map((k) => [k, { TRY: 0, USD: 0 }]));
  for (const o of paid) {
    const k = dayKey(o.paid);
    const cur = String(o.currency || '').toUpperCase() === 'USD' ? 'USD' : 'TRY';
    if (rev.has(k)) rev.get(k)[cur] += Number(o.amount) || 0;
  }
  const signups = new Map(keys.map((k) => [k, 0]));
  for (const u of db.all('SELECT created FROM users WHERE created >= ?', from)) {
    const k = dayKey(u.created);
    if (signups.has(k)) signups.set(k, signups.get(k) + 1);
  }
  const from7 = now - 7 * DAY;
  const sys = db.all('SELECT t, running, online FROM system_samples WHERE t >= ? ORDER BY t', from7);
  const system = bucket(sys, from7, now, 3600 * 1000, ['running', 'online']);
  const sum = (cur) => [...rev.values()].reduce((s, v) => s + v[cur], 0);
  return {
    tz: TZ,
    revenue: keys.map((k) => ({ day: k, TRY: Math.round(rev.get(k).TRY * 100) / 100, USD: Math.round(rev.get(k).USD * 100) / 100 })),
    signups: keys.map((k) => ({ day: k, n: signups.get(k) })),
    system,
    kpi: {
      revenueTRY: Math.round(sum('TRY') * 100) / 100,
      revenueUSD: Math.round(sum('USD') * 100) / 100,
      orders: paid.filter((o) => o.paid >= now - days * DAY).length,
      signups: [...signups.values()].reduce((a, b) => a + b, 0),
      paying: db.get("SELECT COUNT(*) AS n FROM users WHERE plan != 'free'").n,
      users: db.get('SELECT COUNT(*) AS n FROM users').n,
    },
  };
}

module.exports = { event, accrue, sample, systemSample, forgetBot, botStats, adminStats, dayKey, TZ };
