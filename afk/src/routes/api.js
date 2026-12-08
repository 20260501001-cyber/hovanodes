'use strict';
const db = require('../db');
const sse = require('../lib/sse');
const { validHost, rateLimiter } = require('../lib/security');
const { manager, WEBHOOK_RE } = require('../bots/manager');
const { planOf } = require('../plans');
const { requireUser } = require('./guards');
const { publicBot } = require('./pages');
const stats = require('../lib/stats');

const cmdLimit = rateLimiter({ windowMs: 5000, max: 150 });
const viewerLimit = rateLimiter({ windowMs: 60000, max: 20 });
const chatLimit = rateLimiter({ windowMs: 3000, max: 4 });
const bulkLimit = rateLimiter({ windowMs: 10000, max: 5 });
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_SCHEDULES = 10;

const VERSION_RE = /^(auto|\d{1,2}\.\d{1,2}(\.\d{1,2})?)$/;
const OFFLINE_NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const MS_NAME_RE = /^[\p{L}\p{N}_ .-]{1,32}$/u;
const TRIGGERS = ['join', 'spawn', 'interval', 'chat', 'death', 'manual'];
const EVENTS = ['connect', 'disconnect', 'death'];

class Bad extends Error {
  constructor(key, vars) { super(key); this.key = key; this.vars = vars; }
}
const int = (v, min, max, field) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Bad('err.invalid', { f: field });
  return n;
};
const str = (v, min, max, field) => {
  const s = String(v ?? '').trim();
  if (s.length < min || s.length > max) throw new Bad('err.invalid', { f: field });
  return s;
};
const bool = (v) => v === true || v === 1 || v === '1' || v === 'on' || v === 'true';

function fail(req, res, e) {
  if (e instanceof Bad) return res.json({ error: e.key, message: req.ctx.t(e.key, e.vars) }, 400);
  throw e;
}

function ownBot(req) {
  const b = db.get('SELECT * FROM bots WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
  if (!b) throw new Bad('err.not_found');
  return b;
}
function ownServer(req, id) {
  const s = db.get('SELECT * FROM servers WHERE id = ? AND user_id = ?', Number(id), req.user.id);
  if (!s) throw new Bad('err.not_found');
  return s;
}

function parseServer(body) {
  let host = str(body.host, 1, 253, 'host').toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '');
  let port = body.port === undefined || body.port === '' ? 25565 : body.port;
  const m = host.match(/^([^:]+):(\d{1,5})$/);
  if (m) { host = m[1]; port = m[2]; }
  if (!validHost(host)) throw new Bad('err.invalid', { f: 'host' });
  const version = str(body.version || 'auto', 1, 20, 'version').toLowerCase();
  if (!VERSION_RE.test(version)) throw new Bad('err.invalid', { f: 'version' });
  return { name: str(body.name, 1, 40, 'name'), host, port: int(port, 1, 65535, 'port'), version };
}

function parseProxy(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  let u;
  try { u = new URL(s); } catch { throw new Bad('err.invalid', { f: 'proxy' }); }
  if (!['socks5:', 'socks4:'].includes(u.protocol) || !validHost(u.hostname) || !u.port) throw new Bad('err.invalid', { f: 'proxy' });
  return s.slice(0, 300);
}

function parseActions(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > 30) throw new Bad('err.invalid', { f: 'actions' });
  return list.map((a) => {
    const type = String(a && a.type);
    switch (type) {
      case 'chat': return { type, text: str(a.text, 1, 256, 'text') };
      case 'wait': return { type, ms: int(a.ms, 0, 3600000, 'ms') };
      case 'sneak': return { type, ms: int(a.ms, 100, 60000, 'ms') };
      case 'wait_window': return { type, ms: int(a.ms, 100, 60000, 'ms') };
      case 'hotbar': return { type, slot: int(a.slot, 1, 9, 'slot') };
      case 'look': return { type, yaw: int(a.yaw, -180, 180, 'yaw'), pitch: int(a.pitch, -90, 90, 'pitch') };
      case 'move':
        if (!['forward', 'back', 'left', 'right'].includes(a.dir)) throw new Bad('err.invalid', { f: 'dir' });
        return { type, dir: a.dir, ms: int(a.ms, 50, 30000, 'ms') };
      case 'click_slot': return { type, slot: int(a.slot, 0, 300, 'slot'), button: Number(a.button) === 1 ? 1 : 0 };
      case 'goto': return { type, x: int(a.x, -30000000, 30000000, 'x'), y: int(a.y, -64, 320, 'y'), z: int(a.z, -30000000, 30000000, 'z') };
      case 'jump': case 'swing': case 'attack': case 'use': case 'close_window': case 'home': return { type };
      default: throw new Bad('err.invalid', { f: 'action' });
    }
  });
}

