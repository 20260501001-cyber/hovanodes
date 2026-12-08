'use strict';
/**
 * Yol bulma (mineflayer-pathfinder): koordinata git, oyuncu takip et, AFK noktasına dön.
 * Güvenlik: blok kırma ve blok koyarak kule/köprü kapalı — bot sunucuda hiçbir şeyi değiştirmez.
 */
let lib = null;
function load() {
  if (lib !== null) return lib;
  try { lib = require('mineflayer-pathfinder'); } catch { lib = false; }
  return lib;
}

const MAX_DIST = 5000;

function createPathing(bot, { log, onChange }) {
  let ready = false;
  let state = null; // { mode: 'goto'|'home'|'follow', target, started }
  let followTimer = null;
  const waiters = [];

  function settle(ok) {
    while (waiters.length) waiters.shift()(ok);
  }

  function init() {
    if (ready) return true;
    const L = load();
    if (!L) { log('Yol bulma paketi (mineflayer-pathfinder) kurulu değil.', 'warn'); return false; }
    try {
      bot.loadPlugin(L.pathfinder);
      const mv = new L.Movements(bot);
      mv.canDig = false;
      mv.allow1by1towers = false;
      mv.scafoldingBlocks = [];
      mv.allowParkour = true;
      mv.allowSprinting = true;
      if ('canOpenDoors' in mv) mv.canOpenDoors = true;
      bot.pathfinder.setMovements(mv);
      bot.pathfinder.thinkTimeout = 4000;
      bot.pathfinder.tickTimeout = 25;
      bot.on('goal_reached', () => {
        if (!state || state.mode === 'follow') return;
        log(state.mode === 'home' ? 'AFK noktasına varıldı.' : 'Hedefe varıldı.', 'ok');
        state = null;
        settle(true);
        onChange();
      });
      bot.on('path_update', (r) => {
        if (!state || !r || r.status !== 'noPath' || state.mode === 'follow') return;
        log('Hedefe yol bulunamadı (engel, kapalı alan ya da çok uzak).', 'warn');
        stop();
      });
      ready = true;
      return true;
    } catch (e) {
      log(`Yol bulma başlatılamadı: ${e.message}`, 'warn');
      lib = false;
      return false;
    }
  }

  function dist(a) {
    const p = bot.entity && bot.entity.position;
    if (!p || !a) return null;
    return Math.round(Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z));
  }

  function goto(x, y, z, mode = 'goto') {
    const target = { x: Math.floor(x) + 0.5, y: Math.floor(y), z: Math.floor(z) + 0.5 };
    const d = dist(target);
    if (d !== null && d > MAX_DIST) { log(`Hedef çok uzak (${d} blok, en fazla ${MAX_DIST}).`, 'warn'); return false; }
    if (!init()) return false;
    stopFollow();
    settle(false);
    state = { mode, target, started: Date.now() };
    bot.pathfinder.setGoal(new (load().goals.GoalNear)(target.x, target.y, target.z, 1));
    log(`${mode === 'home' ? 'AFK noktasına' : 'Hedefe'} gidiliyor: ${Math.floor(x)} ${Math.floor(y)} ${Math.floor(z)}${d !== null ? ` (${d} blok)` : ''}`);
    onChange();
    return true;
  }

  function follow(name) {
    const p = bot.players && bot.players[name];
    if (!p || !p.entity) { log(`${name} görüş mesafesinde değil.`, 'warn'); return false; }
    if (!init()) return false;
    stopFollow();
    settle(false);
    state = { mode: 'follow', target: name, started: Date.now() };
    bot.pathfinder.setGoal(new (load().goals.GoalFollow)(p.entity, 2), true);
    log(`${name} takip ediliyor.`);
    followTimer = setInterval(() => {
      const q = bot.players && bot.players[name];
      if (!q || !q.entity) { log(`${name} görüş mesafesinden çıktı, takip bırakıldı.`, 'warn'); stop(); }
    }, 2000);
    onChange();
    return true;
  }

  function stopFollow() {
    if (followTimer) { clearInterval(followTimer); followTimer = null; }
  }

  function stop(quiet) {
    stopFollow();
    if (ready) { try { bot.pathfinder.setGoal(null); } catch { /* ignore */ } }
    try { bot.clearControlStates(); } catch { /* ignore */ }
    const was = state;
    state = null;
    settle(false);
    if (was) { if (!quiet) log('Yol bulma durduruldu.'); onChange(); }
  }

  /** Makrolar için: hedefe varınca (ya da süre dolunca) biter. */
  function wait(ms) {
    if (!state) return Promise.resolve(true);
    return new Promise((resolve) => {
      const t = setTimeout(() => { const i = waiters.indexOf(done); if (i >= 0) waiters.splice(i, 1); resolve(false); }, ms);
      const done = (ok) => { clearTimeout(t); resolve(ok); };
      waiters.push(done);
    });
  }

  function info() {
    if (!state) return null;
    if (state.mode === 'follow') {
      const q = bot.players && bot.players[state.target];
      return { mode: 'follow', target: state.target, dist: q && q.entity ? dist(q.entity.position) : null };
    }
    return { mode: state.mode, target: { x: Math.floor(state.target.x), y: state.target.y, z: Math.floor(state.target.z) }, dist: dist(state.target) };
  }

  return { goto, follow, stop, wait, info, active: () => Boolean(state), available: () => Boolean(load()), dist };
}

module.exports = { createPathing, MAX_DIST };
