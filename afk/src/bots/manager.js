'use strict';
const { fork } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('../db');
const config = require('../config');
const { planOf, maxBots } = require('../plans');
const sse = require('../lib/sse');
const mcAssets = require('../lib/mcAssets');
const stats = require('../lib/stats');

const WORKER = path.join(__dirname, 'worker.js');
const LOG_MAX = 400;
const WEBHOOK_RE = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

function availableMem() {
  try {
    const m = fs.readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)\s+kB/);
    if (m) return Number(m[1]) * 1024;
  } catch { /* not linux */ }
  return os.freemem();
}

function featuresOf(plan) {
  return {
    movement: plan.movement, inventory: plan.inventory, hold: plan.hold,
    webhook: plan.webhook, proxy: plan.proxy, viewer: plan.viewer, minMacroInterval: plan.minMacroInterval,
  };
}

function loadMacros(botId, plan) {
  return db.all('SELECT id, name, trig, trig_value, actions, enabled FROM macros WHERE bot_id = ? ORDER BY id', botId)
    .slice(0, plan.macros)
    .map((m) => {
      let actions = [];
      try { actions = JSON.parse(m.actions); } catch { /* ignore */ }
      return { id: m.id, name: m.name, trig: m.trig, trig_value: m.trig_value, actions, enabled: Boolean(m.enabled) };
    });
}

/** Planın izin verdiği bot id'leri (en eski N bot). Plan düşürülünce fazlası çalışmaz. */
function botSettings(bot) {
  return {
    autoEat: Boolean(bot.auto_eat), eatThreshold: bot.eat_threshold || 14,
    autoAttack: Boolean(bot.auto_attack), attackMode: bot.attack_mode || 'hostile', attackInterval: bot.attack_interval || 650,
    autoFish: Boolean(bot.auto_fish),
    home: Number.isFinite(bot.home_x) && bot.home_x !== null ? { x: bot.home_x, y: bot.home_y, z: bot.home_z, dim: bot.home_dim || null } : null,
    returnHome: Boolean(bot.return_home),
  };
}

// Zamanlayıcı için yerel saat (TIMEZONE, varsayılan Europe/Istanbul)
const DOW = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
let partsFmt;
try {
  partsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: stats.TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
} catch {
  partsFmt = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
}
function localParts(t) {
  const p = {};
  for (const x of partsFmt.formatToParts(new Date(t))) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, dow: DOW[p.weekday] ?? 0 };
}

function allowedBotIds(userId, plan) {
  return new Set(db.all('SELECT id FROM bots WHERE user_id = ? ORDER BY id LIMIT ?', userId, plan.bots).map((r) => r.id));
}

