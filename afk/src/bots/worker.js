'use strict';
/**
 * Tek bir Minecraft botunu çalıştıran alt process. Ana process ile IPC üzerinden konuşur.
 * Her bağlantı denemesi yeni bir process'tir; bağlantı biterse process kapanır ve
 * yeniden bağlanma kararını manager verir.
 */
const dns = require('dns').promises;
const net = require('net');
const { isPrivateIp } = require('../lib/security');
const { startViewer } = require('./viewer');
const { createPathing } = require('./pathing');

let mineflayer = null;
try { mineflayer = require('mineflayer'); } catch (e) { mineflayer = null; }

let cfg = null;
let bot = null;
let spawnedOnce = false;
let ending = false;
let stopping = false;
let lastKick = '';
let lastError = '';
let manualUntil = 0;
let macros = [];
const running = new Set();
const lastChatTrigger = new Map();
const intervals = [];
const timeouts = new Set();
const held = new Set();
const holds = { left: null, right: null };
const windowWaiters = [];
let chatQueue = [];
let chatBusy = false;
let chatBuf = [];
let lastInv = '';
let lastPlayers = '';
let viewer = null;
let viewerStarting = false;
let paths = null;

const CONTROL_KEYS = new Set(['forward', 'back', 'left', 'right', 'jump', 'sneak', 'sprint']);
const sleep = (ms) => new Promise((r) => { const t = setTimeout(() => { timeouts.delete(t); r(); }, ms); timeouts.add(t); });
const clamp = (n, a, b) => Math.min(b, Math.max(a, Number(n) || 0));
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function send(type, data = {}) {
  if (!process.connected) return;
  try { process.send({ type, ...data }); } catch { /* parent gone */ }
}
function log(text, level = 'info') { send('log', { level, text: String(text).slice(0, 1000) }); }

// ---------- Chat bileşeni -> düz metin ----------
function flatten(c, depth = 0) {
  if (c === null || c === undefined || depth > 20) return '';
  if (typeof c === 'string') {
    const s = c.trim();
    if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      try { return flatten(JSON.parse(s), depth + 1); } catch { return c; }
    }
    return c;
  }
  if (typeof c === 'number' || typeof c === 'boolean') return String(c);
  if (Array.isArray(c)) return c.map((x) => flatten(x, depth + 1)).join('');
  if (typeof c === 'object') {
    if (typeof c.type === 'string' && c.value !== undefined && ['compound', 'string', 'list'].includes(c.type)) {
      try { return flatten(require('prismarine-nbt').simplify(c), depth + 1); } catch { /* ignore */ }
    }
    if (c.toString && c.constructor && c.constructor.name === 'ChatMessage') return c.toString();
    let s = '';
    if (c.text !== undefined) s += flatten(c.text, depth + 1);
    if (c[''] !== undefined) s += flatten(c[''], depth + 1);
    if (c.translate) s += c.translate + (Array.isArray(c.with) ? ' ' + c.with.map((x) => flatten(x, depth + 1)).join(' ') : '');
    if (Array.isArray(c.extra)) s += c.extra.map((x) => flatten(x, depth + 1)).join('');
    return s;
  }
  return String(c);
}
const plain = (c) => flatten(c).replace(/§[0-9a-fk-orx]/gi, '').trim().slice(0, 600);

// ---------- Bağlantı ----------
async function lookupAll(host) {
  if (net.isIP(host)) return [host];
  const res = await dns.lookup(host, { all: true });
  return res.map((r) => r.address);
}

async function resolveTarget(host, port) {
  let h = host;
  let p = port;
  if (!net.isIP(host) && port === 25565) {
    try {
      const srv = await dns.resolveSrv(`_minecraft._tcp.${host}`);
      if (srv && srv[0]) { h = srv[0].name; p = srv[0].port; }
    } catch { /* SRV yok */ }
  }
  return { host: h, port: p, addrs: await lookupAll(h) };
}

function proxyConnector(proxyUrl, target) {
  const u = new URL(proxyUrl);
  const { SocksClient } = require('socks');
  return (client) => {
    SocksClient.createConnection({
      proxy: {
        host: u.hostname,
        port: Number(u.port) || 1080,
        type: u.protocol === 'socks4:' ? 4 : 5,
        userId: u.username ? decodeURIComponent(u.username) : undefined,
        password: u.password ? decodeURIComponent(u.password) : undefined,
      },
      command: 'connect',
      destination: { host: target.host, port: target.port },
      timeout: 15000,
    }).then((info) => {
      client.setSocket(info.socket);
      client.emit('connect');
    }).catch((err) => {
      lastError = `Proxy: ${err.message}`;
      log(lastError, 'error');
      finish('proxy_error');
    });
  };
}

function fatal(msg, code) {
  lastError = msg;
  log(msg, 'error');
  send('ended', { reason: 'fatal', error: msg, fatal: true, code, spawned: false });
  setTimeout(() => process.exit(0), 200);
}

