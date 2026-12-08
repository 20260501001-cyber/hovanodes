'use strict';
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

const db = new DatabaseSync(path.join(config.DATA_DIR, 'hovaafk.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  plan TEXT NOT NULL DEFAULT 'free',
  plan_expires INTEGER,
  lang TEXT,
  banned INTEGER NOT NULL DEFAULT 0,
  reg_ip TEXT,
  created INTEGER NOT NULL,
  last_login INTEGER,
  paddle_customer TEXT,
  paddle_sub TEXT,
  sub_status TEXT,
  paddle_cancel_url TEXT,
  paddle_update_url TEXT
);

CREATE TABLE IF NOT EXISTS servers (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 25565,
  version TEXT NOT NULL DEFAULT 'auto',
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bots (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  server_id INTEGER REFERENCES servers(id) ON DELETE SET NULL,
  auth TEXT NOT NULL,
  username TEXT NOT NULL,
  mc_name TEXT,
  label TEXT,
  proxy TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  auto_reconnect INTEGER NOT NULL DEFAULT 1,
  reconnect_delay INTEGER NOT NULL DEFAULT 15,
  anti_afk INTEGER NOT NULL DEFAULT 1,
  webhook TEXT,
  webhook_events TEXT NOT NULL DEFAULT 'connect,disconnect,death',
  started INTEGER,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS macros (
  id INTEGER PRIMARY KEY,
  bot_id INTEGER NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trig TEXT NOT NULL,
  trig_value TEXT,
  actions TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  ref TEXT UNIQUE,
  plan TEXT NOT NULL,
  period TEXT NOT NULL,
  amount REAL,
  currency TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created INTEGER NOT NULL,
  paid INTEGER,
  meta TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bots_user ON bots(user_id);
CREATE INDEX IF NOT EXISTS idx_servers_user ON servers(user_id);
CREATE INDEX IF NOT EXISTS idx_macros_bot ON macros(bot_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires);
`);

// Sonradan eklenen kolonlar (mevcut kurulumlar için)
for (const sql of [
  'ALTER TABLE orders ADD COLUMN ext_id TEXT',
  'ALTER TABLE bots ADD COLUMN auto_eat INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE bots ADD COLUMN eat_threshold INTEGER NOT NULL DEFAULT 14',
  'ALTER TABLE bots ADD COLUMN auto_attack INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE bots ADD COLUMN attack_mode TEXT NOT NULL DEFAULT 'hostile'",
  'ALTER TABLE bots ADD COLUMN attack_interval INTEGER NOT NULL DEFAULT 650',
  'ALTER TABLE bots ADD COLUMN auto_fish INTEGER NOT NULL DEFAULT 0',
  // AFK noktası (pathfinding)
  'ALTER TABLE bots ADD COLUMN home_x REAL',
  'ALTER TABLE bots ADD COLUMN home_y REAL',
  'ALTER TABLE bots ADD COLUMN home_z REAL',
  'ALTER TABLE bots ADD COLUMN home_dim TEXT',
  'ALTER TABLE bots ADD COLUMN return_home INTEGER NOT NULL DEFAULT 0',
]) {
  try { db.exec(sql); } catch { /* zaten var */ }
}
db.exec(`
CREATE INDEX IF NOT EXISTS idx_orders_ext ON orders(ext_id);

-- İstatistik: dakikalık örnekler (7 gün), günlük özet (1 yıl), olaylar (30 gün), sistem örnekleri (30 gün)
CREATE TABLE IF NOT EXISTS bot_samples (
  bot_id INTEGER NOT NULL,
  t INTEGER NOT NULL,
  ping INTEGER,
  health REAL,
  food REAL,
  players INTEGER
);
CREATE INDEX IF NOT EXISTS idx_samples_bot_t ON bot_samples(bot_id, t);

CREATE TABLE IF NOT EXISTS bot_daily (
  bot_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  online_sec INTEGER NOT NULL DEFAULT 0,
  disconnects INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bot_id, day)
);

CREATE TABLE IF NOT EXISTS bot_events (
  id INTEGER PRIMARY KEY,
  bot_id INTEGER NOT NULL,
  t INTEGER NOT NULL,
  kind TEXT NOT NULL,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_bot_t ON bot_events(bot_id, t);

CREATE TABLE IF NOT EXISTS system_samples (
  t INTEGER PRIMARY KEY,
  running INTEGER NOT NULL,
  online INTEGER NOT NULL,
  mem_free INTEGER
);

-- Zamanlayıcı
CREATE TABLE IF NOT EXISTS bot_schedules (
  id INTEGER PRIMARY KEY,
  bot_id INTEGER NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
  days INTEGER NOT NULL DEFAULT 127,
  start_at TEXT,
  stop_at TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_fired TEXT,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sched_bot ON bot_schedules(bot_id);
`);

const cache = new Map();
function stmt(sql) {
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}

const q = {
  get: (sql, ...a) => stmt(sql).get(...a),
  all: (sql, ...a) => stmt(sql).all(...a),
  run: (sql, ...a) => stmt(sql).run(...a),
  tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  },
};

module.exports = { db, ...q };
