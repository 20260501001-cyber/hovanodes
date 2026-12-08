'use strict';
/**
 * Eşya/blok dokuları — /mc-assets/<sürüm>/...
 *   /mc-assets/1.21.4/items/diamond_sword.png
 *   /mc-assets/1.21.4/blocks/stone.png
 *   /mc-assets/1.21.4/items_textures.json
 *
 * Kaynak sırası:
 *   1) prismarine-viewer paketi  (node_modules/prismarine-viewer/public/textures/<sürüm>/)
 *   2) minecraft-assets paketi   (kuruluysa)
 *   3) yerel önbellek            (data/mc-assets/<sürüm>/)
 *   4) uzaktan yedek             (GitHub / jsDelivr; indirilen dosya önbelleğe yazılır)
 * İstenen sürümde dosya yoksa diğer sürümlerde aranır (doku adları sürümler arasında çoğunlukla aynıdır).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const config = require('../config');

const RE = /^\/mc-assets\/([0-9]+(?:\.[0-9]+){1,2})\/(?:(items|blocks)\/([a-z0-9_]+)\.png|(items_textures|blocks_textures)\.json)$/;
const CACHE_DIR = path.join(config.DATA_DIR, 'mc-assets');
const REMOTE_ON = process.env.MC_ASSETS_REMOTE !== '0';
const REMOTE = (process.env.MC_ASSETS_URL ? [process.env.MC_ASSETS_URL] : [])
  .concat([
    'https://raw.githubusercontent.com/PrismarineJS/minecraft-assets/master/data/{v}/{p}',
    'https://cdn.jsdelivr.net/gh/PrismarineJS/minecraft-assets@master/data/{v}/{p}',
    'https://fastly.jsdelivr.net/gh/PrismarineJS/minecraft-assets@master/data/{v}/{p}',
  ]);
const MAX_BYTES = 2 * 1024 * 1024;

let roots = null;
function findRoots() {
  if (roots) return roots;
  roots = [];
  const tryRoot = (name, fn) => {
    try {
      const dir = fn();
      if (dir && fs.existsSync(dir)) roots.push({ name, dir });
    } catch { /* paket yok */ }
  };
  tryRoot('prismarine-viewer', () => path.join(path.dirname(require.resolve('prismarine-viewer/package.json')), 'public', 'textures'));
  tryRoot('minecraft-assets', () => path.join(path.dirname(require.resolve('minecraft-assets/package.json')), 'minecraft-assets', 'data'));
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  roots.push({ name: 'cache', dir: CACHE_DIR });
  return roots;
}

// ---------- Sürüm yardımcıları ----------
const cmpVer = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
};
let verCache = null;
let verCacheAt = 0;
/** Yerelde items_textures.json'u olan sürümler (yeniden eskiye). */
function localVersions() {
  if (verCache && Date.now() - verCacheAt < 60000) return verCache;
  const set = new Set();
  for (const r of findRoots()) {
    let list = [];
    try { list = fs.readdirSync(r.dir); } catch { /* ignore */ }
    for (const v of list) {
      if (/^[0-9]+(\.[0-9]+){1,2}$/.test(v) && fs.existsSync(path.join(r.dir, v, 'items_textures.json'))) set.add(v);
    }
  }
  verCache = [...set].sort((a, b) => cmpVer(b, a));
  verCacheAt = Date.now();
  return verCache;
}
/** İstenen sürüme en yakın sürümler: önce kendisi, sonra eşit/küçükler (yeniden eskiye), sonra büyükler. */
function nearby(v) {
  const vs = localVersions().filter((x) => x !== v);
  const lower = vs.filter((x) => cmpVer(x, v) < 0);
  const higher = vs.filter((x) => cmpVer(x, v) > 0).reverse();
  return [v, ...lower, ...higher];
}

/**
 * Bir Minecraft sürümü için kullanılacak doku sürümü.
 * prismarine-viewer'ın eşlemesini kullanır; yoksa yerelde en yakın sürümü seçer.
 */