async function start(c) {
  cfg = c;
  applySettings(cfg);
  if (!mineflayer) return fatal('mineflayer modülü kurulu değil (npm install).', 'no_mineflayer');

  let target;
  try {
    target = await resolveTarget(cfg.host, cfg.port);
  } catch {
    return fatal(`DNS: "${cfg.host}" adresi çözümlenemedi.`, 'dns');
  }
  if (!cfg.allowPrivate && target.addrs.some(isPrivateIp)) {
    return fatal('Yerel/özel IP adreslerine bağlanılamaz.', 'private');
  }
  if (cfg.proxy) {
    try {
      const ph = new URL(cfg.proxy).hostname;
      const paddrs = await lookupAll(ph);
      if (!cfg.allowPrivate && paddrs.some(isPrivateIp)) return fatal('Proxy adresi özel bir IP olamaz.', 'private');
    } catch {
      return fatal('Proxy adresi çözümlenemedi.', 'dns');
    }
  }

  if (cfg.version && cfg.version !== 'auto') {
    let known = false;
    try { known = Boolean(require('minecraft-data')(cfg.version)); } catch { known = false; }
    if (!known) {
      const sv = mineflayer.supportedVersions || [];
      return fatal(`${cfg.version} sürümü bot kütüphanesinde desteklenmiyor. Sunucu profilinde sürümü "auto" yap ya da desteklenen en yeni sürümü seç (${sv[sv.length - 1] || '?'}).`, 'version');
    }
  }

  log(`${cfg.host}:${cfg.port} adresine bağlanılıyor (${cfg.version === 'auto' ? 'sürüm otomatik' : cfg.version}) → ${target.addrs[0]}:${target.port}`);

  const opts = {
    host: cfg.host,
    port: cfg.port,
    username: cfg.username,
    auth: cfg.auth,
    version: cfg.version && cfg.version !== 'auto' ? cfg.version : false,
    hideErrors: true,
    logErrors: false,
    respawn: true,
    checkTimeoutInterval: 60 * 1000,
    profilesFolder: cfg.profilesFolder,
    onMsaCode: (data) => {
      send('msa', {
        code: data.user_code,
        uri: data.verification_uri || 'https://www.microsoft.com/link',
        expires: Date.now() + (Number(data.expires_in) || 900) * 1000,
      });
      log('Microsoft girişi bekleniyor. Paneldeki kodu microsoft.com/link adresine gir.', 'warn');
    },
  };
  if (cfg.proxy) opts.connect = proxyConnector(cfg.proxy, target);

  try {
    bot = mineflayer.createBot(opts);
  } catch (e) {
    return fatal(`Bot oluşturulamadı: ${e.message}`, 'create');
  }
  wire();
  let tcpUp = false;
  try {
    bot._client.once('connect', () => { tcpUp = true; log('TCP bağlantısı kuruldu, giriş yapılıyor…'); });
  } catch { /* ignore */ }
  const warn = setTimeout(() => {
    if (!tcpUp && !spawnedOnce) log('20 sn geçti, sunucuya hâlâ TCP bağlantısı kurulamadı (port kapalı / güvenlik duvarı?).', 'warn');
    else if (!spawnedOnce && cfg.auth !== 'microsoft') log('Bağlandı ama giriş tamamlanmadı (sürüm uyumsuzluğu veya sunucu yanıt vermiyor).', 'warn');
  }, 20000);
  timeouts.add(warn);
  // Hiç bağlanamazsa process asılı kalmasın
  const guard = setTimeout(() => {
    if (spawnedOnce) return;
    lastError = lastError || (tcpUp ? 'Sunucu girişi 60 sn içinde tamamlamadı (sürüm uyumsuzluğu?)' : 'Sunucuya bağlanılamadı: zaman aşımı (port/güvenlik duvarı)');
    finish('timeout');
  }, cfg.auth === 'microsoft' ? 16 * 60 * 1000 : 60 * 1000);
  timeouts.add(guard);
}

function wire() {
  bot.once('login', () => {
    send('msa', { code: null });
    log(`Giriş yapıldı: ${bot.username}`);
    send('identity', { name: bot.username });
  });

  bot.on('spawn', () => {
    if (!spawnedOnce) {
      spawnedOnce = true;
      send('status', { status: 'online' });
      send('identity', { name: bot.username, version: bot.version, assets: viewerAssets() });
      try { bot.inventory.on('updateSlot', schedInventory); } catch { /* ignore */ }
      paths = createPathing(bot, { log, onChange: () => pushStats() });
      log(`Sunucuya girildi (${bot.version}).`, 'ok');
      startLoops();
      runTrigger('join');
    }
    runTrigger('spawn');
    pushStats();
    maybeReturnHome();
  });

  bot.on('message', (jsonMsg, position) => {
    if (position === 'game_info') { sendActionBar(jsonMsg); return; }
    let motd;
    try { motd = jsonMsg.toMotd(); } catch { motd = String(jsonMsg); }
    const text = motd.replace(/§[0-9a-fk-orx]/gi, '');
    if (!text.trim()) return;
    chatBuf.push(motd.slice(0, 1000));
    if (chatBuf.length > 200) chatBuf = chatBuf.slice(-200);
    checkChatTriggers(text);
  });

  bot.on('kicked', (reason) => {
    lastKick = plain(reason) || 'kicked';
    log(`Sunucudan atıldı: ${lastKick}`, 'error');
  });

  bot.on('error', (err) => {
    lastError = (err && (err.code ? `${err.code} ${err.message}` : err.message)) || String(err);
    log(`Hata: ${lastError}`, 'error');
    if (!spawnedOnce) {
      const t = setTimeout(() => finish('error'), 8000);
      timeouts.add(t);
    }
  });

  bot.on('end', (reason) => finish(reason));

  bot.on('death', () => {
    log('Bot öldü, yeniden doğuluyor.', 'warn');
    send('event', { name: 'death' });
    runTrigger('death');
  });

  bot.on('windowOpen', (w) => {
    sendWindow(w);
    try { w.on('updateSlot', () => schedWindow()); } catch { /* ignore */ }
    while (windowWaiters.length) windowWaiters.shift()(true);
  });
  bot.on('actionBar', (jsonMsg) => sendActionBar(jsonMsg));
  bot.on('title', (text, type) => send('hud', { kind: 'title', type: type === 'subtitle' ? 'subtitle' : 'title', text: motdOf(text) }));
  bot.on('title_clear', () => send('hud', { kind: 'title_clear' }));
  const bossbars = new Map();
  const pushBoss = () => send('hud', { kind: 'bossbars', bars: [...bossbars.values()] });
  const bossInfo = (b) => ({ id: String(b.entityUUID), title: motdOf(b.title), health: Number(b.health) || 0, color: String(b.color || 'pink') });
  bot.on('bossBarCreated', (b) => { bossbars.set(String(b.entityUUID), bossInfo(b)); pushBoss(); });
  bot.on('bossBarUpdated', (b) => { bossbars.set(String(b.entityUUID), bossInfo(b)); pushBoss(); });
  bot.on('bossBarDeleted', (b) => { bossbars.delete(String(b.entityUUID)); pushBoss(); });
  bot.on('windowClose', () => send('window', { window: null }));
}

function finish(reason) {
  if (ending) return;
  ending = true;
  flushChat();
  clearAll();
  send('ended', {
    reason: typeof reason === 'string' ? reason : plain(reason),
    kick: lastKick,
    error: lastError,
    spawned: spawnedOnce,
    stopped: stopping,
  });
  try { bot && bot.end && bot.end(); } catch { /* ignore */ }
  setTimeout(() => process.exit(0), 250);
}

