'use strict';
/**
 * Küçük, bağımlılıksız HTTP çatısı: router, body parser, cookie, session, statik dosya.
 */
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const db = require('../db');
const config = require('../config');
const { token } = require('./security');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const SESSION_COOKIE = 'hafk_sid';
const SESSION_TTL = 30 * 24 * 3600 * 1000;
const ANON_TTL = 24 * 3600 * 1000;

function parseCookies(h) {
  const out = {};
  if (!h) return out;
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { out[k] = part.slice(i + 1).trim(); }
  }
  return out;
}

function serializeCookie(name, value, o = {}) {
  let s = `${name}=${encodeURIComponent(value)}; Path=${o.path || '/'}`;
  if (o.maxAge !== undefined) s += `; Max-Age=${Math.floor(o.maxAge / 1000)}`;
  if (o.httpOnly !== false) s += '; HttpOnly';
  s += `; SameSite=${o.sameSite || 'Lax'}`;
  if (config.SECURE_COOKIES) s += '; Secure';
  return s;
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// ---------- Session ----------
function loadSession(req) {
  const sid = req.cookies[SESSION_COOKIE];
  req.sid = null;
  req.session = {};
  if (sid && /^[a-f0-9]{64}$/.test(sid)) {
    const row = db.get('SELECT data, expires FROM sessions WHERE id = ?', sid);
    if (row && row.expires > Date.now()) {
      req.sid = sid;
      try { req.session = JSON.parse(row.data); } catch { req.session = {}; }
    }
  }
  req._sessionSnapshot = JSON.stringify(req.session);
}

function attachSessionPersistence(req, res) {
  const origWriteHead = res.writeHead;
  res.writeHead = function (...args) {
    const now = JSON.stringify(req.session);
    const hasData = now !== '{}';
    if ((!req.sid && hasData) || req._rotateSession) {
      if (req.sid && req._rotateSession) db.run('DELETE FROM sessions WHERE id = ?', req.sid);
      req.sid = token(32);
      req._rotateSession = false;
      req._forceSave = true;
    }
    if (req.sid && (req._forceSave || now !== req._sessionSnapshot || req._destroySession)) {
      if (req._destroySession) {
        db.run('DELETE FROM sessions WHERE id = ?', req.sid);
        this.appendHeader('Set-Cookie', serializeCookie(SESSION_COOKIE, '', { maxAge: 0 }));
      } else {
        const ttl = req.session.uid ? SESSION_TTL : ANON_TTL;
        db.run('INSERT INTO sessions(id, data, expires) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, expires=excluded.expires',
          req.sid, now, Date.now() + ttl);
        this.appendHeader('Set-Cookie', serializeCookie(SESSION_COOKIE, req.sid, { maxAge: ttl }));
      }
      req._sessionSnapshot = now;
      req._forceSave = false;
    }
    return origWriteHead.apply(this, args);
  };
}

setInterval(() => db.run('DELETE FROM sessions WHERE expires < ?', Date.now()), 3600 * 1000).unref();

// ---------- Response helpers ----------
function augment(req, res) {
  res.send = (status, body, type = 'text/html; charset=utf-8', headers = {}) => {
    if (res.writableEnded) return;
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    res.writeHead(status, { 'Content-Type': type, 'Content-Length': buf.length, ...headers });
    res.end(req.method === 'HEAD' ? undefined : buf);
  };
  res.html = (body, status = 200) => res.send(status, String(body));
  res.json = (obj, status = 200) => res.send(status, JSON.stringify(obj), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });
  res.redirect = (loc, status = 303) => { if (!res.writableEnded) { res.writeHead(status, { Location: loc }); res.end(); } };
  res.cookie = (name, val, opts) => res.appendHeader('Set-Cookie', serializeCookie(name, val, opts));
  req.regenerateSession = () => { req._rotateSession = true; };
  req.destroySession = () => { req._destroySession = true; req.session = {}; };
}

// ---------- Static ----------
function serveStatic(dir, prefix) {
  const root = path.resolve(dir);
  return (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return;
    if (!req.path.startsWith(prefix)) return;
    let rel;
    try { rel = decodeURIComponent(req.path.slice(prefix.length)); } catch { return; }
    const file = path.resolve(root, '.' + path.sep + rel);
    if (!file.startsWith(root + path.sep)) return;
    let st;
    try { st = fs.statSync(file); } catch { return; }
    if (!st.isFile()) return;
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const cache = req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': cache });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  };
}

// ---------- App ----------
class App {
  constructor() {
    this.middleware = [];
    this.routes = [];
    this.notFound = (req, res) => res.html('Not found', 404);
    this.onError = (err, req, res) => res.html('Server error', 500);
  }

  use(fn) { this.middleware.push(fn); }

  route(method, pattern, ...handlers) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/\/:(\w+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handlers });
  }
  get(p, ...h) { this.route('GET', p, ...h); }
  post(p, ...h) { this.route('POST', p, ...h); }

  async handle(req, res) {
    augment(req, res);
    const done = () => res.writableEnded || res.headersSent;
    try {
      const url = new URL(req.url, 'http://x');
      req.path = url.pathname.replace(/\/{2,}/g, '/');
      req.query = Object.fromEntries(url.searchParams);
      req.cookies = parseCookies(req.headers.cookie);
      req.ip = (req.headers['x-real-ip'] || req.socket.remoteAddress || '').toString().replace(/^::ffff:/, '');
      req.body = {};

      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
        req.rawBody = await readBody(req);
        const ct = String(req.headers['content-type'] || '');
        if (ct.includes('application/json')) {
          try { req.body = JSON.parse(req.rawBody.toString('utf8') || '{}'); } catch { return res.json({ error: 'bad_json' }, 400); }
        } else if (ct.includes('application/x-www-form-urlencoded')) {
          req.body = Object.fromEntries(new URLSearchParams(req.rawBody.toString('utf8')));
        }
        if (!req.body || typeof req.body !== 'object') req.body = {};
      }

      loadSession(req);
      attachSessionPersistence(req, res);

      for (const mw of this.middleware) {
        await mw(req, res);
        if (done()) return;
      }

      const method = req.method === 'HEAD' ? 'GET' : req.method;
      for (const r of this.routes) {
        if (r.method !== method) continue;
        const m = req.path.match(r.re);
        if (!m) continue;
        req.params = {};
        r.keys.forEach((k, i) => { req.params[k] = decodeURIComponent(m[i + 1]); });
        for (const h of r.handlers) {
          await h(req, res);
          if (done()) return;
        }
        return;
      }
      await this.notFound(req, res);
    } catch (err) {
      if (err && err.status === 413) return res.send(413, 'Payload too large', 'text/plain');
      console.error('[http]', req.method, req.url, err);
      if (!res.headersSent) await this.onError(err, req, res);
      else res.end();
    }
  }
}

/** Upgrade (WebSocket) istekleri için cookie'den session verisi */
function sessionFromCookie(cookieHeader) {
  const sid = parseCookies(cookieHeader)[SESSION_COOKIE];
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
  const row = db.get('SELECT data, expires FROM sessions WHERE id = ?', sid);
  if (!row || row.expires < Date.now()) return null;
  try { return JSON.parse(row.data); } catch { return null; }
}

module.exports = { App, serveStatic, parseCookies, sessionFromCookie };