function assetsFor(mcVersion) {
  const v = String(mcVersion || '');
  if (!/^[0-9]+(\.[0-9]+){1,2}$/.test(v)) return null;
  let pv = null;
  try { pv = require('prismarine-viewer/viewer/lib/version').getVersion(v); } catch { /* ignore */ }
  const local = localVersions();
  if (pv && (local.includes(pv) || !local.length)) return pv;
  if (local.includes(v)) return v;
  const lower = local.find((x) => cmpVer(x, v) <= 0);
  return lower || local[local.length - 1] || pv || v.split('.').slice(0, 2).join('.');
}

// ---------- Dosya çözümleme ----------
const resolved = new Map(); // "v/rel" -> mutlak yol | '' (yok)
function localFile(v, rel) {
  const key = v + '/' + rel;
  if (resolved.has(key)) {
    const hit = resolved.get(key);
    if (hit === '' || fs.existsSync(hit)) return hit;
  }
  let found = '';
  for (const r of findRoots()) {
    const f = path.join(r.dir, v, rel);
    if (fs.existsSync(f)) { found = f; break; }
  }
  if (resolved.size > 20000) resolved.clear();
  if (found) resolved.set(key, found);
  return found;
}

// ---------- Uzaktan yedek ----------
const miss = new Map(); // "v/rel" -> zaman (bulunamadı)
const hostDownUntil = new Map();
const inflight = new Map();
let active = 0;
const waiters = [];
function slot() {
  if (active < 6) { active++; return Promise.resolve(); }
  return new Promise((res) => waiters.push(res));
}
function release() {
  const next = waiters.shift();
  if (next) next(); else active--;
}