function clearAll() {
  if (attackTimer) { clearInterval(attackTimer); attackTimer = null; }
  if (paths) { try { paths.stop(true); } catch { /* ignore */ } }
  if (viewer) { try { viewer.close(); } catch { /* ignore */ } viewer = null; }
  intervals.forEach(clearInterval);
  intervals.length = 0;
  intervalMacroTimers.forEach(clearInterval);
  intervalMacroTimers.length = 0;
  for (const t of timeouts) clearTimeout(t);
  timeouts.clear();
  for (const k of ['left', 'right']) if (holds[k]) { clearInterval(holds[k]); holds[k] = null; }
}

function stop() {
  stopping = true;
  try { bot ? bot.quit('disconnect.quitting') : finish('stopped'); } catch { finish('stopped'); }
  setTimeout(() => finish('stopped'), 2000);
}

// ---------- Periyodik işler ----------
function startLoops() {
  intervals.push(setInterval(flushChat, 300));
  intervals.push(setInterval(pushStats, 2000));
  scheduleAntiAfk();
  setMacros(cfg.macros || []);
  setupAutoAttack();
  if (cfg.autoFish) fishLoop();
}

function flushChat() {
  if (!chatBuf.length) return;
  send('chat', { lines: chatBuf });
  chatBuf = [];
}

function itemInfo(it) {
  if (!it) return null;
  let custom = '';
  try { custom = it.customName ? plain(it.customName) : ''; } catch { /* ignore */ }
  const info = { s: it.slot, n: it.name, d: custom || it.displayName || it.name, c: it.count };
  try { if (bot && bot.registry && bot.registry.foodsByName && bot.registry.foodsByName[it.name] && !BAD_FOOD.has(it.name)) info.f = 1; } catch { /* ignore */ }
  const a = armorDest(it.name);
  if (a) info.a = a;
  try { if (it.enchants && it.enchants.length) info.e = 1; } catch { /* ignore */ }
  try {
    if (it.maxDurability && typeof it.durabilityUsed === 'number' && it.durabilityUsed > 0) {
      info.dur = Math.max(0, Math.round((1 - it.durabilityUsed / it.maxDurability) * 100) / 100);
    }
  } catch { /* ignore */ }
  if (it.name === 'player_head') {
    const sk = headSkin(it);
    if (sk) info.sk = sk;
  }
  return info;
}

