'use strict';
/** Server-Sent Events hub. Kanal anahtarları: 'bot:ID', 'user:ID', 'admin' */
const channels = new Map();

function open(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  req.socket.setKeepAlive(true);
  req.socket.setTimeout(0);
}

function send(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function subscribe(key, req, res) {
  let set = channels.get(key);
  if (!set) { set = new Set(); channels.set(key, set); }
  set.add(res);
  const cleanup = () => {
    set.delete(res);
    if (!set.size) channels.delete(key);
  };
  req.on('close', cleanup);
  res.on('error', cleanup);
}

function publish(key, event, data) {
  const set = channels.get(key);
  if (!set) return;
  for (const res of set) send(res, event, data);
}

function hasSubscribers(key) {
  return channels.has(key);
}

setInterval(() => {
  for (const set of channels.values()) for (const res of set) if (!res.writableEnded) res.write(': ping\n\n');
}, 25000).unref();

module.exports = { open, send, subscribe, publish, hasSubscribers };