function parseMacro(body, plan) {
  const trig = String(body.trig);
  if (!TRIGGERS.includes(trig)) throw new Bad('err.invalid', { f: 'trigger' });
  let trigValue = null;
  if (trig === 'interval') {
    const n = Number(body.trig_value);
    if (!Number.isInteger(n) || n < plan.minMacroInterval) throw new Bad('err.interval', { n: plan.minMacroInterval });
    trigValue = String(Math.min(n, 86400));
  } else if (trig === 'chat') {
    trigValue = str(body.trig_value, 1, 100, 'text');
  }
  return { name: str(body.name, 1, 40, 'name'), trig, trig_value: trigValue, actions: parseActions(body.actions), enabled: bool(body.enabled) ? 1 : 0 };
}

function macroRow(m) {
  let actions = [];
  try { actions = JSON.parse(m.actions); } catch { /* ignore */ }
  return { id: m.id, name: m.name, trig: m.trig, trig_value: m.trig_value, actions, enabled: Boolean(m.enabled) };
}

function state(user) {
  const plan = planOf(user);
  const bots = db.all(`SELECT b.*, s.name AS server_name, s.host AS server_host, s.port AS server_port
    FROM bots b LEFT JOIN servers s ON s.id = b.server_id WHERE b.user_id = ? ORDER BY b.id`, user.id);
  const allowed = new Set(bots.slice(0, plan.bots).map((b) => b.id));
  return {
    plan: { id: plan.id, bots: plan.bots, servers: plan.servers, macros: plan.macros },
    bots: bots.map((b) => ({
      ...publicBot(b), server: b.server_id ? { name: b.server_name, host: b.server_host, port: b.server_port } : null,
      locked: !allowed.has(b.id), ...manager.brief(b.id),
    })),
    servers: db.all('SELECT id, name, host, port, version FROM servers WHERE user_id = ? ORDER BY id', user.id),
  };
}

const CMD_TYPES = new Set(['chat', 'control', 'clearControls', 'lookBy', 'hotbar', 'swing', 'use', 'hold', 'drop', 'windowClick', 'closeWindow',
  'invMove', 'equip', 'unequip', 'eat', 'swapHands', 'dropHeld', 'dropOne', 'craftables', 'craft', 'sleep', 'wake', 'dismount', 'closeInv',
  'goto', 'follow', 'pathStop', 'goHome']);
const EQUIP_DEST = ['hand', 'off-hand', 'head', 'torso', 'legs', 'feet'];