// Oyuncu kafası dokusu: 1.20.5+ "profile" bileşeninde, eskilerde NBT SkullOwner'da base64 olarak durur.
// Yalnızca textures.minecraft.net karma değeri (hex) döndürülür; istemci adresi kendisi kurar.
const skinCache = new WeakMap();
const SKIN_RE = /textures\.minecraft\.net\/texture\/([0-9a-f]{16,80})/;
function headSkin(it) {
  if (skinCache.has(it)) return skinCache.get(it);
  let found = null;
  let budget = 400;
  const walk = (v, depth) => {
    if (found || budget-- <= 0 || depth > 12 || v === null || v === undefined) return;
    if (typeof v === 'string') {
      let m = v.match(SKIN_RE);
      if (!m && v.length >= 40 && v.length < 8000 && /^[A-Za-z0-9+/=_-]+$/.test(v)) {
        try { m = Buffer.from(v, 'base64').toString('utf8').match(SKIN_RE); } catch { /* ignore */ }
      }
      if (m) found = m[1];
      return;
    }
    if (Buffer.isBuffer(v) || typeof v !== 'object') return;
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  try { walk(it.components, 0); } catch { /* ignore */ }
  try { if (!found) walk(it.nbt, 0); } catch { /* ignore */ }
  skinCache.set(it, found);
  return found;
}

function viewerAssets() {
  try { return require('prismarine-viewer/viewer/lib/version').getVersion(bot.version); } catch { return null; }
}

let ChatMessage = null;
function motdOf(x) {
  if (x === null || x === undefined) return '';
  try {
    if (typeof x.toMotd === 'function') return x.toMotd();
    if (!ChatMessage && bot && bot.registry) ChatMessage = require('prismarine-chat')(bot.registry);
    let v = x;
    if (typeof v === 'string') { const s = v.trim(); if (!(s.startsWith('{') || s.startsWith('[') || s.startsWith('"'))) return v; v = JSON.parse(s); }
    if (ChatMessage) return new ChatMessage(v).toMotd();
  } catch { /* ignore */ }
  return flatten(x);
}

let lastActionBar = 0;
function sendActionBar(jsonMsg) {
  const now = Date.now();
  if (now - lastActionBar < 400) return;
  lastActionBar = now;
  const text = motdOf(jsonMsg);
  if (text.replace(/§./g, '').trim()) send('hud', { kind: 'actionbar', text: text.slice(0, 300) });
}

let invTimer = null;
function schedInventory() {
  if (invTimer) return;
  invTimer = setTimeout(() => { invTimer = null; sendInventory(); }, 120);
}
function sendInventory() {
  try {
    const inv = bot.inventory ? bot.inventory.slots.map(itemInfo).filter(Boolean) : [];
    const cursor = bot.inventory && !bot.currentWindow ? itemInfo(bot.inventory.selectedItem) : null;
    const s = JSON.stringify([inv, cursor]);
    if (s !== lastInv) { lastInv = s; send('inventory', { items: inv, cursor }); }
  } catch { /* ignore */ }
}
let winTimer = null;
function schedWindow() {
  if (winTimer) return;
  winTimer = setTimeout(() => { winTimer = null; if (bot && bot.currentWindow) sendWindow(bot.currentWindow); }, 120);
}

// ---------- Envanter yardımcıları ----------
const EQUIP_DEST = new Set(['hand', 'off-hand', 'head', 'torso', 'legs', 'feet']);
const BAD_FOOD = new Set(['rotten_flesh', 'spider_eye', 'poisonous_potato', 'pufferfish', 'chorus_fruit', 'suspicious_stew']);
function armorDest(name) {
  const n = String(name || '');
  if (/_helmet$|^carved_pumpkin$|_skull$|_head$/.test(n)) return 'head';
  if (/_chestplate$|^elytra$/.test(n)) return 'torso';
  if (/_leggings$/.test(n)) return 'legs';
  if (/_boots$/.test(n)) return 'feet';
  return null;
}

// ---------- Oto yemek ----------
let eating = false;
let lastNoFood = 0;
async function eatNow(reason) {
  if (eating || !bot || !bot.entity) return false;
  const foods = (bot.registry && bot.registry.foodsByName) || {};
  const items = bot.inventory.items().filter((i) => foods[i.name] && !BAD_FOOD.has(i.name));
  if (!items.length) {
    if (reason === 'manual' || Date.now() - lastNoFood > 5 * 60 * 1000) { lastNoFood = Date.now(); log('Envanterde yenecek yiyecek yok.', 'warn'); }
    return false;
  }
  items.sort((a, b) => (foods[b.name].effectiveQuality || foods[b.name].foodPoints || 0) - (foods[a.name].effectiveQuality || foods[a.name].foodPoints || 0));
  const food = items[0];
  const prev = bot.heldItem;
  eating = true;
  const holdsWas = { left: Boolean(holds.left), right: Boolean(holds.right) };
  setHold('left', false); setHold('right', false);
  try {
    await bot.equip(food, 'hand');
    await bot.consume();
    log(`${food.displayName} yendi (açlık ${bot.food}/20).`, 'ok');
  } catch (e) {
    log(`Yemek yenemedi: ${e.message}`, 'warn');
  } finally {
    eating = false;
    if (prev && prev.name !== food.name) {
      const again = bot.inventory.items().find((i) => i.type === prev.type);
      if (again) await bot.equip(again, 'hand').catch(() => {});
    }
    if (holdsWas.left) setHold('left', true);
    if (holdsWas.right) setHold('right', true);
  }
  return true;
}

// ---------- Oto vurma (sadece mob'lar, oyunculara asla) ----------
const HOSTILE = new Set(['zombie', 'husk', 'drowned', 'skeleton', 'stray', 'bogged', 'creeper', 'spider', 'cave_spider', 'enderman', 'endermite',
  'silverfish', 'witch', 'slime', 'magma_cube', 'blaze', 'ghast', 'zombified_piglin', 'piglin', 'piglin_brute', 'hoglin', 'zoglin', 'wither_skeleton',
  'guardian', 'elder_guardian', 'phantom', 'pillager', 'vindicator', 'evoker', 'ravager', 'vex', 'shulker', 'warden', 'breeze', 'creaking', 'zombie_villager']);
const NEVER = new Set(['player', 'armor_stand', 'item', 'item_frame', 'glow_item_frame', 'painting', 'villager', 'wandering_trader', 'iron_golem',
  'snow_golem', 'allay', 'experience_orb', 'arrow', 'trident', 'boat', 'minecart', 'end_crystal', 'leash_knot', 'falling_block', 'tnt']);
let attackTimer = null;
function isTarget(e) {
  if (!e || e === bot.entity || !e.position || e.type === 'player' || e.username) return false;
  const name = String(e.name || '');
  if (NEVER.has(name) || /boat|minecart|arrow/.test(name)) return false;
  if (['object', 'orb', 'global', 'projectile', 'other'].includes(e.type)) return false;
  const hostile = e.type === 'hostile' || HOSTILE.has(name);
  if (cfg.attackMode !== 'mobs') return hostile;
  return hostile || ['mob', 'animal', 'passive', 'water_creature', 'ambient'].includes(e.type);
}
function autoAttackTick() {
  if (!bot || !bot.entity || eating || bot.currentWindow) return;
  const me = bot.entity.position;
  const target = bot.nearestEntity((e) => isTarget(e) && e.position.distanceTo(me) <= 3.6);
  if (!target) return;
  try {
    bot.lookAt(target.position.offset(0, (target.height || 1) * 0.8, 0), true).catch(() => {});
    bot.attack(target);
  } catch { /* ignore */ }
}
function setupAutoAttack() {
  if (attackTimer) { clearInterval(attackTimer); attackTimer = null; }
  if (!cfg || !cfg.autoAttack || !(cfg.features || {}).hold || !spawnedOnce) return;
  attackTimer = setInterval(autoAttackTick, clamp(cfg.attackInterval || 650, 250, 5000));
}
function applySettings(s) {
  Object.assign(cfg, {
    autoEat: Boolean(s.autoEat), eatThreshold: clamp(s.eatThreshold || 14, 1, 19),
    autoAttack: Boolean(s.autoAttack), attackMode: s.attackMode === 'mobs' ? 'mobs' : 'hostile',
    attackInterval: clamp(s.attackInterval || 650, 250, 5000),
    autoFish: Boolean(s.autoFish),
    home: s.home && [s.home.x, s.home.y, s.home.z].every(Number.isFinite) ? { x: s.home.x, y: s.home.y, z: s.home.z, dim: s.home.dim || null } : null,
    returnHome: Boolean(s.returnHome),
  });
  setupAutoAttack();
  if (cfg.autoFish && spawnedOnce && !fishing) fishLoop();
}

function pushStats() {
  if (!bot || !bot.entity) return;
  if (cfg.autoEat && (cfg.features || {}).inventory && !eating && typeof bot.food === 'number' && bot.food <= (cfg.eatThreshold || 14)) {
    eatNow('auto');
  }
  const e = bot.entity;
  let yaw = 180 - deg(e.yaw);
  yaw = ((yaw + 180) % 360 + 360) % 360 - 180;
  send('stats', {
    health: bot.health, food: bot.food,
    level: bot.experience ? bot.experience.level : 0,
    progress: bot.experience ? bot.experience.progress : 0,
    pos: e.position ? { x: Math.round(e.position.x * 10) / 10, y: Math.round(e.position.y * 10) / 10, z: Math.round(e.position.z * 10) / 10 } : null,
    yaw: Math.round(yaw), pitch: Math.round(-deg(e.pitch)),
    dim: bot.game ? String(bot.game.dimension || '').replace('minecraft:', '') : '',
    ping: bot.player ? bot.player.ping : null,
    slot: bot.quickBarSlot,
    held: [...held],
    holds: { left: Boolean(holds.left), right: Boolean(holds.right) },
    auto: { attack: Boolean(attackTimer), eat: Boolean(cfg.autoEat), eating, fish: fishing, fishCount },
    air: typeof bot.oxygenLevel === 'number' ? bot.oxygenLevel : 20,
    time: bot.time ? bot.time.timeOfDay : null,
    rain: Boolean(bot.isRaining),
    biome: biomeName(),
    sleeping: Boolean(bot.isSleeping),
    vehicle: bot.vehicle ? String(bot.vehicle.name || 'vehicle') : null,
    gm: bot.game ? bot.game.gameMode : null,
    path: paths ? paths.info() : null,
    homeDist: cfg.home && paths && sameDim(cfg.home) ? paths.dist(cfg.home) : null,
  });

  sendInventory();
  sendScoreboard();
  sendTab();

  try {
    const players = Object.values(bot.players || {}).map((p) => p.username).filter(Boolean).sort().slice(0, 300);
    const s = players.join(',');
    if (s !== lastPlayers) { lastPlayers = s; send('players', { players }); }
  } catch { /* ignore */ }
}

function sendWindow(w) {
  if (!w) return send('window', { window: null });
  try {
    const size = typeof w.inventoryStart === 'number' ? w.inventoryStart : w.slots.length;
    const total = typeof w.inventoryEnd === 'number' ? w.inventoryEnd : w.slots.length;
    send('window', {
      window: {
        id: w.id, type: String(w.type || ''), title: plain(w.title) || 'Menu', size, total,
        slots: w.slots.slice(0, total).map(itemInfo).filter(Boolean),
        cursor: itemInfo(w.selectedItem),
      },
    });
  } catch (e) { log(`Menü okunamadı: ${e.message}`, 'warn'); }
}

function biomeName() {
  try {
    const b = bot.blockAt(bot.entity.position);
    return b && b.biome ? String(b.biome.name || '') : '';
  } catch { return ''; }
}

let lastScore = '';
function sendScoreboard() {
  try {
    const sb = bot.scoreboard && (bot.scoreboard.sidebar || bot.scoreboard[1]);
    let data = null;
    if (sb) {
      const items = (sb.items || []).slice().sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 15)
        .map((i) => ({ t: motdOf(i.displayName || i.name), v: i.value }));
      data = { title: motdOf(sb.title), items };
    }
    const s = JSON.stringify(data);
    if (s !== lastScore) { lastScore = s; send('hud', { kind: 'scoreboard', data }); }
  } catch { /* ignore */ }
}