function get(url, redirects = 2) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 7000, headers: { 'User-Agent': 'HovaAFK' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume();
        return get(new URL(res.headers.location, url).toString(), redirects - 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); const e = new Error(`HTTP ${res.statusCode}`); e.status = res.statusCode; return reject(e); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(new Error('too large')); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function validBody(rel, buf) {
  if (rel.endsWith('.png')) return buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47;
  try { return Array.isArray(JSON.parse(buf.toString('utf8'))); } catch { return false; }
}

async function remoteFetch(v, rel) {
  if (!REMOTE_ON) return '';
  const key = v + '/' + rel;
  const t = miss.get(key);
  if (t && Date.now() - t < 30 * 60 * 1000) return '';
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    await slot();
    try {
      let notFound = 0;
      let tried = 0;
      for (const tpl of REMOTE) {
        const host = tpl.split('/')[2];
        if ((hostDownUntil.get(host) || 0) > Date.now()) continue;
        tried++;
        try {
          const buf = await get(tpl.replace('{v}', v).replace('{p}', rel));
          if (!validBody(rel, buf)) { notFound++; continue; }
          const out = path.join(CACHE_DIR, v, rel);
          fs.mkdirSync(path.dirname(out), { recursive: true });
          const tmp = out + '.' + process.pid + '.tmp';
          fs.writeFileSync(tmp, buf);
          fs.renameSync(tmp, out);
          if (rel.endsWith('.json')) verCache = null;
          return out;
        } catch (e) {
          if (e.status === 404) notFound++;
          else hostDownUntil.set(host, Date.now() + 10 * 60 * 1000); // erişilemiyor: 10 dk atla
        }
      }
      if (tried && notFound === tried) miss.set(key, Date.now());
      else if (!tried) miss.set(key, Date.now() - 25 * 60 * 1000); // tüm sunucular kapalı: 5 dk sonra tekrar dene
      return '';
    } finally {
      release();
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

/** Uzaktan indirmeye izin verilen sürümler. */
function remoteVersionOk(v) {
  try {
    const sv = require('prismarine-viewer/viewer/lib/version').supportedVersions;
    if (Array.isArray(sv) && sv.includes(v)) return true;
  } catch { /* ignore */ }
  return localVersions().includes(v) || /^1\.(8|9|1[0-9]|2[0-9])(\.[0-9]{1,2})?$/.test(v);
}

/** Bir sürümde gerçekten var olan doku dosyaları (uzaktan yalnızca bunlar indirilir). */
const known = new Map();
async function knownNames(v) {
  if (known.has(v)) return known.get(v);
  const set = new Set();
  for (const j of ['items_textures.json', 'blocks_textures.json']) {
    let f = localFile(v, j);
    if (!f) f = await remoteFetch(v, j);
    if (!f) continue;
    try {
      for (const e of JSON.parse(fs.readFileSync(f, 'utf8'))) {
        // Blok eşyaları istemcide küp olarak çizilir: <ad>_top / _side / _front yüzleri istenir
        if (j === 'blocks_textures.json' && e && /^[a-z0-9_]+$/.test(e.name || '')) {
          for (const sfx of ['', '_side', '_top', '_front']) set.add(`blocks/${e.name}${sfx}.png`);
        }
        const tx = String((e && e.texture) || '').replace(/^minecraft:/, '');
        const mm = tx.match(/^(items?|blocks?)\/([a-z0-9_]+)$/);
        if (!mm) continue;
        const kind = mm[1].startsWith('block') ? 'blocks' : 'items';
        set.add(`${kind}/${mm[2]}.png`);
        if (kind === 'blocks') {
          const base = mm[2].replace(/_(top|bottom|front|side|end)$/, '');
          for (const sfx of ['', '_side', '_top', '_front', '_end', '_bottom']) set.add(`blocks/${base}${sfx}.png`);
        }
      }
    } catch { /* bozuk json */ }
  }
  if (set.size) known.set(v, set);
  return set;
}

/**
 * Dosyayı bul: istenen sürüm → yakın sürümler (yerel) → uzaktan (yalnızca giriş yapmış kullanıcı için).
 * Eşya PNG'si yoksa aynı adlı blok dokusu denenir.
 */
async function resolveFile(v, rel, allowRemote) {
  const alts = [rel];
  const m = rel.match(/^items\/([a-z0-9_]+)\.png$/);
  if (m) alts.push(`blocks/${m[1]}.png`);
  for (const r of alts) {
    const f = localFile(v, r);
    if (f) return f;
  }
  for (const r of alts) {
    for (const ov of nearby(v).slice(1)) {
      const f = localFile(ov, r);
      if (f) return f;
    }
  }
  if (!allowRemote || !REMOTE_ON || !remoteVersionOk(v)) return '';
  if (rel.endsWith('.json')) return remoteFetch(v, rel);
  const names = await knownNames(v);
  for (const r of alts) {
    if (!names.has(r)) continue;
    const f = await remoteFetch(v, r);
    if (f) return f;
  }
  return '';
}

function middleware(req, res) {
  if (!req.path.startsWith('/mc-assets/')) return undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.send(405, 'Method not allowed', 'text/plain');
  const m = req.path.match(RE);
  if (!m) return res.send(404, 'Not found', 'text/plain');
  const v = m[1];
  const rel = m[2] ? `${m[2]}/${m[3]}.png` : `${m[4]}.json`;
  return resolveFile(v, rel, Boolean(req.user)).then((file) => new Promise((resolve) => {
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=600' }); res.end('Not found'); return resolve(); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.send(404, 'Not found', 'text/plain'); return resolve(); }
      res.writeHead(200, {
        'Content-Type': m[2] ? 'image/png' : 'application/json; charset=utf-8',
        'Content-Length': st.size,
        'Cache-Control': 'public, max-age=604800',
      });
      if (req.method === 'HEAD') { res.end(); return resolve(); }
      const s = fs.createReadStream(file);
      s.pipe(res);
      s.on('end', resolve);
      s.on('error', () => { res.end(); resolve(); });
    });
  })).catch(() => { if (!res.headersSent) res.send(500, 'Error', 'text/plain'); });
}

/** Başlangıç teşhisi (günlüğe yazılır). */
function describe() {
  const rs = findRoots().filter((r) => r.name !== 'cache' || localVersions().length);
  const vs = localVersions();
  const src = rs.filter((r) => r.name !== 'cache').map((r) => r.name).join(', ') || 'yok';
  return `kaynak: ${src} · yerel sürümler: ${vs.length ? vs.slice(0, 6).join(', ') + (vs.length > 6 ? '…' : '') : 'YOK'} · uzaktan yedek: ${REMOTE_ON ? 'açık' : 'kapalı'}`;
}

module.exports = { middleware, assetsFor, localVersions, describe };