module.exports = function api(app) {
  const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { fail(req, res, e); } };

  app.get('/api/state', requireUser, (req, res) => res.json(state(req.user)));

  // ---------- Canlı olaylar (SSE) ----------
  app.get('/api/events', requireUser, (req, res) => {
    sse.open(req, res);
    sse.send(res, 'hello', { ok: true });
    sse.subscribe(`user:${req.user.id}`, req, res);
  });

  app.get('/api/bots/:id/events', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    sse.open(req, res);
    sse.send(res, 'snapshot', manager.snapshot(b.id));
    sse.subscribe(`bot:${b.id}`, req, res);
  }));

  // ---------- Sunucular ----------
  app.post('/api/servers', requireUser, wrap((req, res) => {
    const plan = planOf(req.user);
    const n = db.get('SELECT COUNT(*) AS n FROM servers WHERE user_id = ?', req.user.id).n;
    if (n >= plan.servers) throw new Bad('err.limit_servers', { n: plan.servers });
    const s = parseServer(req.body);
    const r = db.run('INSERT INTO servers(user_id, name, host, port, version, created) VALUES(?,?,?,?,?,?)',
      req.user.id, s.name, s.host, s.port, s.version, Date.now());
    res.json({ ok: true, id: Number(r.lastInsertRowid) });
  }));

  app.post('/api/servers/:id', requireUser, wrap((req, res) => {
    const cur = ownServer(req, req.params.id);
    const s = parseServer(req.body);
    db.run('UPDATE servers SET name = ?, host = ?, port = ?, version = ? WHERE id = ?', s.name, s.host, s.port, s.version, cur.id);
    res.json({ ok: true });
  }));

  app.post('/api/servers/:id/delete', requireUser, wrap((req, res) => {
    const s = ownServer(req, req.params.id);
    const running = db.get('SELECT COUNT(*) AS n FROM bots WHERE server_id = ? AND enabled = 1', s.id).n;
    if (running) throw new Bad('err.running');
    db.run('DELETE FROM servers WHERE id = ?', s.id);
    res.json({ ok: true });
  }));

  // ---------- Botlar ----------
  app.post('/api/bots', requireUser, wrap((req, res) => {
    const plan = planOf(req.user);
    const n = db.get('SELECT COUNT(*) AS n FROM bots WHERE user_id = ?', req.user.id).n;
    if (n >= plan.bots) throw new Bad('err.limit_bots', { n: plan.bots });
    const auth = req.body.auth === 'microsoft' ? 'microsoft' : 'offline';
    const username = String(req.body.username || '').trim();
    if (auth === 'offline' ? !OFFLINE_NAME_RE.test(username) : !MS_NAME_RE.test(username)) throw new Bad('err.invalid', { f: 'username' });
    let serverId = null;
    if (req.body.server_id) serverId = ownServer(req, req.body.server_id).id;
    const r = db.run('INSERT INTO bots(user_id, server_id, auth, username, created) VALUES(?,?,?,?,?)', req.user.id, serverId, auth, username, Date.now());
    res.json({ ok: true, id: Number(r.lastInsertRowid) });
  }));

  // ---------- Toplu işlem ----------
  app.post('/api/bots/bulk', requireUser, wrap(async (req, res) => {
    const action = String(req.body.action || '');
    if (!['start', 'stop', 'restart'].includes(action)) throw new Bad('err.invalid', { f: 'action' });
    if (!bulkLimit(`bulk:${req.user.id}`)) return res.json({ error: 'err.rate_limited', message: req.ctx.t('err.rate_limited') }, 429);
    const own = db.all('SELECT id, enabled FROM bots WHERE user_id = ? ORDER BY id', req.user.id);
    const want = Array.isArray(req.body.ids) && req.body.ids.length ? new Set(req.body.ids.map(Number)) : null;
    const targets = own.filter((b) => !want || want.has(b.id));
    const results = [];
    for (const b of targets) {
      const running = manager.brief(b.id).status !== 'stopped' && manager.brief(b.id).status !== 'error';
      let r = { ok: true };
      if (action === 'stop') { if (running || b.enabled) manager.stop(b.id); else r = { skipped: true }; }
      else if (action === 'start') { r = running ? { skipped: true } : await manager.start(b.id, { manual: true }); }
      else r = await manager.restart(b.id);
      results.push({ id: b.id, ...(r.error ? { error: req.ctx.t(r.error.startsWith('err.') ? r.error : `err.${r.error}`, { n: r.n }) } : r) });
      if (action !== 'stop') await new Promise((ok) => setTimeout(ok, 150));
    }
    res.json({ ok: true, results });
  }));

  app.post('/api/bots/:id', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    const plan = planOf(req.user);
    const body = req.body;
    let serverId = b.server_id;
    if ('server_id' in body) {
      serverId = body.server_id ? ownServer(req, body.server_id).id : null;
      if (serverId !== b.server_id && b.enabled) throw new Bad('err.running');
    }
    let webhook = b.webhook;
    let events = b.webhook_events;
    if (plan.webhook && 'webhook' in body) {
      const w = String(body.webhook || '').trim();
      if (w && !WEBHOOK_RE.test(w)) throw new Bad('err.invalid', { f: 'webhook' });
      webhook = w || null;
      events = (Array.isArray(body.webhook_events) ? body.webhook_events : []).filter((e) => EVENTS.includes(e)).join(',');
    }
    let proxy = b.proxy;
    if (plan.proxy && 'proxy' in body) proxy = parseProxy(body.proxy);
    const label = 'label' in body ? String(body.label || '').trim().slice(0, 40) || null : b.label;
    const autoReconnect = 'auto_reconnect' in body ? (bool(body.auto_reconnect) ? 1 : 0) : b.auto_reconnect;
    const delay = 'reconnect_delay' in body ? int(body.reconnect_delay, 5, 600, 'delay') : b.reconnect_delay;
    const antiAfk = 'anti_afk' in body ? (bool(body.anti_afk) ? 1 : 0) : b.anti_afk;
    let autoEat = b.auto_eat;
    let eatThreshold = b.eat_threshold;
    if (plan.inventory) {
      if ('auto_eat' in body) autoEat = bool(body.auto_eat) ? 1 : 0;
      if ('eat_threshold' in body) eatThreshold = int(body.eat_threshold, 1, 19, 'eat_threshold');
    } else if ('auto_eat' in body && bool(body.auto_eat)) throw new Bad('err.feature');
    let autoFish = b.auto_fish;
    let autoAttack = b.auto_attack;
    let attackMode = b.attack_mode;
    let attackInterval = b.attack_interval;
    if (plan.hold) {
      if ('auto_attack' in body) autoAttack = bool(body.auto_attack) ? 1 : 0;
      if ('attack_mode' in body) attackMode = body.attack_mode === 'mobs' ? 'mobs' : 'hostile';
      if ('attack_interval' in body) attackInterval = int(body.attack_interval, 250, 5000, 'attack_interval');
      if ('auto_fish' in body) autoFish = bool(body.auto_fish) ? 1 : 0;
    } else if (('auto_attack' in body && bool(body.auto_attack)) || ('auto_fish' in body && bool(body.auto_fish))) throw new Bad('err.feature');
    let returnHome = b.return_home;
    if ('return_home' in body) {
      if (bool(body.return_home) && !plan.movement) throw new Bad('err.feature');
      returnHome = bool(body.return_home) ? 1 : 0;
    }

    db.run(`UPDATE bots SET server_id = ?, label = ?, auto_reconnect = ?, reconnect_delay = ?, anti_afk = ?,
      webhook = ?, webhook_events = ?, proxy = ?, auto_eat = ?, eat_threshold = ?, auto_attack = ?, attack_mode = ?, attack_interval = ?, auto_fish = ?,
      return_home = ? WHERE id = ?`, serverId, label, autoReconnect, delay, antiAfk, webhook, events, proxy,
    autoEat, eatThreshold, autoAttack, attackMode, attackInterval, autoFish, returnHome, b.id);
    manager.refresh(b.id);
    res.json({ ok: true, bot: publicBot(db.get('SELECT * FROM bots WHERE id = ?', b.id)) });
  }));

  app.post('/api/bots/:id/delete', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    manager.remove(b.id);
    db.run('DELETE FROM bots WHERE id = ?', b.id);
    stats.forgetBot(b.id);
    res.json({ ok: true });
  }));

  app.post('/api/bots/:id/start', requireUser, wrap(async (req, res) => {
    const b = ownBot(req);
    const r = await manager.start(b.id, { manual: true });
    if (r.error) {
      const key = r.error.startsWith('err.') ? r.error : `err.${r.error}`;
      return res.json({ error: key, message: req.ctx.t(key, { n: r.n }) }, 400);
    }
    res.json({ ok: true });
  }));

  app.post('/api/bots/:id/stop', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    manager.stop(b.id);
    res.json({ ok: true });
  }));

  app.post('/api/bots/:id/relogin', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    if (b.enabled) throw new Bad('err.running');
    manager.clearMsa(b.id);
    db.run('UPDATE bots SET mc_name = NULL WHERE id = ?', b.id);
    res.json({ ok: true });
  }));

  app.post('/api/bots/:id/cmd', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    const plan = planOf(req.user);
    const m = req.body || {};
    if (!CMD_TYPES.has(m.type)) throw new Bad('err.invalid', { f: 'type' });
    if (!cmdLimit(`b:${b.id}`)) return res.json({ error: 'err.rate_limited', message: req.ctx.t('err.rate_limited') }, 429);
    if (['control', 'lookBy', 'goto', 'follow', 'goHome'].includes(m.type) && !plan.movement) throw new Bad('err.feature');
    if (['hotbar', 'drop', 'invMove', 'equip', 'unequip', 'eat', 'swapHands', 'dropHeld', 'dropOne', 'craftables', 'craft', 'closeInv'].includes(m.type) && !plan.inventory) throw new Bad('err.feature');
    if (m.type === 'hold' && !plan.hold) throw new Bad('err.feature');
    let msg;
    switch (m.type) {
      case 'chat':
        if (!chatLimit(`c:${b.id}`)) return res.json({ error: 'err.rate_limited', message: req.ctx.t('err.rate_limited') }, 429);
        msg = { type: 'chat', text: str(m.text, 1, 256, 'text') };
        break;
      case 'control': msg = { type: 'control', key: String(m.key), state: Boolean(m.state) }; break;
      case 'lookBy': msg = { type: 'lookBy', dyaw: int(m.dyaw, -180, 180, 'yaw'), dpitch: int(m.dpitch, -90, 90, 'pitch') }; break;
      case 'hotbar': msg = { type: 'hotbar', slot: int(m.slot, 0, 8, 'slot') }; break;
      case 'drop': msg = { type: 'drop', slot: int(m.slot, 0, 45, 'slot') }; break;
      case 'hold': msg = { type: 'hold', button: m.button === 'right' ? 'right' : 'left', state: Boolean(m.state) }; break;
      case 'windowClick': {
        const slot = Number(m.slot) === -999 ? -999 : int(m.slot, 0, 300, 'slot');
        msg = { type: 'windowClick', slot, button: Number(m.button) === 1 ? 1 : 0, mode: Number(m.mode) === 1 ? 1 : 0 };
        break;
      }
      case 'dropOne': msg = { type: 'dropOne', slot: int(m.slot, 0, 45, 'slot') }; break;
      case 'goto': msg = { type: 'goto', x: int(m.x, -30000000, 30000000, 'x'), y: int(m.y, -64, 320, 'y'), z: int(m.z, -30000000, 30000000, 'z') }; break;
      case 'follow':
        if (!/^[A-Za-z0-9_]{1,16}$/.test(String(m.name || ''))) throw new Bad('err.invalid', { f: 'name' });
        msg = { type: 'follow', name: m.name };
        break;
      case 'dropHeld': msg = { type: 'dropHeld', all: Boolean(m.all) }; break;
      case 'craft':
        if (!/^[a-z0-9_]{1,64}$/.test(String(m.name || ''))) throw new Bad('err.invalid', { f: 'name' });
        msg = { type: 'craft', name: m.name, count: int(m.count || 1, 1, 64, 'count'), all: Boolean(m.all) };
        break;
      case 'invMove': msg = { type: 'invMove', from: int(m.from, 5, 45, 'slot'), to: int(m.to, 5, 45, 'slot') }; break;
      case 'equip':
        if (!EQUIP_DEST.includes(m.dest)) throw new Bad('err.invalid', { f: 'dest' });
        msg = { type: 'equip', slot: int(m.slot, 0, 45, 'slot'), dest: m.dest };
        break;
      case 'unequip':
        if (!EQUIP_DEST.includes(m.dest)) throw new Bad('err.invalid', { f: 'dest' });
        msg = { type: 'unequip', dest: m.dest };
        break;
      default: msg = { type: m.type };
    }
    if (!manager.command(b.id, msg)) throw new Bad('err.not_online');
    if (msg.type === 'chat') manager.log(manager.runtime(b.id), `> ${msg.text}`, 'self');
    res.json({ ok: true });
  }));

  // ---------- Canlı görüntü ----------
  app.post('/api/bots/:id/viewer', requireUser, wrap(async (req, res) => {
    const b = ownBot(req);
    if (!planOf(req.user).viewer) throw new Bad('err.feature');
    if (!viewerLimit(`v:${req.user.id}`)) return res.json({ error: 'err.rate_limited', message: req.ctx.t('err.rate_limited') }, 429);
    const r = await manager.startViewer(b.id);
    if (r.error) {
      const key = `err.${r.error === 'port_in_use' ? 'viewer_error' : r.error}`;
      if (r.message) console.warn(`[viewer ${b.id}]`, r.message);
      const detail = r.message && req.user.role === 'admin' ? ` (${r.message.slice(0, 200)})` : '';
      return res.json({ error: key, message: req.ctx.t(key) + detail }, 400);
    }
    res.json({ ok: true, url: `/viewer/${b.id}/`, version: r.version || null, assets: r.assets || null });
  }));

  // ---------- Makrolar ----------
  app.get('/api/bots/:id/macros', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    res.json({ macros: db.all('SELECT * FROM macros WHERE bot_id = ? ORDER BY id', b.id).map(macroRow) });
  }));

  app.post('/api/bots/:id/macros', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    const plan = planOf(req.user);
    const n = db.get('SELECT COUNT(*) AS n FROM macros WHERE bot_id = ?', b.id).n;
    if (n >= plan.macros) throw new Bad('err.limit_macros', { n: plan.macros });
    const m = parseMacro(req.body, plan);
    db.run('INSERT INTO macros(bot_id, name, trig, trig_value, actions, enabled, created) VALUES(?,?,?,?,?,?,?)',
      b.id, m.name, m.trig, m.trig_value, JSON.stringify(m.actions), m.enabled, Date.now());
    manager.refresh(b.id);
    res.json({ ok: true });
  }));

  const ownMacro = (req) => {
    const m = db.get('SELECT m.* FROM macros m JOIN bots b ON b.id = m.bot_id WHERE m.id = ? AND b.user_id = ?', Number(req.params.id), req.user.id);
    if (!m) throw new Bad('err.not_found');
    return m;
  };

  app.post('/api/macros/:id', requireUser, wrap((req, res) => {
    const cur = ownMacro(req);
    const m = parseMacro(req.body, planOf(req.user));
    db.run('UPDATE macros SET name = ?, trig = ?, trig_value = ?, actions = ?, enabled = ? WHERE id = ?',
      m.name, m.trig, m.trig_value, JSON.stringify(m.actions), m.enabled, cur.id);
    manager.refresh(cur.bot_id);
    res.json({ ok: true });
  }));

  app.post('/api/macros/:id/delete', requireUser, wrap((req, res) => {
    const m = ownMacro(req);
    db.run('DELETE FROM macros WHERE id = ?', m.id);
    manager.refresh(m.bot_id);
    res.json({ ok: true });
  }));

  app.post('/api/macros/:id/run', requireUser, wrap((req, res) => {
    const m = ownMacro(req);
    if (!manager.command(m.bot_id, { type: 'runMacro', id: m.id, macro: macroRow(m) })) throw new Bad('err.not_online');
    res.json({ ok: true });
  }));

  // ---------- İstatistik ----------
  app.get('/api/bots/:id/stats', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    res.json({ ok: true, ...stats.botStats(b, 14) });
  }));

  // ---------- AFK noktası ----------
  app.post('/api/bots/:id/home', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    const plan = planOf(req.user);
    if (!plan.movement) throw new Bad('err.feature');
    if (req.body.action === 'clear') {
      db.run('UPDATE bots SET home_x = NULL, home_y = NULL, home_z = NULL, home_dim = NULL, return_home = 0 WHERE id = ?', b.id);
    } else {
      let x;
      let y;
      let z;
      let dim = null;
      if (req.body.x !== undefined && req.body.x !== '') {
        x = int(req.body.x, -30000000, 30000000, 'x'); y = int(req.body.y, -64, 320, 'y'); z = int(req.body.z, -30000000, 30000000, 'z');
      } else {
        const st = manager.snapshot(b.id).stats;
        if (!st || !st.pos) throw new Bad('err.not_online');
        x = Math.floor(st.pos.x); y = Math.floor(st.pos.y); z = Math.floor(st.pos.z);
        dim = /^[a-z0-9_:./-]{1,40}$/.test(String(st.dim || '')) ? st.dim : null;
      }
      db.run('UPDATE bots SET home_x = ?, home_y = ?, home_z = ?, home_dim = ? WHERE id = ?', x, y, z, dim, b.id);
    }
    manager.refresh(b.id);
    res.json({ ok: true, bot: publicBot(db.get('SELECT * FROM bots WHERE id = ?', b.id)) });
  }));

  // ---------- Zamanlayıcı ----------
  const schedRow = (s) => ({ id: s.id, days: s.days, start_at: s.start_at, stop_at: s.stop_at, enabled: Boolean(s.enabled) });
  function parseSchedule(body) {
    const days = int(body.days, 1, 127, 'days');
    const startAt = body.start_at ? String(body.start_at) : null;
    const stopAt = body.stop_at ? String(body.stop_at) : null;
    if (startAt && !HM_RE.test(startAt)) throw new Bad('err.invalid', { f: 'start' });
    if (stopAt && !HM_RE.test(stopAt)) throw new Bad('err.invalid', { f: 'stop' });
    if (!startAt && !stopAt) throw new Bad('err.sched_empty');
    if (startAt && startAt === stopAt) throw new Bad('err.sched_same');
    return { days, start_at: startAt, stop_at: stopAt, enabled: 'enabled' in body ? (bool(body.enabled) ? 1 : 0) : 1 };
  }
  function ownSchedule(req) {
    const s = db.get('SELECT s.* FROM bot_schedules s JOIN bots b ON b.id = s.bot_id WHERE s.id = ? AND b.user_id = ?', Number(req.params.id), req.user.id);
    if (!s) throw new Bad('err.not_found');
    return s;
  }
  app.get('/api/bots/:id/schedules', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    res.json({ ok: true, tz: stats.TZ, schedules: db.all('SELECT * FROM bot_schedules WHERE bot_id = ? ORDER BY id', b.id).map(schedRow) });
  }));
  app.post('/api/bots/:id/schedules', requireUser, wrap((req, res) => {
    const b = ownBot(req);
    if (!planOf(req.user).scheduler) throw new Bad('err.feature');
    if (db.get('SELECT COUNT(*) AS n FROM bot_schedules WHERE bot_id = ?', b.id).n >= MAX_SCHEDULES) throw new Bad('err.sched_limit', { n: MAX_SCHEDULES });
    const p = parseSchedule(req.body);
    db.run('INSERT INTO bot_schedules (bot_id, days, start_at, stop_at, enabled, created) VALUES (?, ?, ?, ?, ?, ?)', b.id, p.days, p.start_at, p.stop_at, p.enabled, Date.now());
    res.json({ ok: true });
  }));
  app.post('/api/schedules/:id', requireUser, wrap((req, res) => {
    const s = ownSchedule(req);
    if (!planOf(req.user).scheduler) throw new Bad('err.feature');
    const p = parseSchedule({ days: s.days, start_at: s.start_at, stop_at: s.stop_at, enabled: s.enabled, ...req.body });
    db.run('UPDATE bot_schedules SET days = ?, start_at = ?, stop_at = ?, enabled = ?, last_fired = NULL WHERE id = ?', p.days, p.start_at, p.stop_at, p.enabled, s.id);
    res.json({ ok: true });
  }));
  app.post('/api/schedules/:id/delete', requireUser, wrap((req, res) => {
    const s = ownSchedule(req);
    db.run('DELETE FROM bot_schedules WHERE id = ?', s.id);
    res.json({ ok: true });
  }));
};