let lastTab = '';
function sendTab() {
  try {
    const players = Object.values(bot.players || {}).filter((p) => p.username).slice(0, 200)
      .map((p) => ({ n: p.username, p: p.ping, d: p.displayName ? motdOf(p.displayName) : '' }));
    const data = {
      header: bot.tablist && bot.tablist.header ? motdOf(bot.tablist.header) : '',
      footer: bot.tablist && bot.tablist.footer ? motdOf(bot.tablist.footer) : '',
      players,
    };
    const s = JSON.stringify(data);
    if (s !== lastTab) { lastTab = s; send('hud', { kind: 'tab', data }); }
  } catch { /* ignore */ }
}

function scheduleAntiAfk() {
  const t = setTimeout(() => {
    timeouts.delete(t);
    try {
      if (cfg.antiAfk && bot && bot.entity && Date.now() > manualUntil && !bot.currentWindow && !(paths && paths.active())) {
        const r = Math.random();
        if (r < 0.3) press('jump', 350);
        else if (r < 0.6 && !fishing) bot.look(bot.entity.yaw + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 0.6, false);
        else if (r < 0.85 && !fishing) bot.swingArm('right');
        else if (!held.has('sneak')) press('sneak', 700);
      }
    } catch { /* ignore */ }
    if (!ending) scheduleAntiAfk();
  }, 15000 + Math.random() * 20000);
  timeouts.add(t);
}

// ---------- AFK noktası ----------
function curDim() {
  return bot && bot.game ? String(bot.game.dimension || '').replace('minecraft:', '') : '';
}
function sameDim(h) {
  return !h.dim || !curDim() || h.dim === curDim();
}
let homeTimer = null;
function maybeReturnHome() {
  if (!cfg.returnHome || !cfg.home || !(cfg.features || {}).movement) return;
  if (homeTimer) clearTimeout(homeTimer);
  // Parçalar (chunk) yüklensin diye biraz bekle
  homeTimer = setTimeout(() => {
    timeouts.delete(homeTimer);
    homeTimer = null;
    if (!bot || !bot.entity || !paths || paths.active()) return;
    if (!sameDim(cfg.home)) { log(`AFK noktası ${cfg.home.dim} boyutunda; şu an ${curDim()} içindesin, dönülmedi.`, 'warn'); return; }
    const d = paths.dist(cfg.home);
    if (d !== null && d <= 2) return;
    paths.goto(cfg.home.x, cfg.home.y, cfg.home.z, 'home');
  }, 4000);
  timeouts.add(homeTimer);
}

function press(key, ms) {
  if (!bot) return;
  bot.setControlState(key, true);
  const t = setTimeout(() => { timeouts.delete(t); if (!held.has(key) && bot) bot.setControlState(key, false); }, ms);
  timeouts.add(t);
}

// ---------- Sohbet gönderme (flood koruması) ----------
function queueChat(text) {
  const s = String(text || '').replace(/[\r\n\u0000-\u001f§]/g, ' ').trim().slice(0, 256);
  if (!s) return;
  if (chatQueue.length >= 20) return log('Sohbet kuyruğu dolu, mesaj atlandı.', 'warn');
  chatQueue.push(s);
  pumpChat();
}
async function pumpChat() {
  if (chatBusy) return;
  chatBusy = true;
  while (chatQueue.length && bot && !ending) {
    const s = chatQueue.shift();
    try { bot.chat(s); } catch (e) { log(`Mesaj gönderilemedi: ${e.message}`, 'error'); }
    await sleep(1100);
  }
  chatBusy = false;
}

