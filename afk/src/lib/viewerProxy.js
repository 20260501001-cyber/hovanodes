'use strict';
/**
 * /viewer/<botId>/... isteklerini botun worker'ındaki görüntü sunucusuna (127.0.0.1:port) aktarır.
 * Sadece botun sahibi (planında canlı görüntü varsa) ve adminler erişebilir.
 */
const http = require('http');
const net = require('net');
const db = require('../db');
const config = require('../config');
const plans = require('../plans');
const { sessionFromCookie } = require('./web');
const { manager } = require('../bots/manager');

const PATH_RE = /^\/viewer\/(\d+)(\/|$)/;

function authorize(userId, botId) {
  if (!userId) return null;
  const user = db.get('SELECT id, role, banned, plan, plan_expires FROM users WHERE id = ?', userId);
  if (!user || user.banned) return null;
  const bot = db.get('SELECT id, user_id FROM bots WHERE id = ?', botId);
  if (!bot) return null;
  const isAdmin = user.role === 'admin';
  if (bot.user_id !== user.id && !isAdmin) return null;
  if (!isAdmin && !plans.planOf(user).viewer) return null;
  return manager.viewerPort(botId);
}

function httpMiddleware(req, res) {
  const m = req.path.match(PATH_RE);
  if (!m) return undefined;
  const botId = Number(m[1]);
  if (!m[2]) return res.redirect(`/viewer/${botId}/`, 302);

  res.removeHeader('Content-Security-Policy');
  res.removeHeader('X-Frame-Options');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");

  const port = authorize(req.session.uid, botId);
  if (!port) return res.send(404, 'Viewer not running', 'text/plain; charset=utf-8');

  return new Promise((resolve) => {
    const headers = { ...req.headers };
    delete headers.cookie;
    headers.host = `127.0.0.1:${port}`;
    if (req.rawBody) headers['content-length'] = String(req.rawBody.length);
    const up = http.request({ host: '127.0.0.1', port, method: req.method, path: req.url, headers }, (ur) => {
      const h = { ...ur.headers };
      delete h['x-frame-options'];
      delete h['content-security-policy'];
      delete h['set-cookie'];
      res.writeHead(ur.statusCode || 502, h);
      ur.pipe(res);
      ur.on('end', resolve);
      ur.on('error', resolve);
    });
    up.on('error', () => {
      if (!res.headersSent) res.send(502, 'Viewer unavailable', 'text/plain; charset=utf-8');
      else res.end();
      resolve();
    });
    req.on('close', () => up.destroy());
    up.end(req.rawBody && req.rawBody.length ? req.rawBody : undefined);
  });
}

function handleUpgrade(req, socket, head) {
  const deny = (code, text) => {
    try { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch { /* ignore */ }
    socket.destroy();
  };
  const m = String(req.url || '').match(PATH_RE);
  if (!m) return deny(404, 'Not Found');
  const origin = req.headers.origin;
  if (origin && origin !== config.ORIGIN) return deny(403, 'Forbidden');
  const sess = sessionFromCookie(req.headers.cookie);
  const port = authorize(sess && sess.uid, Number(m[1]));
  if (!port) return deny(403, 'Forbidden');

  const up = net.connect(port, '127.0.0.1', () => {
    let raw = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (/^cookie$/i.test(req.rawHeaders[i])) continue;
      raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    }
    up.write(raw + '\r\n');
    if (head && head.length) up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.setNoDelay(true);
  socket.setNoDelay(true);
  socket.setTimeout(0);
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
  socket.on('close', () => up.destroy());
  up.on('close', () => socket.destroy());
  return undefined;
}

module.exports = { httpMiddleware, handleUpgrade };