// ---------- Discord webhook ----------
const hookQueue = [];
let hookBusy = false;
function queueWebhook(url, title, description, color) {
  if (!url || !WEBHOOK_RE.test(url)) return;
  if (hookQueue.length > 500) return;
  hookQueue.push({ url, body: { username: config.BRAND, embeds: [{ title, description: String(description || '').slice(0, 1500), color, timestamp: new Date().toISOString() }] } });
  pumpWebhooks();
}
async function pumpWebhooks() {
  if (hookBusy) return;
  hookBusy = true;
  while (hookQueue.length) {
    const h = hookQueue.shift();
    try {
      await fetch(h.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(h.body), signal: AbortSignal.timeout(8000) });
    } catch { /* ignore */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  hookBusy = false;
}

class BotManager {
  constructor() {
    this.rt = new Map();
    this.shuttingDown = false;
    this.viewerPorts = new Set();
    this.tickTimer = setInterval(() => this.tick(), 60 * 1000);
    this.tickTimer.unref();
    this.sampleTimer = setInterval(() => this.sampleTick(), 60 * 1000);
    this.sampleTimer.unref();
    this.schedTimer = setInterval(() => this.runSchedules().catch((e) => console.error('[scheduler]', e)), 20 * 1000);
    this.schedTimer.unref();
  }

  runtime(id) {
    let r = this.rt.get(id);
    if (!r) {
      r = {
        id, userId: null, status: 'stopped', child: null, logs: [], stats: null, inventory: [], players: [],
        window: null, msa: null, since: null, attempts: 0, timer: null, lastError: null, nextRetry: null,
        onlineAt: null, lastEnd: null, stopping: false, hook: null, name: null,
      };
      this.rt.set(id, r);
    }
    return r;
  }

  snapshot(id) {
    const r = this.rt.get(id);
    if (!r) return { id, status: 'stopped', logs: [], stats: null, inventory: [], players: [], window: null, msa: null, mc: null, hud: {} };
    return {
      id, status: r.status, since: r.since, lastError: r.lastError, nextRetry: r.nextRetry, msa: r.msa,
      stats: r.stats, inventory: r.inventory, cursor: r.cursor || null, players: r.players, window: r.window, logs: r.logs,
      mc: r.mc || null, hud: r.hud || {},
    };
  }

  brief(id) {
    const r = this.rt.get(id);
    if (!r) return { id, status: 'stopped', since: null, lastError: null, nextRetry: null };
    return { id, status: r.status, since: r.since, lastError: r.lastError, nextRetry: r.nextRetry };
  }

  runningCount() {
    let n = 0;
    for (const r of this.rt.values()) if (r.child) n++;
    return n;
  }

  onlineCount() {
    let n = 0;
    for (const r of this.rt.values()) if (r.status === 'online') n++;
    return n;
  }

  setStatus(r, status, extra = {}) {
    r.status = status;
    Object.assign(r, extra);
    const payload = { id: r.id, status, since: r.since, lastError: r.lastError, nextRetry: r.nextRetry };
    sse.publish(`bot:${r.id}`, 'status', payload);
    if (r.userId) sse.publish(`user:${r.userId}`, 'status', payload);
    sse.publish('admin', 'status', payload);
  }

  pushLogs(r, lines) {
    r.logs.push(...lines);
    if (r.logs.length > LOG_MAX) r.logs.splice(0, r.logs.length - LOG_MAX);
    sse.publish(`bot:${r.id}`, 'log', lines);
  }

  log(r, text, level = 'info') {
    this.pushLogs(r, [{ t: Date.now(), level, text }]);
  }

  async start(id, { manual = false, source = null } = {}) {
    const bot = db.get('SELECT * FROM bots WHERE id = ?', id);
    if (!bot) return { error: 'not_found' };
    const user = db.get('SELECT * FROM users WHERE id = ?', bot.user_id);
    if (!user || user.banned) return { error: 'banned' };
    const server = bot.server_id ? db.get('SELECT * FROM servers WHERE id = ?', bot.server_id) : null;
    if (!server) return { error: 'no_server' };
    const plan = planOf(user);
    if (!allowedBotIds(user.id, plan).has(bot.id)) return { error: 'limit_bots', n: plan.bots };

    const r = this.runtime(id);
    r.userId = user.id;
    if (r.timer) { clearTimeout(r.timer); r.timer = null; }
    r.nextRetry = null;
    if (manual) r.attempts = 0;
    if (r.child) return { ok: true };

    if (this.runningCount() >= maxBots() || availableMem() < config.MIN_FREE_MEMORY_MB * 1024 * 1024) {
      return { error: 'capacity' };
    }

    if (manual || !bot.enabled || !bot.started) db.run('UPDATE bots SET enabled = 1, started = ? WHERE id = ?', Date.now(), id);
    else db.run('UPDATE bots SET enabled = 1 WHERE id = ?', id);

    this.spawn(r, bot, server, plan);
    if (manual) stats.event(id, 'start', source === 'schedule' ? 'schedule' : 'manual');
    return { ok: true };
  }

  spawn(r, bot, server, plan) {
    const child = fork(WORKER, [], {
      execArgv: [`--max-old-space-size=${config.BOT_MEMORY_MB}`],
      env: { PATH: process.env.PATH, NODE_ENV: process.env.NODE_ENV || 'production', HOME: process.env.HOME || os.homedir() },
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
    let errBytes = 0;
    child.stderr.on('data', (d) => {
      if (errBytes > 4000) return;
      errBytes += d.length;
      console.error(`[bot ${bot.id}]`, d.toString().trim().slice(0, 1000));
    });

    Object.assign(r, {
      child, stopping: false, stats: null, window: null, msa: null, inventory: [], players: [], lastEnd: null, onlineAt: null,
      hook: plan.webhook && bot.webhook ? { url: bot.webhook, events: String(bot.webhook_events || '').split(',') } : null,
      name: bot.mc_name || bot.username, host: server.host + (server.port !== 25565 ? ':' + server.port : ''), accAt: 0,
    });
    this.setStatus(r, 'starting', { since: Date.now(), lastError: null, nextRetry: null });
    sse.publish(`bot:${r.id}`, 'reset', {});

    child.on('message', (m) => this.onMessage(r, m));
    child.on('exit', (code, signal) => this.onExit(r, child, code, signal));
    child.on('error', (e) => console.error(`[bot ${bot.id}] process error`, e.message));

    child.send({
      type: 'start',
      config: {
        id: bot.id,
        host: server.host,
        port: server.port,
        version: server.version,
        auth: bot.auth,
        username: bot.auth === 'microsoft' ? `hafk_${bot.id}` : bot.username,
        profilesFolder: path.join(config.DATA_DIR, 'msa', String(bot.id)),
        proxy: plan.proxy && bot.proxy ? bot.proxy : null,
        antiAfk: Boolean(bot.anti_afk),
        macros: loadMacros(bot.id, plan),
        allowPrivate: config.ALLOW_PRIVATE_HOSTS,
        features: featuresOf(plan),
        ...botSettings(bot),
      },
    });
  }

  onMessage(r, m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'log':
        this.log(r, m.text, m.level);
        break;
      case 'chat': {
        const now = Date.now();
        this.pushLogs(r, (m.lines || []).slice(0, 200).map((text) => ({ t: now, level: 'chat', text: String(text) })));
        break;
      }
      case 'status':
        if (m.status === 'online') {
          r.onlineAt = Date.now();
          r.accAt = r.onlineAt;
          r.msa = null;
          stats.event(r.id, 'connect', r.host);
          this.setStatus(r, 'online', { since: Date.now(), lastError: null });
          if (r.hook && r.hook.events.includes('connect')) queueWebhook(r.hook.url, `✅ ${r.name}`, 'Sunucuya bağlandı / Connected', 0x22c55e);
        }
        break;
      case 'identity':
        if (m.version) r.mc = { version: m.version, assets: m.assets || mcAssets.assetsFor(m.version) };
        if (m.name) {
          r.name = m.name;
          db.run('UPDATE bots SET mc_name = ? WHERE id = ? AND (mc_name IS NULL OR mc_name != ?)', m.name, r.id, m.name);
          sse.publish(`bot:${r.id}`, 'identity', { name: m.name, mc: r.mc || null });
        }
        break;
      case 'msa':
        r.msa = m.code ? { code: m.code, uri: m.uri, expires: m.expires } : null;
        sse.publish(`bot:${r.id}`, 'msa', r.msa);
        if (m.code) this.setStatus(r, 'auth');
        else if (r.status === 'auth') this.setStatus(r, 'starting');
        break;
      case 'stats':
        delete m.type;
        r.stats = m;
        sse.publish(`bot:${r.id}`, 'stats', m);
        break;
      case 'inventory':
        r.inventory = m.items || [];
        sse.publish(`bot:${r.id}`, 'inventory', r.inventory);
        if (JSON.stringify(r.cursor || null) !== JSON.stringify(m.cursor || null)) {
          r.cursor = m.cursor || null;
          sse.publish(`bot:${r.id}`, 'cursor', r.cursor);
        }
        break;
      case 'players':
        r.players = m.players || [];
        sse.publish(`bot:${r.id}`, 'players', r.players);
        break;
      case 'window':
        r.window = m.window || null;
        sse.publish(`bot:${r.id}`, 'window', r.window);
        break;
      case 'event':
        if (m.name === 'death') stats.event(r.id, 'death');
        if (m.name === 'death' && r.hook && r.hook.events.includes('death')) queueWebhook(r.hook.url, `💀 ${r.name}`, 'Bot öldü / Bot died', 0xf59e0b);
        break;
      case 'ended':
        r.lastEnd = m;
        break;
      case 'hud': {
        delete m.type;
        r.hud = r.hud || {};
        if (m.kind === 'scoreboard') r.hud.scoreboard = m.data;
        else if (m.kind === 'tab') r.hud.tab = m.data;
        else if (m.kind === 'bossbars') r.hud.bossbars = m.bars;
        sse.publish(`bot:${r.id}`, 'hud', m);
        break;
      }
      case 'craftables':
        sse.publish(`bot:${r.id}`, 'craftables', { items: m.items || [], table: Boolean(m.table) });
        break;
      case 'viewer':
        if (!r.viewer) break;
        if (m.state === 'ready') {
          if (m.port && m.port !== r.viewer.port) {
            this.viewerPorts.delete(r.viewer.port);
            r.viewer.port = m.port;
            this.viewerPorts.add(m.port);
          }
          r.viewer.state = 'ready';
          r.viewer.info = { version: m.version || null, assets: m.assets || null };
          if (!r.mc && m.version) r.mc = { version: m.version, assets: m.assets || mcAssets.assetsFor(m.version) };
          if (r.viewer.resolve) r.viewer.resolve({ ok: true, ...r.viewer.info });
        } else if (m.state === 'error') {
          const inUse = m.code === 'EADDRINUSE';
          if (r.viewer.resolve) r.viewer.resolve({ error: inUse ? 'port_in_use' : 'viewer_error', message: m.error });
          if (!inUse) this.freeViewer(r); else r.viewer = null; // meşgul portu havuzda tut
        } else if (m.state === 'closed') {
          this.freeViewer(r);
        }
        break;
      default:
        break;
    }
  }

  onExit(r, child, code, signal) {
    if (r.child !== child) return;
    const end = r.lastEnd || { reason: 'crash', error: `Bot process kapandı (${code ?? signal})` };
    const wasOnline = r.status === 'online';
    const wasAuth = r.status === 'auth';
    if (wasOnline) stats.accrue(r);
    r.onlineAt = null;
    Object.assign(r, { child: null, stats: null, window: null, players: [], msa: null, hud: {} });
    this.freeViewer(r);
    sse.publish(`bot:${r.id}`, 'window', null);
    sse.publish(`bot:${r.id}`, 'msa', null);
    const msg = end.kick || end.error || end.reason || 'disconnected';

    if (wasOnline && !end.stopped && !r.stopping) {
      this.log(r, `Bağlantı kesildi: ${msg}`, 'error');
      stats.event(r.id, 'disconnect', msg);
      if (r.hook && r.hook.events.includes('disconnect')) queueWebhook(r.hook.url, `⛔ ${r.name}`, msg, 0xef4444);
    }
    if (this.shuttingDown) return;

    const bot = db.get('SELECT * FROM bots WHERE id = ?', r.id);
    if (!bot || !bot.enabled || r.stopping || end.stopped) {
      this.setStatus(r, 'stopped', { lastError: null, nextRetry: null });
      return;
    }
    const disable = (status, err) => {
      db.run('UPDATE bots SET enabled = 0 WHERE id = ?', r.id);
      if (status === 'error') stats.event(r.id, 'error', err);
      this.setStatus(r, status, { lastError: err, nextRetry: null });
    };
    if (end.fatal) return disable('error', msg);
    if (/\b(banned|yasakland)/i.test(end.kick || '')) return disable('error', msg);
    if (wasAuth || (bot.auth === 'microsoft' && /auth|token|msa|xbox|profile/i.test(end.error || ''))) {
      if (!end.spawned) return disable('error', msg);
    }
    if (!bot.auto_reconnect) return disable('stopped', msg);

    if (r.onlineAt && Date.now() - r.onlineAt > 120 * 1000) r.attempts = 0;
    r.attempts++;
    const delay = Math.min(Math.max(bot.reconnect_delay, 5) * 1000 * Math.min(r.attempts, 10), 10 * 60 * 1000);
    this.setStatus(r, 'reconnecting', { lastError: msg, nextRetry: Date.now() + delay });
    this.log(r, `${Math.round(delay / 1000)} sn sonra yeniden bağlanılacak (deneme ${r.attempts}).`, 'warn');
    r.timer = setTimeout(async () => {
      r.timer = null;
      const res = await this.start(r.id);
      if (res.error === 'capacity') {
        this.log(r, 'Kapasite dolu, 60 sn sonra tekrar denenecek.', 'warn');
        r.timer = setTimeout(() => this.start(r.id), 60 * 1000);
      } else if (res.error) {
        disable('error', res.error);
      }
    }, delay);
  }

  stop(id, reason, source) {
    db.run('UPDATE bots SET enabled = 0 WHERE id = ?', id);
    const r = this.rt.get(id);
    if (!r) return;
    if (r.child || r.timer) stats.event(id, 'stop', source === 'schedule' ? 'schedule' : reason || 'manual');
    if (r.timer) { clearTimeout(r.timer); r.timer = null; }
    r.nextRetry = null;
    if (reason) this.log(r, reason, 'warn');
    if (r.child) {
      r.stopping = true;
      const c = r.child;
      try { c.send({ type: 'stop' }); } catch { /* ignore */ }
      setTimeout(() => { if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL'); }, 5000);
    } else {
      this.setStatus(r, 'stopped', { lastError: null });
    }
  }

  // ---------- Canlı görüntü (viewer) ----------
  allocViewerPort() {
    for (let p = config.VIEWER_PORT_BASE; p < config.VIEWER_PORT_BASE + 2000; p++) {
      if (!this.viewerPorts.has(p)) { this.viewerPorts.add(p); return p; }
    }
    return null;
  }

  freeViewer(r) {
    if (!r.viewer) return;
    if (r.viewer.resolve) r.viewer.resolve({ error: 'viewer_closed' });
    this.viewerPorts.delete(r.viewer.port);
    r.viewer = null;
  }

  viewerPort(id) {
    const r = this.rt.get(id);
    return r && r.viewer && r.viewer.state === 'ready' ? r.viewer.port : null;
  }

  async startViewer(id) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = this.rt.get(id);
      if (!r || !r.child || r.status !== 'online') return { error: 'not_online' };
      if (r.viewer && r.viewer.state === 'ready') return { ok: true, ...(r.viewer.info || {}) };
      if (r.viewer && r.viewer.pending) return r.viewer.pending;
      const port = this.allocViewerPort();
      if (!port) return { error: 'capacity' };
      const v = { port, state: 'starting' };
      v.pending = new Promise((resolve) => {
        v.resolve = (x) => { v.resolve = null; v.pending = null; resolve(x); };
        setTimeout(() => v.resolve && v.resolve({ error: 'viewer_timeout' }), 20000);
      });
      r.viewer = v;
      try {
        r.child.send({ type: 'viewer', action: 'start', port, prefix: `/viewer/${id}`, viewDistance: config.VIEWER_DISTANCE });
      } catch {
        this.freeViewer(r);
        return { error: 'not_online' };
      }
      const res = await v.pending;
      if (res.error === 'port_in_use') continue;
      if (res.error && r.viewer === v) this.freeViewer(r);
      return res;
    }
    return { error: 'viewer_error' };
  }

  command(id, msg) {
    const r = this.rt.get(id);
    if (!r || !r.child || r.status !== 'online') return false;
    try { r.child.send(msg); return true; } catch { return false; }
  }

  /** Ayar/makro/plan değişince çalışan worker'ı güncelle. */
  refresh(id) {
    const r = this.rt.get(id);
    if (!r || !r.child) return;
    const bot = db.get('SELECT * FROM bots WHERE id = ?', id);
    if (!bot) return;
    const user = db.get('SELECT * FROM users WHERE id = ?', bot.user_id);
    const plan = planOf(user);
    r.hook = plan.webhook && bot.webhook ? { url: bot.webhook, events: String(bot.webhook_events || '').split(',') } : null;
    try {
      r.child.send({ type: 'features', features: featuresOf(plan) });
      r.child.send({ type: 'antiAfk', enabled: Boolean(bot.anti_afk) });
      r.child.send({ type: 'macros', macros: loadMacros(id, plan) });
      r.child.send({ type: 'settings', settings: botSettings(bot) });
    } catch { /* ignore */ }
  }

  refreshUser(userId) {
    for (const b of db.all('SELECT id FROM bots WHERE user_id = ?', userId)) this.refresh(b.id);
    this.enforceUser(userId);
  }

  remove(id) {
    this.stop(id);
    const r = this.rt.get(id);
    if (r && !r.child) this.rt.delete(id);
    else if (r) setTimeout(() => this.rt.delete(id), 6000);
    fs.rm(path.join(config.DATA_DIR, 'msa', String(id)), { recursive: true, force: true }, () => {});
  }

  clearMsa(id) {
    fs.rmSync(path.join(config.DATA_DIR, 'msa', String(id)), { recursive: true, force: true });
  }

  /** Plan limitini aşan ya da süresi dolan ücretsiz botları durdur. */
  enforceUser(userId) {
    const user = db.get('SELECT * FROM users WHERE id = ?', userId);
    if (!user) return;
    const plan = planOf(user);
    const allowed = allowedBotIds(userId, plan);
    for (const b of db.all('SELECT id, started FROM bots WHERE user_id = ? AND enabled = 1', userId)) {
      if (user.banned) this.stop(b.id, 'Hesap askıya alındı.');
      else if (!allowed.has(b.id)) this.stop(b.id, 'Plan limiti aşıldı, bot durduruldu.');
      else if (plan.sessionHours > 0 && b.started && Date.now() - b.started > plan.sessionHours * 3600 * 1000) {
        this.stop(b.id, `Ücretsiz plan oturum süresi (${plan.sessionHours} saat) doldu. Panelden tekrar başlatabilirsin.`);
      }
    }
  }

  /** Durdur, process kapanınca yeniden başlat. */
  async restart(id) {
    const r = this.rt.get(id);
    if (r && r.child) {
      this.stop(id, 'Yeniden başlatılıyor…');
      const until = Date.now() + 7000;
      while (r.child && Date.now() < until) await new Promise((res) => setTimeout(res, 150));
    }
    return this.start(id, { manual: true });
  }

  /** Dakikalık istatistik örneği (çevrim içi süre, ping, can…) */
  sampleTick() {
    const now = Date.now();
    for (const r of this.rt.values()) {
      if (r.status !== 'online' || !r.child) continue;
      stats.accrue(r, now);
      stats.sample(r, now);
    }
    stats.systemSample(this.runningCount(), this.onlineCount(), availableMem());
  }

  /** Zamanlayıcı: bu dakikaya denk gelen başlat/durdur kurallarını çalıştır. */
  async runSchedules() {
    const { day, hm, dow } = localParts(Date.now());
    const rows = db.all(`SELECT s.id, s.bot_id, s.days, s.start_at, s.stop_at, s.last_fired, b.user_id
      FROM bot_schedules s JOIN bots b ON b.id = s.bot_id WHERE s.enabled = 1 AND (s.start_at = ? OR s.stop_at = ?)`, hm, hm);
    for (const s of rows) {
      if (!(s.days & (1 << dow))) continue;
      const key = `${day} ${hm}`;
      if (s.last_fired === key) continue;
      db.run('UPDATE bot_schedules SET last_fired = ? WHERE id = ?', key, s.id);
      const user = db.get('SELECT * FROM users WHERE id = ?', s.user_id);
      if (!user || user.banned || !planOf(user).scheduler) continue;
      const r = this.runtime(s.bot_id);
      r.userId = user.id;
      if (s.start_at === hm) {
        if (r.child) continue;
        const res = await this.start(s.bot_id, { manual: true, source: 'schedule' });
        this.log(r, res.error ? `Zamanlayıcı: başlatılamadı (${res.error}).` : `Zamanlayıcı: bot başlatıldı (${hm}).`, res.error ? 'warn' : 'info');
      } else if (s.stop_at === hm && (r.child || r.timer)) {
        this.stop(s.bot_id, `Zamanlayıcı: bot durduruldu (${hm}).`, 'schedule');
      }
    }
  }

  tick() {
    db.run("UPDATE users SET plan = 'free', plan_expires = NULL WHERE plan != 'free' AND plan_expires IS NOT NULL AND plan_expires < ?", Date.now());
    const users = db.all('SELECT DISTINCT user_id FROM bots WHERE enabled = 1');
    for (const u of users) this.enforceUser(u.user_id);
  }

  async resumeAll() {
    const bots = db.all('SELECT id FROM bots WHERE enabled = 1 ORDER BY id');
    if (bots.length) console.log(`[manager] ${bots.length} bot yeniden başlatılıyor…`);
    for (const b of bots) {
      const res = await this.start(b.id);
      if (res.error && res.error !== 'capacity') db.run('UPDATE bots SET enabled = 0 WHERE id = ?', b.id);
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async shutdown() {
    this.shuttingDown = true;
    const kids = [...this.rt.values()].filter((r) => r.child).map((r) => r.child);
    for (const c of kids) { try { c.send({ type: 'stop' }); } catch { /* ignore */ } }
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline && kids.some((c) => c.exitCode === null && c.signalCode === null)) {
      await new Promise((r) => setTimeout(r, 100));
    }
    for (const c of kids) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  }
}

module.exports = { manager: new BotManager(), WEBHOOK_RE, availableMem };