// ---------- Tıklama basılı tutma ----------
const INTERACTABLE = /chest|barrel|shulker_box|crafting_table|furnace|smoker|anvil|enchanting_table|_door$|trapdoor|fence_gate|lever|_button$|_bed$|hopper|dispenser|dropper|brewing_stand|beacon|loom|stonecutter|grindstone|cartography_table|smithing_table|note_block|repeater|comparator|daylight_detector|cake|jukebox|lectern|bell|respawn_anchor|crafter|_sign$|chiseled_bookshelf|decorated_pot|composter|campfire|flower_pot|cauldron/;
const MOUNTABLE = /boat|minecart|horse|donkey|mule|pig|strider|camel|llama|raft/;
const USE_HOLD = /bow$|crossbow|shield|trident|spyglass|goat_horn|potion|milk_bucket|honey_bottle|brush/;
const FACES = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
let digging = false;
function clickLeft() {
  try {
    const target = bot.entityAtCursor ? bot.entityAtCursor(3.5) : null;
    if (target) { bot.attack(target); return; }
    const block = bot.blockAtCursor ? bot.blockAtCursor(4.5) : null;
    if (block && block.diggable !== false && block.name !== 'air' && (!bot.canDigBlock || bot.canDigBlock(block))) {
      if (digging) return;
      digging = true;
      bot.dig(block, 'ignore').catch(() => {}).finally(() => { digging = false; });
      return;
    }
    bot.swingArm('right');
  } catch { /* ignore */ }
}
function stopDig() {
  try { if (digging && bot.stopDigging) bot.stopDigging(); } catch { /* ignore */ }
  digging = false;
}
async function clickRight() {
  try {
    const ent = bot.entityAtCursor ? bot.entityAtCursor(3.5) : null;
    if (ent) {
      if (MOUNTABLE.test(String(ent.name || '')) && !bot.vehicle && bot.mount) { bot.mount(ent); return; }
      if (bot.activateEntity) await bot.activateEntity(ent).catch(() => {});
      return;
    }
    const block = bot.blockAtCursor ? bot.blockAtCursor(4.5) : null;
    const hand = bot.heldItem;
    if (block) {
      const sneaking = held.has('sneak');
      if (INTERACTABLE.test(block.name) && !sneaking) { await bot.activateBlock(block).catch(() => {}); return; }
      const isBlockItem = hand && bot.registry && bot.registry.blocksByName && bot.registry.blocksByName[hand.name];
      if (isBlockItem && typeof block.face === 'number' && FACES[block.face]) {
        const { Vec3 } = require('vec3');
        const f = FACES[block.face];
        await bot.placeBlock(block, new Vec3(f[0], f[1], f[2])).catch((e) => { if (!/timeout|did not fire/i.test(e.message)) log(`Blok koyulamadı: ${e.message}`, 'warn'); });
        return;
      }
      await bot.activateBlock(block).catch(() => {});
      return;
    }
    bot.activateItem();
    setTimeout(() => { try { bot.deactivateItem(); } catch { /* */ } }, 200);
  } catch { /* ignore */ }
}
let usingHold = false;
function setHold(button, state) {
  const k = button === 'right' ? 'right' : 'left';
  if (holds[k]) { clearInterval(holds[k]); holds[k] = null; }
  if (k === 'left' && !state) stopDig();
  if (k === 'right' && usingHold && !state) { usingHold = false; try { bot.deactivateItem(); } catch { /* ignore */ } }
  if (!state) return;
  if (k === 'right' && bot.heldItem && USE_HOLD.test(bot.heldItem.name)) {
    usingHold = true;
    try { bot.activateItem(bot.heldItem.name === 'shield' ? false : undefined); } catch { /* ignore */ }
    holds[k] = setInterval(() => {}, 60000);
    return;
  }
  const fn = k === 'left' ? clickLeft : clickRight;
  fn();
  holds[k] = setInterval(fn, k === 'left' ? 300 : 400);
}

// ---------- Üretim (crafting) ----------
function craftTable() {
  try {
    const t = bot.registry.blocksByName.crafting_table;
    return t ? bot.findBlock({ matching: t.id, maxDistance: 4 }) : null;
  } catch { return null; }
}
function listCraftables() {
  const table = craftTable();
  const out = [];
  const recipes = (bot.registry && bot.registry.recipes) || {};
  for (const idStr of Object.keys(recipes)) {
    const id = Number(idStr);
    let recs = null;
    try { recs = bot.recipesFor(id, null, 1, table || null); } catch { recs = null; }
    if (!recs || !recs.length) continue;
    const item = bot.registry.items[id];
    if (!item) continue;
    out.push({ n: item.name, d: item.displayName, c: (recs[0].result && recs[0].result.count) || 1 });
  }
  out.sort((a, b) => a.d.localeCompare(b.d));
  send('craftables', { items: out.slice(0, 500), table: Boolean(table) });
}
async function craftItem(name, count, all) {
  const item = bot.registry.itemsByName[name];
  if (!item) return;
  const table = craftTable();
  let made = 0;
  const times = all ? 64 : clamp(count || 1, 1, 64);
  for (let i = 0; i < times; i++) {
    const recs = bot.recipesFor(item.id, null, 1, table || null);
    if (!recs || !recs.length) break;
    try { await bot.craft(recs[0], 1, table || undefined); made++; } catch (e) { log(`Üretilemedi: ${e.message}`, 'warn'); break; }
  }
  if (made) log(`${item.displayName} üretildi (×${made}).`, 'ok');
  else log(`${item.displayName} için malzeme yetersiz${table ? '' : ' (yakında çalışma masası yok)'}.`, 'warn');
  listCraftables();
}

// ---------- Oto balık ----------
let fishing = false;
let fishCount = 0;
async function fishLoop() {
  if (fishing) return;
  fishing = true;
  log('Oto balık başladı.', 'ok');
  while (cfg.autoFish && (cfg.features || {}).hold && bot && bot.entity && !ending) {
    try {
      let rod = bot.heldItem && bot.heldItem.name === 'fishing_rod' ? bot.heldItem : bot.inventory.items().find((i) => i.name === 'fishing_rod');
      if (!rod) { log('Envanterde olta yok, oto balık durdu.', 'warn'); break; }
      if (eating) { await sleep(1000); continue; }
      if (!bot.heldItem || bot.heldItem.name !== 'fishing_rod') await bot.equip(rod, 'hand');
      await bot.fish();
      fishCount++;
    } catch (e) {
      if (!/cancel/i.test(String(e && e.message))) log(`Balık: ${e && e.message}`, 'warn');
      await sleep(1500);
    }
    await sleep(500);
  }
  fishing = false;
}

// ---------- Uyku ----------
async function sleepInBed() {
  const bed = bot.findBlock({ matching: (b) => bot.isABed(b), maxDistance: 4 });
  if (!bed) return log('4 blok yakınında yatak yok.', 'warn');
  try { await bot.sleep(bed); log('Uyuyor…', 'ok'); } catch (e) { log(`Uyunamadı: ${e.message}`, 'warn'); }
}

// ---------- Makrolar ----------
const intervalMacroTimers = [];
function setMacros(list) {
  macros = (list || []).filter((m) => m.enabled);
  // interval makroları yeniden kur
  for (const t of intervalMacroTimers) clearInterval(t);
  intervalMacroTimers.length = 0;
  if (!spawnedOnce) return;
  for (const m of macros) {
    if (m.trig !== 'interval') continue;
    const sec = Math.max(Number(m.trig_value) || 60, cfg.features.minMacroInterval || 5);
    intervalMacroTimers.push(setInterval(() => runMacro(m), sec * 1000));
  }
}
function runTrigger(trig) {
  for (const m of macros) if (m.trig === trig) runMacro(m);
}

function checkChatTriggers(text) {
  const low = text.toLowerCase();
  const now = Date.now();
  for (const m of macros) {
    if (m.trig !== 'chat' || !m.trig_value) continue;
    if (!low.includes(String(m.trig_value).toLowerCase())) continue;
    if (now - (lastChatTrigger.get(m.id) || 0) < 3000) continue;
    lastChatTrigger.set(m.id, now);
    runMacro(m);
  }
}

function waitWindow(ms) {
  if (bot && bot.currentWindow) return Promise.resolve(true);
  return new Promise((resolve) => {
    const t = setTimeout(() => { timeouts.delete(t); const i = windowWaiters.indexOf(done); if (i >= 0) windowWaiters.splice(i, 1); resolve(false); }, ms);
    timeouts.add(t);
    function done(v) { clearTimeout(t); timeouts.delete(t); resolve(v); }
    windowWaiters.push(done);
  });
}

async function runMacro(m) {
  if (running.has(m.id) || !bot || !bot.entity || ending) return;
  running.add(m.id);
  try {
    for (const a of (m.actions || []).slice(0, 50)) {
      if (ending || !bot || !bot.entity) break;
      await doAction(a);
    }
  } catch (e) {
    log(`Makro "${m.name}": ${e.message}`, 'warn');
  } finally {
    running.delete(m.id);
  }
}

async function doAction(a) {
  const f = cfg.features || {};
  switch (a.type) {
    case 'chat': queueChat(a.text); await sleep(100); break;
    case 'wait': await sleep(clamp(a.ms, 0, 3600000)); break;
    case 'jump': press('jump', 350); await sleep(450); break;
    case 'sneak': { const ms = clamp(a.ms, 100, 60000); press('sneak', ms); await sleep(ms + 50); break; }
    case 'swing': bot.swingArm('right'); await sleep(100); break;
    case 'attack': clickLeft(); await sleep(100); break;
    case 'use': clickRight(); await sleep(250); break;
    case 'hotbar': bot.setQuickBarSlot(clamp(Math.round(a.slot) - 1, 0, 8)); await sleep(100); break;
    case 'look': await bot.look(Math.PI - rad(clamp(a.yaw, -180, 180)), -rad(clamp(a.pitch, -90, 90)), true); break;
    case 'move': {
      if (!f.movement) break;
      const dir = CONTROL_KEYS.has(a.dir) && ['forward', 'back', 'left', 'right'].includes(a.dir) ? a.dir : 'forward';
      const ms = clamp(a.ms, 50, 30000);
      press(dir, ms);
      await sleep(ms + 50);
      break;
    }
    case 'wait_window': await waitWindow(clamp(a.ms || 5000, 100, 60000)); break;
    case 'click_slot':
      if (bot.currentWindow) {
        await bot.clickWindow(clamp(Math.round(a.slot), 0, 300), a.button === 1 || a.button === '1' ? 1 : 0, 0);
        await sleep(300);
      }
      break;
    case 'close_window': if (bot.currentWindow) bot.closeWindow(bot.currentWindow); await sleep(100); break;
    case 'goto':
      if (!(cfg.features || {}).movement || !paths) break;
      if (paths.goto(clamp(a.x, -3e7, 3e7), clamp(a.y, -64, 320), clamp(a.z, -3e7, 3e7))) await paths.wait(clamp(a.ms || 120000, 1000, 600000));
      break;
    case 'home':
      if (!(cfg.features || {}).movement || !paths || !cfg.home || !sameDim(cfg.home)) break;
      if (paths.goto(cfg.home.x, cfg.home.y, cfg.home.z, 'home')) await paths.wait(120000);
      break;
    default: break;
  }
}

// ---------- Ana process'ten gelen komutlar ----------
async function handle(m) {
  if (m.type === 'start') return start(m.config);
  if (m.type === 'stop') return stop();
  if (!cfg) return;
  if (m.type === 'features') { cfg.features = m.features; setupAutoAttack(); if (cfg.autoFish && spawnedOnce && !fishing) fishLoop(); return; }
  if (m.type === 'settings') { applySettings(m.settings || {}); return; }
  if (m.type === 'antiAfk') { cfg.antiAfk = Boolean(m.enabled); return; }
  if (m.type === 'macros') { setMacros(m.macros); return; }
  if (m.type === 'viewer') return handleViewer(m);
  if (!bot || !bot.entity) return;
  const f = cfg.features || {};

  switch (m.type) {
    case 'chat': queueChat(m.text); break;
    case 'control':
      if (!f.movement || !CONTROL_KEYS.has(m.key)) return;
      manualUntil = Date.now() + 60000;
      if (m.state && paths && paths.active()) paths.stop(); // elle kontrol yol bulmayı keser
      if (m.state) held.add(m.key); else held.delete(m.key);
      bot.setControlState(m.key, Boolean(m.state));
      break;
    case 'clearControls':
      held.clear();
      bot.clearControlStates();
      break;
    case 'lookBy': {
      if (!f.movement) return;
      manualUntil = Date.now() + 60000;
      const yaw = bot.entity.yaw - rad(clamp(m.dyaw, -180, 180));
      const pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, bot.entity.pitch - rad(clamp(m.dpitch, -90, 90))));
      await bot.look(yaw, pitch, true);
      break;
    }
    case 'hotbar':
      if (!f.inventory) return;
      bot.setQuickBarSlot(clamp(Math.round(m.slot), 0, 8));
      break;
    case 'swing': manualUntil = Date.now() + 60000; clickLeft(); break;
    case 'use': manualUntil = Date.now() + 60000; clickRight(); break;
    case 'hold':
      if (!f.hold) return;
      setHold(m.button, Boolean(m.state));
      break;
    case 'drop': {
      if (!f.inventory) return;
      const it = bot.inventory.slots[clamp(Math.round(m.slot), 0, 45)];
      if (it) await bot.tossStack(it);
      break;
    }
    case 'invMove': {
      if (!f.inventory) return;
      if (bot.currentWindow) { log('Önce açık menüyü kapat.', 'warn'); return; }
      const from = clamp(Math.round(m.from), 5, 45);
      const to = clamp(Math.round(m.to), 5, 45);
      if (from === to || !bot.inventory.slots[from]) return;
      await bot.moveSlotItem(from, to);
      break;
    }
    case 'equip': {
      if (!f.inventory) return;
      const it = bot.inventory.slots[clamp(Math.round(m.slot), 0, 45)];
      if (!it) return;
      const dest = EQUIP_DEST.has(m.dest) ? m.dest : 'hand';
      await bot.equip(it, dest);
      break;
    }
    case 'unequip':
      if (!f.inventory) return;
      await bot.unequip(EQUIP_DEST.has(m.dest) ? m.dest : 'head');
      break;
    case 'eat':
      if (!f.inventory) return;
      await eatNow('manual');
      break;
    case 'swapHands': {
      if (!f.inventory) return;
      const held = bot.heldItem;
      if (held) await bot.equip(held, 'off-hand');
      else if (bot.inventory.slots[45]) await bot.unequip('off-hand');
      break;
    }
    case 'dropHeld':
      if (!f.inventory) return;
      if (bot.heldItem) {
        if (m.all) await bot.tossStack(bot.heldItem);
        else await bot.toss(bot.heldItem.type, null, 1);
      }
      break;
    case 'dropOne': {
      if (!f.inventory) return;
      const it = bot.inventory.slots[clamp(Math.round(m.slot), 0, 45)];
      if (it) await bot.toss(it.type, it.metadata, 1);
      break;
    }
    case 'windowClick': {
      // Açık menü yoksa oyuncu envanteri (pencere 0: 2x2 üretim, zırh, envanter, sol el) tıklanır
      if (!bot.currentWindow && !f.inventory) return;
      const slot = clamp(Math.round(m.slot), -999, 300);
      if (!bot.currentWindow && slot !== -999 && (slot < 0 || slot > 45)) return;
      await bot.clickWindow(slot, m.button === 1 ? 1 : 0, m.mode === 1 ? 1 : 0).catch((e) => log(`Tıklanamadı: ${e.message}`, 'warn'));
      schedWindow();
      schedInventory();
      setTimeout(schedInventory, 450);
      break;
    }
    case 'goto':
      if (!f.movement || !paths) return;
      manualUntil = Date.now() + 60000;
      paths.goto(clamp(m.x, -3e7, 3e7), clamp(m.y, -64, 320), clamp(m.z, -3e7, 3e7));
      break;
    case 'follow':
      if (!f.movement || !paths || !/^[A-Za-z0-9_]{1,16}$/.test(String(m.name || ''))) return;
      manualUntil = Date.now() + 60000;
      paths.follow(m.name);
      break;
    case 'pathStop':
      if (paths) paths.stop();
      break;
    case 'goHome':
      if (!f.movement || !paths) return;
      if (!cfg.home) { log('Önce AFK noktası kaydet.', 'warn'); return; }
      if (!sameDim(cfg.home)) { log(`AFK noktası ${cfg.home.dim} boyutunda.`, 'warn'); return; }
      paths.goto(cfg.home.x, cfg.home.y, cfg.home.z, 'home');
      break;
    case 'closeInv':
      // Envanter ekranı kapandı: 2x2 üretim ızgarası ve imleçteki eşya sunucu tarafından envantere döner
      if (bot.currentWindow || !f.inventory) return;
      try { bot._client.write('close_window', { windowId: 0 }); } catch { /* ignore */ }
      if (bot.inventory) bot.inventory.selectedItem = null;
      setTimeout(schedInventory, 300);
      break;
    case 'craftables':
      if (!f.inventory) return;
      listCraftables();
      break;
    case 'craft':
      if (!f.inventory) return;
      await craftItem(String(m.name || ''), m.count, Boolean(m.all));
      break;
    case 'sleep':
      await sleepInBed();
      break;
    case 'wake':
      try { await bot.wake(); } catch (e) { log(`Uyandırılamadı: ${e.message}`, 'warn'); }
      break;
    case 'dismount':
      try { if (bot.vehicle) bot.dismount(); } catch { /* ignore */ }
      break;
    case 'closeWindow':
      if (bot.currentWindow) bot.closeWindow(bot.currentWindow);
      break;
    case 'runMacro': {
      const mac = (m.macro && m.macro.actions) ? m.macro : macros.find((x) => x.id === m.id);
      if (mac) runMacro(mac);
      break;
    }
    default: break;
  }
}

function viewerVersions() {
  let assets = null;
  try { assets = require('prismarine-viewer/viewer/lib/version').getVersion(bot.version); } catch { /* ignore */ }
  return { version: bot ? bot.version : null, assets };
}

async function handleViewer(m) {
  if (m.action === 'stop') {
    if (viewer) { viewer.close(); viewer = null; }
    return send('viewer', { state: 'closed' });
  }
  if (viewer) return send('viewer', { state: 'ready', port: viewer.port, ...viewerVersions() });
  if (viewerStarting) return;
  if (!bot || !bot.entity) return send('viewer', { state: 'error', error: 'Bot çevrimiçi değil.' });
  if (!(cfg.features || {}).viewer) return send('viewer', { state: 'error', error: 'feature' });
  viewerStarting = true;
  try {
    viewer = await startViewer(bot, {
      port: m.port, prefix: m.prefix, viewDistance: m.viewDistance || 4,
      onIdle: () => { viewer = null; send('viewer', { state: 'closed' }); },
    });
    send('viewer', { state: 'ready', port: viewer.port, ...viewerVersions() });
  } catch (e) {
    viewer = null;
    send('viewer', { state: 'error', error: e.message, code: e.code || null });
  } finally {
    viewerStarting = false;
  }
}

process.on('message', (m) => {
  Promise.resolve(handle(m)).catch((e) => log(`Komut hatası: ${e.message}`, 'error'));
});
process.on('disconnect', () => { stopping = true; try { bot && bot.quit(); } catch { /* */ } setTimeout(() => process.exit(0), 1000); });
process.on('SIGTERM', () => stop());
process.on('uncaughtException', (e) => {
  lastError = e.message;
  log(`Beklenmeyen hata: ${e.message}`, 'error');
  finish('crash');
});
process.on('unhandledRejection', (e) => log(`İşlenmeyen hata: ${e && e.message ? e.message : e}`, 'warn'));
