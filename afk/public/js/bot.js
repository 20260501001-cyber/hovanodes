(function () {
  'use strict';
  var t = H.t;
  var D = H.data;
  var bot = D.bot;
  var plan = D.plan;
  var $ = function (id) { return document.getElementById(id); };
  var st = { status: 'stopped', since: null, stats: null, inventory: [], cursor: null, players: [], window: null, msa: null, lastError: null, nextRetry: null };
  var macros = [];
  var View = null; // canlı görüntü modülü (aşağıda)

  // ---------- Eşya dokuları (sürümün Minecraft dokuları) ----------
  var Icons = (function () {
    var ver = null;
    var map = null;
    var TINT = /^(grass_block|short_grass|grass|tall_grass|fern|large_fern|vine|lily_pad|oak_leaves|jungle_leaves|acacia_leaves|dark_oak_leaves|mangrove_leaves|spruce_leaves|birch_leaves|sugar_cane)$/;
    function setVersion(v) {
      if (!v || v === ver) return;
      ver = v;
      map = null;
      fetch('/mc-assets/' + encodeURIComponent(v) + '/items_textures.json', { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .then(function (arr) {
          map = {};
          (arr || []).forEach(function (e) { if (e && e.name) map[e.name] = e.texture; });
          rerenderAll();
        })
        .catch(function () { map = {}; rerenderAll(); });
    }
    function tex(name) {
      if (!map || !name || !/^[a-z0-9_]+$/.test(name) || name === 'air') return null;
      var tx = map[name];
      // Eşlemede yoksa (yeni sürüm eşyası vb.) aynı adlı dokuyu dene; sunucu gerekirse blok dokusuna düşer
      if (!tx || typeof tx !== 'string') return { kind: 'items', file: name };
      tx = tx.replace(/^minecraft:/, '');
      var m = tx.match(/^(items?|blocks?)\/([a-z0-9_]+)$/);
      if (!m) return { kind: 'items', file: name };
      return { kind: /^block/.test(m[1]) ? 'blocks' : 'items', file: m[2] };
    }
    function url(kind, file) { return '/mc-assets/' + ver + '/' + kind + '/' + file + '.png'; }
    // Kafa/kafatası eşyalarının dokusu paket içinde yok (soul_sand yer tutucusu) → hazır 3D kafa görseli
    var HEADS = { player_head: 'MHF_Steve', zombie_head: 'MHF_Zombie', creeper_head: 'MHF_Creeper', skeleton_skull: 'MHF_Skeleton', wither_skeleton_skull: 'MHF_WSkeleton' };
    function html(name, label) {
      if (HEADS[name] && map) return '<img class="ico" src="https://mc-heads.net/head/' + HEADS[name] + '/64" alt="' + H.esc(label || name) + '" draggable="false" referrerpolicy="no-referrer">';
      var tt = tex(name);
      if (!tt) return '';
      var tinted = TINT.test(name);
      if (tt.kind === 'items') {
        return '<img class="ico' + (tinted ? ' tint' : '') + '" src="' + url('items', tt.file) + '" alt="' + H.esc(label || name) + '" draggable="false">';
      }
      // Katmanlı arka plan: ilk bulunan doku üstte kalır, olmayanlar şeffaf geçer
      var layers = function (list) {
        var seen = {};
        return list.filter(function (f) { if (seen[f]) return false; seen[f] = 1; return true; })
          .map(function (f) { return 'url(' + url('blocks', f) + ')'; }).join(', ');
      };
      var base = tt.file.replace(/_(top|bottom|front|side|end)$/, '');
      var top = layers([name + '_top', tt.file, base + '_top']);
      var side = layers([name + '_side', name, base + '_side', base, tt.file]);
      var front = layers([name + '_front', name + '_side', name, base + '_front', base + '_side', base, tt.file]);
      var sideTint = tinted && name !== 'grass_block' ? ' tint' : '';
      return '<span class="cube" aria-label="' + H.esc(label || name) + '"><i class="t' + (tinted ? ' tint' : '') + '" style="background-image:' + top + '"></i>' +
        '<i class="f' + sideTint + '" style="background-image:' + front + '"></i><i class="l' + sideTint + '" style="background-image:' + side + '"></i></span>';
    }
    return { setVersion: setVersion, html: html };
  })();
  function rerenderAll() {
    renderInventory();
    renderWindow();
    renderCraft();
  }
  document.addEventListener('error', function (e) {
    var el = e.target;
    if (!el || el.tagName !== 'IMG') return;
    if (el.classList.contains('head')) { el.style.visibility = 'hidden'; return; }
    if (el.classList.contains('doll')) { el.hidden = true; if (el.parentNode) el.parentNode.classList.add('noskin'); return; }
    if (!el.classList.contains('ico')) return;
    var s = document.createElement('span');
    s.className = 'ico-txt';
    s.textContent = String(el.alt || '').slice(0, 14);
    el.replaceWith(s);
  }, true);

  // ---------- Konsol ----------
  var con = $('console');
  var autoscroll = $('autoscroll');
  var MAX_LINES = 600;
  function ts(t0) {
    var d = new Date(t0 || Date.now());
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function addLines(lines) {
    var frag = document.createDocumentFragment();
    lines.forEach(function (l) {
      var div = document.createElement('div');
      div.className = 'l l-' + l.level;
      div.innerHTML = '<span class="ts">' + ts(l.t) + '</span>' + (l.level === 'chat' ? H.mc(l.text) : H.esc(l.text));
      frag.appendChild(div);
    });
    con.appendChild(frag);
    while (con.childNodes.length > MAX_LINES) con.removeChild(con.firstChild);
    if (autoscroll.checked) con.scrollTop = con.scrollHeight;
    if (View) View.chat(lines);
  }
  $('clear-console').addEventListener('click', function () { con.innerHTML = ''; });

  function cmd(body) {
    return H.api('/api/bots/' + bot.id + '/cmd', body).catch(function (e) { H.toast(e.message, true); });
  }

  $('chat-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('chat-input');
    var text = input.value.trim();
    if (!text) return;
    cmd({ type: 'chat', text: text }).then(function (r) { if (r) input.value = ''; });
  });

  // ---------- Durum ----------
  function renderStatus() {
    var running = st.status !== 'stopped' && st.status !== 'error';
    $('st-dot').className = 'dot s-' + st.status;
    $('st-text').textContent = t('st.' + st.status);
    $('btn-start').hidden = running;
    $('btn-stop').hidden = !running;
    var err = $('err-box');
    if (st.lastError && (st.status === 'error' || st.status === 'reconnecting' || st.status === 'stopped')) {
      err.textContent = st.lastError;
      err.hidden = false;
    } else err.hidden = true;
    renderMsa();
    tick();
  }
  function tick() {
    var ex = $('st-extra');
    if (st.status === 'online' && st.since) { ex.textContent = '· ' + H.dur(Date.now() - st.since); $('v-uptime').textContent = H.dur(Date.now() - st.since); }
    else if (st.status === 'reconnecting' && st.nextRetry) ex.textContent = '· ' + Math.max(0, Math.round((st.nextRetry - Date.now()) / 1000)) + 's';
    else { ex.textContent = ''; $('v-uptime').textContent = '—'; }
  }
  setInterval(tick, 1000);

  function renderMsa() {
    var box = $('msa');
    if (st.msa && st.msa.code) {
      box.hidden = false;
      $('msa-code').textContent = st.msa.code;
      $('msa-uri').href = st.msa.uri || 'https://www.microsoft.com/link';
      $('msa-uri').textContent = (st.msa.uri || 'https://www.microsoft.com/link').replace(/^https?:\/\/(www\.)?/, '');
    } else box.hidden = true;
  }
  $('msa-copy').addEventListener('click', function () {
    if (!st.msa) return;
    navigator.clipboard.writeText(st.msa.code).then(function () { H.toast(t('bot.copied')); });
  });

  $('btn-start').addEventListener('click', function (e) {
    H.busy(e.currentTarget, true);
    var b = e.currentTarget;
    H.api('/api/bots/' + bot.id + '/start', {}).catch(function (x) { H.toast(x.message, true); }).finally(function () { H.busy(b, false); });
  });
  $('btn-stop').addEventListener('click', function (e) {
    var b = e.currentTarget;
    H.busy(b, true);
    H.api('/api/bots/' + bot.id + '/stop', {}).catch(function (x) { H.toast(x.message, true); }).finally(function () { H.busy(b, false); });
  });

  // ---------- İstatistik ----------
  function renderStats() {
    var s = st.stats;
    var set = function (id, v) { $(id).textContent = v; };
    if (!s) {
      ['v-health', 'v-food', 'v-level', 'v-pos', 'v-dim', 'v-ping'].forEach(function (id) { set(id, '—'); });
      ['b-health', 'b-food', 'b-xp'].forEach(function (id) { $(id).style.width = '0'; });
      document.querySelectorAll('[data-toggle],[data-hold]').forEach(function (b) { b.classList.remove('on'); });
      return;
    }
    set('v-health', Math.round(s.health || 0) + '/20');
    set('v-food', Math.round(s.food || 0) + '/20');
    set('v-level', String(s.level || 0));
    $('b-health').style.width = Math.min(100, (s.health || 0) * 5) + '%';
    $('b-food').style.width = Math.min(100, (s.food || 0) * 5) + '%';
    $('b-xp').style.width = Math.round((s.progress || 0) * 100) + '%';
    set('v-pos', s.pos ? Math.round(s.pos.x) + ', ' + Math.round(s.pos.y) + ', ' + Math.round(s.pos.z) : '—');
    set('v-dim', s.dim || '—');
    set('v-ping', s.ping != null ? s.ping + ' ms' : '—');
    set('v-look', (s.yaw || 0) + '°');
    var held = s.held || [];
    document.querySelectorAll('[data-toggle]').forEach(function (b) { b.classList.toggle('on', held.indexOf(b.getAttribute('data-toggle')) >= 0); });
    document.querySelectorAll('[data-hold]').forEach(function (b) { b.classList.toggle('on', Boolean(s.holds && s.holds[b.getAttribute('data-hold')])); });
    renderAuto();
    renderInventory();
    renderNav();
  }

  // ---------- Envanter ----------
  function shortName(n) {
    n = String(n || '');
    return n.length > 16 ? n.slice(0, 15) + '…' : n;
  }
  // Oyuncu kafası: sunucudaki gerçek skin'den 3D kafa (yüz, üst, yan + şapka katmanı)
  function headHtml(item) {
    var u = item.sk && /^[0-9a-f]{16,80}$/.test(item.sk) ? 'https://textures.minecraft.net/texture/' + item.sk : null;
    if (!u) return '';
    var face = function (x, y, hx, hy) {
      return 'background-image:url(' + u + '),url(' + u + ');background-position:' + hx + '% ' + hy + '%,' + x + '% ' + y + '%';
    };
    var c = 100 / 7;
    return '<span class="cube skin" aria-label="' + H.esc(item.d) + '">' +
      '<i class="t" style="' + face(c, 0, 5 * c, 0) + '"></i>' +
      '<i class="f" style="' + face(c, c, 5 * c, c) + '"></i>' +
      '<i class="l" style="' + face(0, c, 4 * c, c) + '"></i></span>';
  }
  function itemVisual(item) {
    var ic = headHtml(item) || Icons.html(item.n, item.d);
    return (ic || '<span class="ico-txt">' + H.esc(shortName(item.d)) + '</span>') +
      (item.c > 1 ? '<span class="qty">' + item.c + '</span>' : '') +
      (item.dur != null ? '<span class="dur"><i style="width:' + Math.round(item.dur * 100) + '%;background:hsl(' + Math.round(item.dur * 120) + ',85%,50%)"></i></span>' : '');
  }
  // MC tarzı ipucu için eşya bilgisi (title yerine; ekran okuyucu için aria-label)
  function tipAttrs(item) {
    return ' data-ti="' + H.esc(item.n) + '" data-tn="' + H.esc(item.d) + '"' + (item.c > 1 ? ' data-tc="' + item.c + '"' : '') +
      (item.e ? ' data-te="1"' : '') + (item.dur != null ? ' data-td="' + item.dur + '"' : '') +
      ' aria-label="' + H.esc(item.d + (item.c > 1 ? ' ×' + item.c : '')) + '"';
  }
  function slotHtml(item, slotNo, extraCls, label) {
    if (!item) return '<button class="slot empty ' + (extraCls || '') + '" data-slot="' + slotNo + '" type="button">' + (label != null ? '<span class="sn">' + label + '</span>' : '') + '</button>';
    return '<button class="slot has-item ' + (item.e ? 'ench ' : '') + (extraCls || '') + '" data-slot="' + slotNo + '" type="button"' + tipAttrs(item) + '>' +
      itemVisual(item) + (label != null ? '<span class="sn">' + label + '</span>' : '') + '</button>';
  }
  var tipEl = null;
  function hideTip() { if (tipEl) tipEl.hidden = true; }
  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest && e.target.closest('[data-ti]');
    if (!el) { hideTip(); return; }
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'mc-tip'; document.body.appendChild(tipEl); }
    tipEl.innerHTML = '';
    var n = document.createElement('div');
    n.className = 'n' + (el.getAttribute('data-te') ? ' ench' : '');
    n.textContent = el.getAttribute('data-tn') + (el.getAttribute('data-tc') ? ' ×' + el.getAttribute('data-tc') : '');
    tipEl.appendChild(n);
    if (el.getAttribute('data-td')) {
      var d = document.createElement('div');
      d.className = 'd';
      d.textContent = t('bot.durability', { n: Math.round(Number(el.getAttribute('data-td')) * 100) });
      tipEl.appendChild(d);
    }
    var id = document.createElement('div');
    id.className = 'id';
    id.textContent = 'minecraft:' + el.getAttribute('data-ti') + (el.getAttribute('data-slot') ? '  #' + el.getAttribute('data-slot') : '');
    tipEl.appendChild(id);
    tipEl.hidden = false;
  });
  document.addEventListener('mousemove', function (e) {
    if (!tipEl || tipEl.hidden) return;
    var x = e.clientX + 14;
    var y = e.clientY - tipEl.offsetHeight - 10;
    if (x + tipEl.offsetWidth > window.innerWidth - 6) x = e.clientX - tipEl.offsetWidth - 14;
    if (y < 6) y = e.clientY + 18;
    tipEl.style.left = x + 'px';
    tipEl.style.top = y + 'px';
  });
  document.addEventListener('mousedown', hideTip);
  function renderInventory() {
    var map = {};
    (st.inventory || []).forEach(function (it) { map[it.s] = it; });
    var sel = st.stats ? st.stats.slot : -1;
    var h = '';
    [5, 6, 7, 8, 45].forEach(function (i) { h += slotHtml(map[i], i, 'armor', t('bot.slot_' + i)); });
    h += '<span></span><span></span><span></span><span></span>';
    for (var i = 9; i <= 35; i++) h += slotHtml(map[i], i, 'main');
    h += '<div class="inv-sep"></div>';
    for (var j = 36; j <= 44; j++) h += slotHtml(map[j], j, 'hot' + (j - 36 === sel ? ' sel' : ''), j - 35);
    $('inv').innerHTML = h;
    if (moveFrom != null) document.querySelectorAll('.inv .slot[data-slot="' + moveFrom + '"]').forEach(function (x) { x.classList.add('moving'); });
    if (View) View.hud();
  }
  // Envanterde eşya menüsü ve taşıma
  var moveFrom = null;
  var menu = $('item-menu');
  function invItem(n) {
    for (var i = 0; i < (st.inventory || []).length; i++) if (st.inventory[i].s === n) return st.inventory[i];
    return null;
  }
  function closeMenu() { menu.hidden = true; }
  function setMoving(n) {
    moveFrom = n;
    document.querySelectorAll('.slot.moving').forEach(function (x) { x.classList.remove('moving'); });
    if (n != null) {
      document.querySelectorAll('.inv .slot[data-slot="' + n + '"]').forEach(function (x) { x.classList.add('moving'); });
      H.toast(t('bot.move_hint'));
    }
  }
  var ARMOR_SLOT = { 5: 'head', 6: 'torso', 7: 'legs', 8: 'feet', 45: 'off-hand' };
  function openItemMenu(n, anchor) {
    var it = invItem(n);
    var acts = [];
    if (n >= 36 && n <= 44) acts.push(['select', t('item.select')]);
    if (it) {
      if (n !== 45) acts.push(['hand', t('item.hand')]);
      if (n !== 45) acts.push(['offhand', t('item.offhand')]);
      if (it.a && !ARMOR_SLOT[n]) acts.push(['wear', t('item.wear')]);
      if (ARMOR_SLOT[n]) acts.push(['unwear', t('item.unwear')]);
      if (it.f) acts.push(['eat', t('item.eat')]);
      acts.push(['move', t('item.move')]);
      if (it.c > 1) acts.push(['drop_one', t('item.drop_one')]);
      acts.push(['drop', t('item.drop')]);
    }
    if (!acts.length) return;
    menu.innerHTML = (it ? '<div class="im-title"><span class="slot has-item mini">' + itemVisual(it) + '</span><span>' + H.esc(it.d) + (it.c > 1 ? ' ×' + it.c : '') + '</span></div>' : '') +
      acts.map(function (a) { return '<button type="button" data-im="' + a[0] + '">' + H.esc(a[1]) + '</button>'; }).join('');
    menu.setAttribute('data-slot', n);
    var host = anchor.closest('.stage') || document.body;
    if (menu.parentNode !== host) host.appendChild(menu);
    menu.hidden = false;
    var r = anchor.getBoundingClientRect();
    var x = Math.min(window.innerWidth - menu.offsetWidth - 8, r.left);
    var y = r.bottom + 4 + menu.offsetHeight > window.innerHeight ? r.top - menu.offsetHeight - 4 : r.bottom + 4;
    menu.style.left = Math.max(8, x) + 'px';
    menu.style.top = Math.max(8, y) + 'px';
  }
  menu.addEventListener('click', function (e) {
    var b = e.target.closest('[data-im]');
    if (!b) return;
    var n = Number(menu.getAttribute('data-slot'));
    var it = invItem(n);
    var a = b.getAttribute('data-im');
    closeMenu();
    if (a === 'select') cmd({ type: 'hotbar', slot: n - 36 });
    else if (a === 'hand') cmd({ type: 'equip', slot: n, dest: 'hand' });
    else if (a === 'offhand') cmd({ type: 'equip', slot: n, dest: 'off-hand' });
    else if (a === 'wear' && it) cmd({ type: 'equip', slot: n, dest: it.a });
    else if (a === 'unwear') cmd({ type: 'unequip', dest: ARMOR_SLOT[n] });
    else if (a === 'eat') cmd({ type: 'eat' });
    else if (a === 'move') setMoving(n);
    else if (a === 'drop') cmd({ type: 'drop', slot: n });
    else if (a === 'drop_one') cmd({ type: 'dropOne', slot: n });
  });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !e.target.closest('#item-menu') && !e.target.closest('.inv .slot')) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    // Önce açık eşya menüsü / taşıma modu kapanır; envanter katmanı ikinci Esc'te kapanır
    if (!menu.hidden) { closeMenu(); e.stopImmediatePropagation(); return; }
    if (moveFrom != null) { setMoving(null); e.stopImmediatePropagation(); }
  });
  function onInvSlot(e) {
    var b = e.target.closest('.slot');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    var n = Number(b.getAttribute('data-slot'));
    if (!plan.inventory) return;
    if (moveFrom != null) {
      var from = moveFrom;
      setMoving(null);
      if (from !== n) cmd({ type: 'invMove', from: from, to: n });
      return;
    }
    openItemMenu(n, b);
  }
  $('inv').addEventListener('click', onInvSlot);
  $('inv').addEventListener('contextmenu', onInvSlot);

  // ---------- Açık menü (GUI) ----------
  function windowHtml(w) {
    var map = {};
    (w.slots || []).forEach(function (it) { map[it.s] = it; });
    var h = '<div class="slots">';
    for (var i = 0; i < Math.min(w.size, 90); i++) h += slotHtml(map[i], i, 'win', i);
    h += '</div>';
    var total = w.total || w.size;
    if (total > w.size) {
      h += '<div class="slots win-inv">';
      for (var j = w.size; j < total; j++) {
        if (j === total - 9 && total - w.size >= 36) h += '<div class="inv-sep"></div>';
        h += slotHtml(map[j], j, 'win');
      }
      h += '</div>';
    }
    return h;
  }
  function cursorHtml(w) {
    if (!w || !w.cursor) return '';
    return '<span class="slot has-item mini">' + itemVisual(w.cursor) + '</span><span class="small">' + H.esc(w.cursor.d) + '</span>';
  }
  function renderWindow() {
    var w = st.window;
    var panel = $('window-panel');
    if (!w) { panel.hidden = true; if (View) View.windowChanged(); return; }
    panel.hidden = false;
    $('win-title').textContent = w.title || t('bot.window');
    $('win-grid').innerHTML = windowHtml(w);
    $('win-cursor').hidden = !w.cursor;
    $('win-cursor-item').innerHTML = cursorHtml(w);
    if (View) View.windowChanged();
  }
  function windowSlotClick(e, button) {
    var b = e.target.closest('.slot[data-slot]');
    if (!b) return;
    e.preventDefault();
    cmd({ type: 'windowClick', slot: Number(b.getAttribute('data-slot')), button: button, mode: e.shiftKey ? 1 : 0 });
  }
  $('win-grid').addEventListener('click', function (e) { windowSlotClick(e, 0); });
  $('win-grid').addEventListener('contextmenu', function (e) { windowSlotClick(e, 1); });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-drop-cursor]')) return;
    e.stopPropagation();
    cmd({ type: 'windowClick', slot: -999, button: 0 });
  });
  $('win-close').addEventListener('click', function () { cmd({ type: 'closeWindow' }); });

  // ---------- Üretim ----------
  var craftData = { items: [], table: false, loaded: false };
  function requestCraftables() {
    if (!plan.inventory || st.status !== 'online') return;
    H.api('/api/bots/' + bot.id + '/cmd', { type: 'craftables' }).catch(function () {});
  }
  function renderCraft() {
    document.querySelectorAll('[data-craft-ui]').forEach(function (ui) {
      var q = String(ui.querySelector('[data-craft-q]').value || '').toLowerCase();
      var list = ui.querySelector('[data-craft-list]');
      var items = craftData.items.filter(function (it) { return !q || it.d.toLowerCase().indexOf(q) >= 0 || it.n.indexOf(q) >= 0; });
      list.innerHTML = items.length ? items.slice(0, 250).map(function (it) {
        return '<button type="button" class="craft-item" data-craft="' + H.esc(it.n) + '" title="' + H.esc(it.d) + '">' +
          '<span class="slot has-item mini">' + itemVisual({ n: it.n, d: it.d, c: it.c }) + '</span><span class="cn">' + H.esc(it.d) + '</span></button>';
      }).join('') : '<p class="muted small">' + H.esc(craftData.loaded ? t('bot.craft_empty') : (st.status === 'online' ? t('common.loading') : t('bot.offline_hint'))) + '</p>';
      ui.querySelector('[data-craft-hint]').textContent = (craftData.loaded && !craftData.table ? t('bot.craft_notable') + ' ' : '') + t('bot.craft_hint');
    });
  }
  document.addEventListener('input', function (e) { if (e.target.matches && e.target.matches('[data-craft-q]')) renderCraft(); });
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-craft]');
    if (c) { e.stopPropagation(); cmd({ type: 'craft', name: c.getAttribute('data-craft'), count: 1, all: e.shiftKey }); return; }
    if (e.target.closest('[data-craft-refresh]')) { e.stopPropagation(); requestCraftables(); }
  });
  $('craft-box').addEventListener('toggle', function () { if ($('craft-box').open) { renderCraft(); requestCraftables(); } });

  // ---------- Hareket ----------
  var pressed = {};
  function setCtl(key, state) {
    if (Boolean(pressed[key]) === state) return;
    pressed[key] = state;
    document.querySelectorAll('[data-ctl="' + key + '"]').forEach(function (b) { b.classList.toggle('on', state); });
    cmd({ type: 'control', key: key, state: state });
  }
  document.querySelectorAll('[data-ctl]').forEach(function (b) {
    var k = b.getAttribute('data-ctl');
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.setPointerCapture(e.pointerId); setCtl(k, true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { b.addEventListener(ev, function () { setCtl(k, false); }); });
  });
  document.querySelectorAll('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-toggle');
      var on = !b.classList.contains('on');
      b.classList.toggle('on', on);
      cmd({ type: 'control', key: k, state: on });
    });
  });
  document.querySelectorAll('[data-look]').forEach(function (b) {
    b.addEventListener('click', function () {
      var p = b.getAttribute('data-look').split(',').map(Number);
      cmd({ type: 'lookBy', dyaw: p[0], dpitch: p[1] });
    });
  });
  document.querySelectorAll('[data-act]').forEach(function (b) {
    b.addEventListener('click', function () { cmd({ type: b.getAttribute('data-act') }); });
  });
  document.querySelectorAll('[data-hold]').forEach(function (b) {
    b.addEventListener('click', function () {
      var on = !b.classList.contains('on');
      b.classList.toggle('on', on);
      cmd({ type: 'hold', button: b.getAttribute('data-hold'), state: on });
    });
  });
  // Oto vur / oto ye düğmeleri (ayar olarak kaydedilir)
  function renderAuto() {
    document.querySelectorAll('[data-auto]').forEach(function (b) {
      var k = b.getAttribute('data-auto');
      b.classList.toggle('on', k === 'attack' ? Boolean(bot.auto_attack) : k === 'fish' ? Boolean(bot.auto_fish) : Boolean(bot.auto_eat));
    });
  }
  function saveAuto(k, on) {
    var body = k === 'attack' ? { auto_attack: on } : k === 'fish' ? { auto_fish: on } : { auto_eat: on };
    return H.api('/api/bots/' + bot.id, body).then(function (r) {
      bot = r.bot;
      renderAuto();
      if (typeof fillSettings === 'function') fillSettings();
    }).catch(function (x) { H.toast(x.message, true); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-auto]');
    if (!b) return;
    e.stopPropagation();
    var k = b.getAttribute('data-auto');
    saveAuto(k, !(k === 'attack' ? bot.auto_attack : k === 'fish' ? bot.auto_fish : bot.auto_eat));
  });

  // Klavye: odak bir alanda değilken WASD + boşluk
  var KEYMAP = { KeyW: 'forward', KeyA: 'left', KeyS: 'back', KeyD: 'right', Space: 'jump' };
  function typing() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); }
  document.addEventListener('keydown', function (e) {
    if (!plan.movement || typing() || e.repeat || !KEYMAP[e.code] || document.querySelector('dialog[open]')) return;
    e.preventDefault(); setCtl(KEYMAP[e.code], true);
  });
  document.addEventListener('keyup', function (e) { if (KEYMAP[e.code] && pressed[KEYMAP[e.code]]) setCtl(KEYMAP[e.code], false); });
  window.addEventListener('blur', function () { Object.keys(pressed).forEach(function (k) { if (pressed[k]) setCtl(k, false); }); });

  // ---------- Oyuncular ----------
  function renderPlayers(list) {
    st.players = list || [];
    if (View) View.players();
    fillFollow();
    $('pl-count').textContent = list.length;
    $('players').innerHTML = list.map(function (p) { return '<span>' + H.esc(p) + '</span>'; }).join('');
  }

  // ---------- SSE ----------
  function connect() {
    var es = new EventSource('/api/bots/' + bot.id + '/events');
    es.addEventListener('snapshot', function (e) {
      var s = JSON.parse(e.data);
      Object.assign(st, s);
      if (s.mc && s.mc.assets) Icons.setVersion(s.mc.assets);
      if (View && s.hud) View.applyHud(s.hud);
      con.innerHTML = '';
      addLines(s.logs || []);
      renderStatus(); renderStats(); renderInventory(); renderWindow(); renderPlayers(s.players || []);
    });
    es.addEventListener('reset', function () { st.stats = null; st.inventory = []; st.cursor = null; st.window = null; renderStats(); renderInventory(); renderWindow(); renderPlayers([]); });
    es.addEventListener('cursor', function (e) { st.cursor = JSON.parse(e.data); if (View) View.hud(); });
    es.addEventListener('status', function (e) {
      var d = JSON.parse(e.data);
      st.status = d.status; st.since = d.since; st.lastError = d.lastError; st.nextRetry = d.nextRetry;
      if (d.status === 'stopped' || d.status === 'error') { st.stats = null; st.window = null; renderStats(); renderWindow(); craftData = { items: [], table: false, loaded: false }; renderCraft(); }
      if (d.status === 'online' && $('craft-box').open) requestCraftables();
      renderStatus();
      if (View) View.status();
    });
    es.addEventListener('log', function (e) { addLines(JSON.parse(e.data)); });
    es.addEventListener('stats', function (e) { st.stats = JSON.parse(e.data); renderStats(); });
    es.addEventListener('inventory', function (e) { st.inventory = JSON.parse(e.data); renderInventory(); });
    es.addEventListener('players', function (e) { renderPlayers(JSON.parse(e.data)); });
    es.addEventListener('window', function (e) { st.window = JSON.parse(e.data); renderWindow(); });
    es.addEventListener('msa', function (e) { st.msa = JSON.parse(e.data); renderMsa(); });
    es.addEventListener('identity', function (e) {
      var d = JSON.parse(e.data);
      if (!bot.label) $('bot-name').textContent = d.name;
      if (d.name) bot.mc_name = d.name;
      if (d.mc && d.mc.assets) Icons.setVersion(d.mc.assets);
    });
    es.addEventListener('hud', function (e) { if (View) View.hudEvent(JSON.parse(e.data)); });
    es.addEventListener('craftables', function (e) {
      var d = JSON.parse(e.data);
      craftData = { items: d.items || [], table: Boolean(d.table), loaded: true };
      renderCraft();
    });
  }

  // ---------- Sekmeler ----------
  document.querySelectorAll('.tabs [data-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      var tab = b.getAttribute('data-tab');
      document.querySelectorAll('.tabs [data-tab]').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== tab; });
      if (tab === 'console' && autoscroll.checked) con.scrollTop = con.scrollHeight;
      if (tab === 'stats') loadStats();
      if (tab === 'settings') loadSchedules();
      if (View) View.tab(tab);
    });
  });

  // ---------- Makrolar ----------
  var ACTION_PARAMS = {
    chat: [['text', 'text', '/sell all']],
    wait: [['ms', 'number', '1000']],
    sneak: [['ms', 'number', '1000']],
    wait_window: [['ms', 'number', '5000']],
    hotbar: [['slot', 'number', '1']],
    look: [['yaw', 'number', '0'], ['pitch', 'number', '0']],
    move: [['dir', 'dir'], ['ms', 'number', '1000']],
    click_slot: [['slot', 'number', '13'], ['button', 'button']],
    goto: [['x', 'number', '0'], ['y', 'number', '64'], ['z', 'number', '0']],
  };
  function trigLabel(m) {
    var s = t('mac.trg.' + m.trig);
    if (m.trig === 'interval') s += ' · ' + m.trig_value + 's';
    if (m.trig === 'chat') s += ' · "' + m.trig_value + '"';
    return s;
  }
  function actionSummary(a) {
    switch (a.type) {
      case 'chat': return a.text;
      case 'wait': case 'sneak': case 'wait_window': return t('act.' + a.type) + ' ' + a.ms;
      case 'hotbar': return t('act.hotbar').replace(/\s*\(.*\)/, '') + ' ' + a.slot;
      case 'look': return t('act.look').replace(/\s*\(.*\)/, '') + ' ' + a.yaw + '°/' + a.pitch + '°';
      case 'move': return t('dir.' + a.dir) + ' ' + a.ms + 'ms';
      case 'click_slot': return '#' + a.slot + (a.button ? ' (R)' : '');
      case 'goto': return t('act.goto') + ' ' + a.x + ' ' + a.y + ' ' + a.z;
      default: return t('act.' + a.type);
    }
  }
  function renderMacros() {
    $('mac-count').textContent = macros.length ? String(macros.length) : '';
    $('mac-limit').textContent = t('mac.limit', { a: macros.length, b: plan.macros >= 999 ? '∞' : plan.macros });
    var el = $('macros');
    if (!macros.length) { el.innerHTML = '<div class="empty">' + H.esc(t('mac.empty')) + '</div>'; return; }
    el.innerHTML = macros.map(function (m) {
      return '<div class="row macro-row"><div class="row-main"><span class="dot ' + (m.enabled ? 's-online' : '') + '"></span><div><strong>' + H.esc(m.name) + '</strong>' +
        '<div class="row-sub">' + H.esc(trigLabel(m)) + '</div></div></div>' +
        '<div class="row-sub mono" title="' + H.esc(m.actions.map(actionSummary).join(' → ')) + '">' + H.esc(m.actions.map(actionSummary).join(' → ')) + '</div>' +
        '<div class="row-actions-r"><button class="btn btn-xs btn-outline" data-run="' + m.id + '">' + H.esc(t('mac.run')) + '</button>' +
        '<button class="btn btn-xs btn-ghost" data-edit="' + m.id + '">' + H.esc(t('dash.edit')) + '</button>' +
        '<button class="btn btn-xs btn-ghost" data-del="' + m.id + '">' + H.esc(t('dash.delete')) + '</button></div></div>';
    }).join('');
  }
  function loadMacros() {
    return H.api('/api/bots/' + bot.id + '/macros').then(function (r) { macros = r.macros; renderMacros(); });
  }
  $('macros').addEventListener('click', function (e) {
    var b;
    if ((b = e.target.closest('[data-run]'))) {
      H.api('/api/macros/' + b.getAttribute('data-run') + '/run', {}).then(function () { H.toast('▶ ' + t('mac.run')); }).catch(function (x) { H.toast(x.message, true); });
    } else if ((b = e.target.closest('[data-edit]'))) {
      openMacro(macros.find(function (m) { return String(m.id) === b.getAttribute('data-edit'); }));
    } else if ((b = e.target.closest('[data-del]'))) {
      if (!confirm(t('dash.confirm_delete'))) return;
      H.api('/api/macros/' + b.getAttribute('data-del') + '/delete', {}).then(loadMacros).catch(function (x) { H.toast(x.message, true); });
    }
  });

  var mdlg = $('dlg-macro');
  var mform = $('macro-form');
  var actionsEl = $('actions');
  var draft = [];

  function syncTrig() {
    var trig = mform.trig.value;
    var wrap = $('trig-value-wrap');
    wrap.hidden = trig !== 'interval' && trig !== 'chat';
    $('trig-value-label').textContent = trig === 'interval' ? t('mac.value.interval') + ' (≥ ' + plan.minMacroInterval + ')' : t('mac.value.chat');
    mform.trig_value.type = trig === 'interval' ? 'number' : 'text';
    mform.trig_value.required = !wrap.hidden;
  }
  mform.trig.addEventListener('change', syncTrig);

  function paramInput(a, i, p) {
    var name = p[0];
    var kind = p[1];
    if (kind === 'dir') {
      return '<select data-i="' + i + '" data-k="dir">' + ['forward', 'back', 'left', 'right'].map(function (d) {
        return '<option value="' + d + '"' + (a.dir === d ? ' selected' : '') + '>' + H.esc(t('dir.' + d)) + '</option>';
      }).join('') + '</select>';
    }
    if (kind === 'button') {
      return '<select data-i="' + i + '" data-k="button"><option value="0"' + (a.button ? '' : ' selected') + '>L</option><option value="1"' + (a.button ? ' selected' : '') + '>R</option></select>';
    }
    return '<input data-i="' + i + '" data-k="' + name + '" type="' + (kind === 'number' ? 'number' : 'text') + '" value="' + H.esc(a[name] != null ? a[name] : '') + '" placeholder="' + H.esc(p[2] || '') + '"' + (name === 'text' ? ' maxlength="256"' : '') + '>';
  }
  function renderActions() {
    actionsEl.innerHTML = draft.map(function (a, i) {
      var params = (ACTION_PARAMS[a.type] || []).map(function (p) { return paramInput(a, i, p); }).join('');
      return '<div class="action"><span class="n">' + (i + 1) + '</span><span class="t">' + H.esc(t('act.' + a.type)) + '</span>' +
        '<div class="params">' + params + '</div>' +
        '<div class="mv"><button type="button" data-up="' + i + '" title="↑">↑</button><button type="button" data-down="' + i + '" title="↓">↓</button><button type="button" data-rm="' + i + '" title="×">×</button></div></div>';
    }).join('');
  }
  actionsEl.addEventListener('input', function (e) {
    var i = e.target.getAttribute('data-i');
    if (i == null) return;
    var k = e.target.getAttribute('data-k');
    var v = e.target.value;
    draft[i][k] = (e.target.type === 'number' || k === 'button') ? Number(v) : v;
  });
  actionsEl.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var i;
    if ((i = b.getAttribute('data-rm')) != null) draft.splice(Number(i), 1);
    else if ((i = b.getAttribute('data-up')) != null && i > 0) draft.splice(i - 1, 0, draft.splice(i, 1)[0]);
    else if ((i = b.getAttribute('data-down')) != null && Number(i) < draft.length - 1) draft.splice(Number(i) + 1, 0, draft.splice(i, 1)[0]);
    renderActions();
  });
  $('add-action').addEventListener('click', function () {
    var type = $('action-type').value;
    var a = { type: type };
    (ACTION_PARAMS[type] || []).forEach(function (p) {
      if (p[1] === 'number') a[p[0]] = Number(p[2]);
      else if (p[1] === 'dir') a.dir = 'forward';
      else if (p[1] === 'button') a.button = 0;
      else a[p[0]] = '';
    });
    draft.push(a);
    renderActions();
    var last = actionsEl.querySelector('.action:last-child input');
    if (last) last.focus();
  });

  function openMacro(m) {
    mform.reset();
    mform.querySelector('.form-err').hidden = true;
    $('mac-title').textContent = m ? t('mac.edit') : t('mac.new');
    mform.id.value = m ? m.id : '';
    mform.name.value = m ? m.name : '';
    mform.trig.value = m ? m.trig : 'join';
    mform.trig_value.value = m && m.trig_value ? m.trig_value : '';
    mform.enabled.checked = m ? m.enabled : true;
    draft = m ? JSON.parse(JSON.stringify(m.actions)) : [{ type: 'chat', text: '' }];
    syncTrig();
    renderActions();
    mdlg.showModal();
  }
  $('mac-new').addEventListener('click', function () { openMacro(null); });
  mform.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = H.formData(mform);
    d.actions = draft;
    var url = d.id ? '/api/macros/' + d.id : '/api/bots/' + bot.id + '/macros';
    var err = mform.querySelector('.form-err');
    H.api(url, d).then(function () { mdlg.close(); return loadMacros(); })
      .catch(function (x) { err.textContent = x.message; err.hidden = false; });
  });

  // ---------- Ayarlar ----------
  var sform = $('settings');
  function fillSettings() {
    sform.server_id.innerHTML = '<option value="">' + H.esc(t('f.none')) + '</option>' + D.servers.map(function (s) {
      return '<option value="' + s.id + '">' + H.esc(s.name + ' — ' + s.host) + '</option>';
    }).join('');
    sform.server_id.value = bot.server_id || '';
    sform.label.value = bot.label || '';
    sform.auto_reconnect.checked = bot.auto_reconnect;
    sform.reconnect_delay.value = bot.reconnect_delay;
    sform.anti_afk.checked = bot.anti_afk;
    sform.webhook.value = bot.webhook || '';
    var ev = String(bot.webhook_events || '').split(',');
    sform.ev_connect.checked = ev.indexOf('connect') >= 0;
    sform.ev_disconnect.checked = ev.indexOf('disconnect') >= 0;
    sform.ev_death.checked = ev.indexOf('death') >= 0;
    sform.proxy.value = bot.proxy || '';
    sform.auto_eat.checked = Boolean(bot.auto_eat);
    sform.eat_threshold.value = bot.eat_threshold || 14;
    sform.auto_attack.checked = Boolean(bot.auto_attack);
    sform.attack_mode.value = bot.attack_mode || 'hostile';
    sform.attack_interval.value = bot.attack_interval || 650;
    sform.auto_fish.checked = Boolean(bot.auto_fish);
  }
  sform.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = {
      server_id: sform.server_id.value || null,
      label: sform.label.value,
      auto_reconnect: sform.auto_reconnect.checked,
      reconnect_delay: Number(sform.reconnect_delay.value),
      anti_afk: sform.anti_afk.checked,
    };
    if (plan.webhook) {
      d.webhook = sform.webhook.value;
      d.webhook_events = ['connect', 'disconnect', 'death'].filter(function (k) { return sform['ev_' + k].checked; });
    }
    if (plan.proxy) d.proxy = sform.proxy.value;
    if (plan.inventory) { d.auto_eat = sform.auto_eat.checked; d.eat_threshold = Number(sform.eat_threshold.value); }
    if (plan.hold) { d.auto_attack = sform.auto_attack.checked; d.attack_mode = sform.attack_mode.value; d.attack_interval = Number(sform.attack_interval.value); d.auto_fish = sform.auto_fish.checked; }
    var err = sform.querySelector('.form-err');
    err.hidden = true;
    H.api('/api/bots/' + bot.id, d).then(function (r) {
      bot = r.bot;
      renderAuto();
      var s = D.servers.find(function (x) { return x.id === bot.server_id; });
      $('bot-server').textContent = s ? s.host + (s.port !== 25565 ? ':' + s.port : '') : t('dash.no_server');
      if (bot.label) $('bot-name').textContent = bot.label;
      var ok = $('set-ok'); ok.hidden = false; setTimeout(function () { ok.hidden = true; }, 2500);
    }).catch(function (x) { err.textContent = x.message; err.hidden = false; });
  });
  var relog = $('relogin');
  if (relog) relog.addEventListener('click', function () {
    H.api('/api/bots/' + bot.id + '/relogin', {}).then(function () { H.toast(t('set.relogin_done')); }).catch(function (x) { H.toast(x.message, true); });
  });
  $('delete-bot').addEventListener('click', function () {
    if (!confirm(t('dash.confirm_delete'))) return;
    H.api('/api/bots/' + bot.id + '/delete', {}).then(function () { location.href = '/dashboard'; }).catch(function (x) { H.toast(x.message, true); });
  });

  // ---------- Canlı görüntü (botun gözünden) ----------
  (function () {
    var stage = $('stage');
    if (!stage) return;
    var frame = $('stage-frame');
    var hudEl = $('stage-hud');
    var msg = $('stage-msg');
    var chatBox = $('hud-chat');
    var chatForm = $('hud-chatform');
    var chatInput = $('hud-chatinput');
    var active = false;
    var loaded = false;
    var loading = false;
    var locked = false;
    var lookX = 0;
    var lookY = 0;
    var SENS = 0.18;
    var HEART = '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M8 14.5 1.8 8.4A3.9 3.9 0 0 1 8 3.3a3.9 3.9 0 0 1 6.2 5.1z"/></svg>';
    var FOOD = '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M10.5 1.5a4 4 0 0 1 4 4c0 2.6-2.4 4.4-4.6 4.6L7.4 12.6a1.8 1.8 0 1 1-2.1 1.3 1.8 1.8 0 1 1-1.3-2.1l2.5-2.5C6.7 7 8.4 1.5 10.5 1.5z"/></svg>';

    function silent(body) { return H.api('/api/bots/' + bot.id + '/cmd', body).catch(function () {}); }
    function setMsg(text) { msg.textContent = text; msg.hidden = !text; }

    function icons(el, value, svg) {
      var h = '';
      for (var i = 0; i < 10; i++) {
        var v = value - i * 2;
        var cls = v >= 2 ? '' : v >= 1 ? 'half' : 'none';
        h += '<span class="hud-icon ' + cls + '"><span class="bg">' + svg + '</span><span class="fg">' + svg + '</span></span>';
      }
      el.innerHTML = h;
    }

    function hud() {
      var s = st.stats;
      icons($('hud-hearts'), s ? Math.ceil(s.health || 0) : 0, HEART);
      icons($('hud-food'), s ? Math.ceil(s.food || 0) : 0, FOOD);
      $('hud-xp').style.width = s ? Math.round((s.progress || 0) * 100) + '%' : '0';
      $('hud-level').textContent = s && s.level ? String(s.level) : '';
      var map = {};
      (st.inventory || []).forEach(function (it) { map[it.s] = it; });
      var sel = s ? s.slot : -1;
      var h = '';
      for (var i = 0; i < 9; i++) {
        var it = map[36 + i];
        h += '<span class="hslot ' + (i === sel ? 'sel ' : '') + (it && it.e ? 'ench' : '') + '"' + (it ? tipAttrs(it) : '') + '>' +
          (it ? itemVisual(it) : '') + '</span>';
      }
      $('hud-hotbar').innerHTML = h;
      // zırh puanı
      var pts = 0;
      var MAT = { leather: [1, 3, 2, 1], golden: [2, 5, 3, 1], chainmail: [2, 5, 4, 1], iron: [2, 6, 5, 2], diamond: [3, 8, 6, 3], netherite: [3, 8, 6, 3] };
      [5, 6, 7, 8].forEach(function (slot, idx) {
        var a = map[slot];
        if (!a) return;
        if (a.n === 'turtle_helmet') { pts += 2; return; }
        var m = MAT[String(a.n).split('_')[0]];
        if (m) pts += m[idx];
      });
      if (pts > 0) icons($('hud-armor'), pts, ARMOR); else $('hud-armor').innerHTML = '';
      var air = s && typeof s.air === 'number' ? s.air : 20;
      if (air < 20) icons($('hud-air'), air, BUBBLE); else $('hud-air').innerHTML = '';
      // elde tutulan eşyanın adı (slot değişince)
      var heldNow = map[36 + (sel >= 0 ? sel : 0)];
      var key = sel + ':' + (heldNow ? heldNow.n : '');
      if (s && key !== lastHeldKey) {
        if (lastHeldKey !== null && heldNow) flash($('hud-itemname'), H.esc(heldNow.d), 2000);
        lastHeldKey = key;
      }
      $('hud-dead').hidden = !(s && s.health <= 0);
      renderDebug();
    }
    var lastHeldKey = null;
    var ARMOR = '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M4 1.5h2.5L8 3l1.5-1.5H12l2.5 2.5-2 2v8.5h-9V6l-2-2z"/></svg>';
    var BUBBLE = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6.5" cy="6" r="1.3" fill="currentColor"/></svg>';
    var flashTimers = {};
    function flash(el, htmlText, ms) {
      el.innerHTML = htmlText;
      el.classList.add('show');
      clearTimeout(flashTimers[el.id]);
      flashTimers[el.id] = setTimeout(function () { el.classList.remove('show'); }, ms);
    }
    function facing(yaw) {
      var d = ((yaw % 360) + 360) % 360;
      if (d >= 315 || d < 45) return 'south (+Z)';
      if (d < 135) return 'west (-X)';
      if (d < 225) return 'north (-Z)';
      return 'east (+X)';
    }
    var debugOn = false;
    function renderDebug() {
      var el = $('hud-debug');
      el.hidden = !debugOn;
      if (!debugOn) return;
      var s = st.stats || {};
      var p = s.pos || {};
      var lines = [
        'HovaAFK ' + (st.mc && st.mc.version ? st.mc.version : ''),
        'XYZ: ' + [p.x, p.y, p.z].map(function (v) { return v != null ? Number(v).toFixed(1) : '?'; }).join(' / '),
        'Block: ' + [p.x, p.y, p.z].map(function (v) { return v != null ? Math.floor(v) : '?'; }).join(' '),
        'Facing: ' + facing(s.yaw || 0) + ' (' + (s.yaw || 0) + ' / ' + (s.pitch || 0) + ')',
        'Biome: ' + (s.biome || '?'),
        'Dimension: ' + (s.dim || '?'),
        'Time: ' + (s.time != null ? s.time + ' (' + (s.time < 12500 ? 'day' : 'night') + ')' : '?') + (s.rain ? ' · rain' : ''),
        'Ping: ' + (s.ping != null ? s.ping + ' ms' : '?') + ' · Mode: ' + (s.gm || '?'),
      ];
      if (s.vehicle) lines.push('Riding: ' + s.vehicle);
      if (s.auto && s.auto.fish) lines.push('Fishing: ' + (s.auto.fishCount || 0) + ' caught');
      el.innerHTML = lines.map(function (l) { return '<div>' + H.esc(l) + '</div>'; }).join('');
    }

    // ---------- Sunucudan gelen HUD olayları ----------
    var hudState = { scoreboard: null, tab: null, bossbars: [] };
    function renderScore() {
      var el = $('hud-score');
      var sb = hudState.scoreboard;
      if (!sb || !sb.items) { el.hidden = true; return; }
      el.hidden = false;
      el.innerHTML = '<div class="st">' + H.mc(sb.title || '') + '</div>' + sb.items.map(function (i) {
        return '<div class="sr"><span>' + H.mc(i.t || '') + '</span><b>' + H.esc(i.v) + '</b></div>';
      }).join('');
    }
    function renderBoss() {
      var COLORS = { pink: '#ec4899', blue: '#3b82f6', red: '#ef4444', green: '#22c55e', yellow: '#eab308', purple: '#a855f7', white: '#e5e7eb' };
      $('hud-boss').innerHTML = (hudState.bossbars || []).slice(0, 4).map(function (b) {
        return '<div class="bb"><div class="bt">' + H.mc(b.title || '') + '</div><div class="bbar"><i style="width:' + Math.round((b.health || 0) * 100) + '%;background:' + (COLORS[b.color] || COLORS.pink) + '"></i></div></div>';
      }).join('');
    }
    function headImg(n) {
      return /^[A-Za-z0-9_]{1,16}$/.test(String(n || '')) ? '<img class="head" src="https://mc-heads.net/avatar/' + encodeURIComponent(n) + '/16" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<img class="head" alt="" hidden>';
    }
    function renderTab() {
      var el = $('hud-tab');
      var tb = hudState.tab || {};
      var players = tb.players && tb.players.length ? tb.players : (st.players || []).map(function (n) { return { n: n }; });
      var ping = function (p) { return p == null ? '' : p < 150 ? 'p5' : p < 300 ? 'p4' : p < 600 ? 'p3' : p < 1000 ? 'p2' : 'p1'; };
      var cols = players.length > 60 ? 4 : players.length > 40 ? 3 : players.length > 20 ? 2 : 1;
      el.innerHTML = (tb.header ? '<div class="th">' + H.mc(tb.header).replace(/\n/g, '<br>') + '</div>' : '') +
        '<div class="tc">' + H.esc(players.length ? t('bot.tab_count', { n: players.length }) : t('bot.tab_wait')) + '</div>' +
        '<div class="tp" style="--cols:' + cols + '">' + players.slice(0, 200).map(function (p) {
          return '<div>' + headImg(p.n) + '<span>' + (p.d ? H.mc(p.d) : H.esc(p.n)) + '</span><i class="ping ' + ping(p.p) + '"' + (p.p != null ? ' title="' + H.esc(p.p) + ' ms"' : '') + '></i></div>';
        }).join('') + '</div>' +
        (tb.footer ? '<div class="tf">' + H.mc(tb.footer).replace(/\n/g, '<br>') + '</div>' : '');
    }
    var tabPinned = false;
    var tabHeld = false;
    function showTab() {
      var on = tabPinned || tabHeld;
      $('hud-tab').hidden = !on;
      var b = $('stage-tab');
      if (b) b.classList.toggle('on', tabPinned);
      if (on) renderTab();
    }
    var titleTimer = null;
    function hudEvent(m) {
      if (m.kind === 'actionbar') flash($('hud-actionbar'), H.mc(m.text || ''), 3000);
      else if (m.kind === 'title') {
        $('hud-title').hidden = false;
        if (m.type === 'subtitle') $('hud-title-s').innerHTML = H.mc(m.text || '');
        else { $('hud-title-t').innerHTML = H.mc(m.text || ''); $('hud-title-s').innerHTML = ''; }
        clearTimeout(titleTimer);
        titleTimer = setTimeout(function () { $('hud-title').hidden = true; }, 3500);
      } else if (m.kind === 'title_clear') $('hud-title').hidden = true;
      else if (m.kind === 'scoreboard') { hudState.scoreboard = m.data; renderScore(); }
      else if (m.kind === 'tab') { hudState.tab = m.data; if (!$('hud-tab').hidden) renderTab(); }
      else if (m.kind === 'bossbars') { hudState.bossbars = m.bars || []; renderBoss(); }
    }
    function applyHud(h) {
      hudState.scoreboard = h.scoreboard || null;
      hudState.tab = h.tab || null;
      hudState.bossbars = h.bossbars || [];
      renderScore(); renderTab(); renderBoss();
    }

    function chat(lines) {
      lines.forEach(function (l) {
        if (l.level !== 'chat' && l.level !== 'self') return;
        var d = document.createElement('div');
        d.innerHTML = l.level === 'chat' ? H.mc(l.text) : H.esc(l.text);
        chatBox.appendChild(d);
      });
      while (chatBox.childNodes.length > 12) chatBox.removeChild(chatBox.firstChild);
    }

    function unload() {
      loaded = false;
      frame.removeAttribute('src');
      if (document.pointerLockElement === hudEl) document.exitPointerLock();
    }

    function load(force) {
      if (!active || loading || (loaded && !force)) return;
      if (st.status !== 'online') { unload(); setMsg(t('bot.view_offline')); return; }
      loading = true;
      setMsg(t('bot.view_loading'));
      H.api('/api/bots/' + bot.id + '/viewer', {}).then(function (r) {
        frame.src = r.url + '?t=' + Date.now();
        var vv = $('view-version');
        if (vv) {
          if (r.version && !r.assets) { vv.textContent = t('bot.view_unsupported', { v: r.version }); vv.hidden = false; }
          else if (r.version && r.assets && r.version !== r.assets) { vv.textContent = t('bot.view_version', { v: r.version, a: r.assets }); vv.hidden = false; }
          else vv.hidden = true;
        }
        loaded = true;
        setMsg(t('bot.view_click'));
      }).catch(function (e) { setMsg(e.message); }).finally(function () { loading = false; });
    }

    // Fareyle bakış: hareketi biriktir, 80 ms'de bir gönder
    setInterval(function () {
      if (!locked || !plan.movement) { lookX = 0; lookY = 0; return; }
      var dx = Math.round(lookX);
      var dy = Math.round(lookY);
      if (!dx && !dy) return;
      lookX -= dx; lookY -= dy;
      silent({ type: 'lookBy', dyaw: Math.max(-180, Math.min(180, dx)), dpitch: Math.max(-90, Math.min(90, dy)) });
    }, 80);

    hudEl.addEventListener('click', function (e) {
      if (e.target.closest('.hud-input') || ovOpen) return;
      if (!loaded) { load(true); return; }
      if (!locked && hudEl.requestPointerLock) hudEl.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', function () {
      locked = document.pointerLockElement === hudEl;
      stage.classList.toggle('locked', locked);
      if (!locked) {
        ['sneak', 'sprint'].forEach(function (k) { if (pressed[k]) setCtl(k, false); });
        releaseHold('left'); releaseHold('right');
      }
    });
    hudEl.addEventListener('mousemove', function (e) {
      if (!locked) return;
      lookX += e.movementX * SENS;
      lookY += e.movementY * SENS;
    });
    // Tıklama: bas-bırak = tek tık, 300 ms'den uzun basılı tut = sürekli (plan izin veriyorsa)
    var holdTimers = {};
    var holding = {};
    hudEl.addEventListener('mousedown', function (e) {
      if (!locked) return;
      e.preventDefault();
      var btn = e.button === 0 ? 'left' : e.button === 2 ? 'right' : null;
      if (!btn) return;
      silent({ type: btn === 'left' ? 'swing' : 'use' });
      if (!plan.hold) return;
      clearTimeout(holdTimers[btn]);
      holdTimers[btn] = setTimeout(function () { holding[btn] = true; silent({ type: 'hold', button: btn, state: true }); }, 300);
    });
    function releaseHold(btn) {
      clearTimeout(holdTimers[btn]);
      if (holding[btn]) { holding[btn] = false; silent({ type: 'hold', button: btn, state: false }); }
    }
    document.addEventListener('mouseup', function (e) {
      if (e.button === 0) releaseHold('left');
      else if (e.button === 2) releaseHold('right');
    });
    hudEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    hudEl.addEventListener('wheel', function (e) {
      if (!locked || !plan.inventory || !st.stats) return;
      e.preventDefault();
      var s = ((st.stats.slot || 0) + (e.deltaY > 0 ? 1 : -1) + 9) % 9;
      st.stats.slot = s; hud();
      silent({ type: 'hotbar', slot: s });
    }, { passive: false });

    document.addEventListener('keydown', function (e) {
      if (active && !locked && e.code === 'F3' && !typing()) { e.preventDefault(); debugOn = !debugOn; renderDebug(); return; }
      if (!active || !locked) return;
      if (e.code === 'KeyT' || e.code === 'Enter' || e.code === 'Slash') {
        e.preventDefault();
        document.exitPointerLock();
        chatForm.hidden = false;
        stage.classList.add('chatting');
        chatInput.value = e.code === 'Slash' ? '/' : '';
        setTimeout(function () { chatInput.focus(); }, 0);
        return;
      }
      if (e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); openOverlay(); return; }
      if (e.code === 'KeyF' && plan.inventory) { silent({ type: 'swapHands' }); return; }
      if (e.code === 'KeyQ' && plan.inventory) { silent({ type: 'dropHeld', all: e.ctrlKey }); return; }
      if (e.code === 'F3') { e.preventDefault(); debugOn = !debugOn; renderDebug(); return; }
      if (/^Digit[1-9]$/.test(e.code) && plan.inventory) {
        var slot = Number(e.code.slice(5)) - 1;
        if (st.stats) { st.stats.slot = slot; hud(); }
        silent({ type: 'hotbar', slot: slot });
        return;
      }
      if (!plan.movement || e.repeat) return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') setCtl('sneak', true);
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { e.preventDefault(); setCtl('sprint', true); }
    });
    // Tab: oyuncu listesi (basılı tut) — görüntü kilitliyken ya da fare sahnenin üstündeyken
    var stageHover = false;
    stage.addEventListener('mouseenter', function () { stageHover = true; });
    stage.addEventListener('mouseleave', function () { stageHover = false; });
    document.addEventListener('keydown', function (e) {
      if (e.code !== 'Tab' || !active || typing() || ovOpen || !(locked || stageHover || document.fullscreenElement === stage)) return;
      e.preventDefault();
      if (!tabHeld) { tabHeld = true; showTab(); }
    });
    document.addEventListener('keyup', function (e) {
      if (e.code === 'Tab' && tabHeld) { tabHeld = false; showTab(); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { if (pressed.sneak) setCtl('sneak', false); }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { if (pressed.sprint) setCtl('sprint', false); }
    });

    function closeChat() {
      chatForm.hidden = true;
      stage.classList.remove('chatting');
      chatInput.blur();
    }
    chatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = chatInput.value.trim();
      if (text) cmd({ type: 'chat', text: text });
      closeChat();
      if (hudEl.requestPointerLock) hudEl.requestPointerLock();
    });
    chatInput.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); closeChat(); } });

    $('stage-fs').addEventListener('click', function (e) {
      e.stopPropagation();
      if (document.fullscreenElement) document.exitFullscreen();
      else if (stage.requestFullscreen) stage.requestFullscreen();
    });
    $('stage-reload').addEventListener('click', function (e) { e.stopPropagation(); unload(); load(true); });

    // ---------- Oyun içi envanter / menü katmanı (E) ----------
    var overlay = $('inv-overlay');
    var ovGrid = $('ov-grid');
    var ovOpen = false;
    var ovTab = 'inv';
    function setOvTab(tab) {
      ovTab = tab;
      overlay.querySelectorAll('[data-ov]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-ov') === tab); });
      overlay.querySelectorAll('[data-ovpane]').forEach(function (p) { p.hidden = p.getAttribute('data-ovpane') !== tab; });
      if (tab === 'craft') { renderCraft(); requestCraftables(); }
    }
    overlay.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-ov]');
      if (tb) { e.stopPropagation(); setOvTab(tb.getAttribute('data-ov')); }
    }, true);
    // Oyuncu envanteri — Minecraft'taki gibi: zırh, karakter, sol el, 2x2 üretim, envanter, hotbar
    var dollName = null;
    function invSkeleton() {
      var name = String(bot.mc_name || bot.username || '');
      var skinOk = /^[A-Za-z0-9_]{1,16}$/.test(name);
      dollName = name;
      ovGrid.className = 'inv mcinv';
      ovGrid.innerHTML = '<div class="mc-top">' +
        '<div class="mc-armor" data-mc="armor"></div>' +
        '<div class="mc-doll' + (skinOk ? '' : ' noskin') + '">' +
          (skinOk ? '<img class="doll" src="https://mc-heads.net/body/' + encodeURIComponent(name) + '/120" alt="" referrerpolicy="no-referrer" draggable="false">' : '') +
          '<span class="doll-name">' + H.esc(name) + '</span></div>' +
        '<div class="mc-off" data-mc="off"></div>' +
        '<div class="mc-craft"><div class="mc-lbl">' + H.esc(t('bot.crafting_grid')) + '</div>' +
          '<div class="mc-craft-row"><div class="mc-g2" data-mc="grid"></div><span class="mc-arrow" aria-hidden="true"></span><div class="mc-res" data-mc="res"></div></div></div>' +
        '</div>' +
        '<div class="mc-main" data-mc="main"></div>' +
        '<div class="mc-hot" data-mc="hot"></div>';
    }
    function fillInv() {
      var map = {};
      (st.inventory || []).forEach(function (it) { map[it.s] = it; });
      var sel = st.stats ? st.stats.slot : -1;
      var part = function (k, h) { var el = ovGrid.querySelector('[data-mc="' + k + '"]'); if (el) el.innerHTML = h; };
      var h = '';
      [5, 6, 7, 8].forEach(function (i) { h += slotHtml(map[i], i, 'armor', map[i] ? null : t('bot.slot_' + i)); });
      part('armor', h);
      part('off', slotHtml(map[45], 45, 'armor', map[45] ? null : t('bot.slot_45')));
      h = '';
      [1, 2, 3, 4].forEach(function (i) { h += slotHtml(map[i], i, 'craft'); });
      part('grid', h);
      part('res', slotHtml(map[0], 0, 'result'));
      h = '';
      for (var i = 9; i <= 35; i++) h += slotHtml(map[i], i, 'main');
      part('main', h);
      h = '';
      for (var j = 36; j <= 44; j++) h += slotHtml(map[j], j, 'hot' + (j - 36 === sel ? ' sel' : ''), j - 35);
      part('hot', h);
      if (moveFrom != null) ovGrid.querySelectorAll('.slot[data-slot="' + moveFrom + '"]').forEach(function (x) { x.classList.add('moving'); });
    }
    function curItem() { return st.window ? (st.window.cursor || null) : (st.cursor || null); }
    var floatEl = $('ov-float');
    function renderFloat() {
      var c = ovOpen ? curItem() : null;
      floatEl.hidden = !c;
      floatEl.innerHTML = c ? itemVisual(c) : '';
    }
    function renderOverlay() {
      if (!ovOpen) return;
      var w = st.window;
      if (w) {
        if (ovTab !== 'inv') setOvTab('inv');
        $('ov-title').textContent = w.title || t('bot.window');
        ovGrid.className = 'wingrid';
        ovGrid.innerHTML = windowHtml(w);
        $('ov-hint').textContent = t('bot.win_hint');
      } else {
        $('ov-title').textContent = t('bot.inventory');
        if (ovGrid.className !== 'inv mcinv' || dollName !== String(bot.mc_name || bot.username || '')) invSkeleton();
        fillInv();
        $('ov-hint').textContent = plan.inventory ? t('bot.inv_ov_hint') : t('bot.inv_menu_hint');
      }
      var c = curItem();
      $('ov-cursor').hidden = !c;
      $('ov-cursor-item').innerHTML = c ? cursorHtml({ cursor: c }) : '';
      renderFloat();
    }
    function openOverlay() {
      ovOpen = true;
      overlay.hidden = false;
      stage.classList.add('ov-open');
      if (document.pointerLockElement === hudEl) document.exitPointerLock();
      renderOverlay();
    }
    function invNeedsClose() {
      return plan.inventory && (st.cursor || (st.inventory || []).some(function (it) { return it.s >= 1 && it.s <= 4; }));
    }
    function closeOverlay(sendClose) {
      ovOpen = false;
      overlay.hidden = true;
      stage.classList.remove('ov-open');
      closeMenu();
      renderFloat();
      if (st.window) { if (sendClose) silent({ type: 'closeWindow' }); }
      else if (invNeedsClose()) silent({ type: 'closeInv' }); // 2x2 ızgaradaki ve imleçteki eşyalar envantere döner
    }
    $('ov-close').addEventListener('click', function (e) { e.stopPropagation(); closeOverlay(true); });
    if ($('stage-inv')) $('stage-inv').addEventListener('click', function (e) { e.stopPropagation(); if (ovOpen) closeOverlay(true); else openOverlay(); });
    if ($('stage-tab')) $('stage-tab').addEventListener('click', function (e) { e.stopPropagation(); tabPinned = !tabPinned; showTab(); });
    overlay.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    overlay.addEventListener('mousemove', function (e) {
      if (floatEl.hidden) return;
      var r = overlay.getBoundingClientRect();
      floatEl.style.transform = 'translate(' + Math.round(e.clientX - r.left - 16) + 'px,' + Math.round(e.clientY - r.top - 16) + 'px)';
    });
    // Envanter tıklaması (açık menü yokken)
    function invClick(e, button) {
      var sb = e.target.closest('.slot[data-slot]');
      if (!sb || !plan.inventory) return;
      var n = Number(sb.getAttribute('data-slot'));
      if (moveFrom != null) { onInvSlot(e); return; }
      if (e.shiftKey) { closeMenu(); silent({ type: 'windowClick', slot: n, button: 0, mode: 1 }); return; }
      if (st.cursor || n <= 4) { closeMenu(); silent({ type: 'windowClick', slot: n, button: button, mode: 0 }); return; }
      if (button === 0) { closeMenu(); if (invItem(n)) silent({ type: 'windowClick', slot: n, button: 0, mode: 0 }); return; }
      onInvSlot(e); // sağ tık: eşya menüsü (giy, ye, ele al, at…)
    }
    function dropOutside(e, button) {
      if (e.target !== overlay || !curItem()) return false;
      silent({ type: 'windowClick', slot: -999, button: button, mode: 0 });
      return true;
    }
    overlay.addEventListener('click', function (e) {
      if (e.target.closest('[data-craft],[data-craft-refresh],[data-drop-cursor],[data-ov],[data-craft-q]')) return;
      e.stopPropagation();
      if (dropOutside(e, 0)) return;
      var sb = e.target.closest('.slot[data-slot]');
      if (!sb) return;
      if (st.window) silent({ type: 'windowClick', slot: Number(sb.getAttribute('data-slot')), button: 0, mode: e.shiftKey ? 1 : 0 });
      else invClick(e, 0);
    });
    overlay.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (dropOutside(e, 1)) return;
      var sb = e.target.closest('.slot[data-slot]');
      if (!sb) return;
      if (st.window) silent({ type: 'windowClick', slot: Number(sb.getAttribute('data-slot')), button: 1, mode: e.shiftKey ? 1 : 0 });
      else invClick(e, 1);
    });
    document.addEventListener('keydown', function (e) {
      if (!active || !ovOpen || typing()) return;
      if (e.code === 'KeyE' || e.key === 'Escape') { e.preventDefault(); closeOverlay(true); }
    });

    View = {
      windowChanged: function () {
        if (!active) return;
        if (st.window && !ovOpen) openOverlay();
        else if (!st.window && ovOpen && ovGrid.className === 'wingrid') closeOverlay(false);
        else renderOverlay();
      },
      hud: function () { hud(); renderOverlay(); },
      players: function () { if (!$('hud-tab').hidden) renderTab(); },
      hudEvent: hudEvent,
      applyHud: applyHud,
      chat: chat,
      status: function () {
        if (st.status !== 'online') { unload(); if (active) setMsg(t('bot.view_offline')); }
        else if (active && !loaded) load();
      },
      tab: function (tab) {
        active = tab === 'view';
        if (!active && ovOpen) closeOverlay(false);
        if (active) { hud(); load(); } else unload();
      },
    };
    hud();
  })();

  // ---------- Git / takip et (yol bulma) ----------
  function coord(p) { return Math.floor(p.x) + ' ' + Math.floor(p.y) + ' ' + Math.floor(p.z); }
  function renderNav() {
    var s = st.stats;
    var p = s && s.path;
    var box = $('nav-status');
    if (!box) return;
    var text = t('pf.idle');
    if (p && p.mode === 'follow') text = t('pf.following', { n: p.target, d: p.dist != null ? p.dist : '?' });
    else if (p && p.mode === 'home') text = t('pf.going_home', { d: p.dist != null ? p.dist : '?' });
    else if (p) text = t('pf.going', { t: coord(p.target), d: p.dist != null ? p.dist : '?' });
    box.classList.toggle('on', Boolean(p));
    $('nav-text').textContent = text;
    var h = bot.home;
    $('home-info').textContent = h ? t('pf.home_at', { p: coord(h), dim: h.dim || '?' }) + (s && s.homeDist != null ? t('pf.home_dist', { d: s.homeDist }) : '') : t('pf.home_none');
    $('home-go').disabled = !plan.movement || !h;
    $('home-clear').disabled = !plan.movement || !h;
    $('return-home').checked = Boolean(bot.return_home);
    $('return-home').disabled = !plan.movement || !h;
  }
  function fillFollow() {
    var sel = $('follow-name');
    if (!sel) return;
    var cur = sel.value;
    var me = String(bot.mc_name || bot.username || '');
    var names = (st.players || []).filter(function (n) { return n !== me; });
    sel.innerHTML = '<option value="">' + H.esc(t('pf.pick_player')) + '</option>' + names.map(function (n) { return '<option value="' + H.esc(n) + '">' + H.esc(n) + '</option>'; }).join('');
    if (names.indexOf(cur) >= 0) sel.value = cur;
  }
  if ($('goto-form')) {
    $('goto-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.currentTarget;
      cmd({ type: 'goto', x: Math.round(Number(f.x.value)), y: Math.round(Number(f.y.value)), z: Math.round(Number(f.z.value)) });
    });
    $('follow-btn').addEventListener('click', function () {
      var n = $('follow-name').value;
      if (!n) { H.toast(t('pf.no_player'), true); return; }
      cmd({ type: 'follow', name: n });
    });
    $('nav-stop').addEventListener('click', function () { cmd({ type: 'pathStop' }); });
    $('home-go').addEventListener('click', function () { cmd({ type: 'goHome' }); });
    var homeReq = function (body, okMsg) {
      H.api('/api/bots/' + bot.id + '/home', body).then(function (r) { bot = r.bot; renderNav(); H.toast(okMsg); })
        .catch(function (x) { H.toast(x.message, true); });
    };
    $('home-set').addEventListener('click', function () { homeReq({ action: 'set' }, t('pf.saved')); });
    $('home-clear').addEventListener('click', function () { homeReq({ action: 'clear' }, t('pf.cleared')); });
    $('return-home').addEventListener('change', function (e) {
      H.api('/api/bots/' + bot.id, { return_home: e.target.checked }).then(function (r) { bot = r.bot; renderNav(); })
        .catch(function (x) { H.toast(x.message, true); renderNav(); });
    });
  }

  // ---------- İstatistik ----------
  var TR = D.lang === 'tr';
  var SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'];
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (sec < 3600) return Math.round(sec / 60) + (TR ? ' dk' : ' min');
    var h = sec / 3600;
    return (h >= 100 ? Math.round(h) : h.toFixed(1)).toString().replace('.', TR ? ',' : '.') + (TR ? ' sa' : ' h');
  }
  function fmtDay(k, short) {
    var d = new Date(k + 'T12:00:00');
    return d.toLocaleDateString(TR ? 'tr-TR' : 'en-GB', short ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'long' });
  }
  function fmtClock(ts, short) {
    var d = new Date(ts);
    return short ? d.toLocaleTimeString(TR ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString(TR ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  var statsBusy = false;
  var statsAt = 0;
  function loadStats(force) {
    if (!$('st-kpis') || statsBusy || (!force && Date.now() - statsAt < 30000)) return;
    statsBusy = true;
    document.querySelector('[data-pane="stats"]').classList.add('loading');
    H.api('/api/bots/' + bot.id + '/stats').then(function (d) {
      statsAt = Date.now();
      renderStatsPane(d);
    }).catch(function (x) { H.toast(x.message, true); }).finally(function () {
      statsBusy = false;
      document.querySelector('[data-pane="stats"]').classList.remove('loading');
    });
  }
  function renderStatsPane(d) {
    var k = d.kpi || {};
    var set = function (key, v) { var el = document.querySelector('[data-kpi="' + key + '"]'); if (el) el.textContent = v; };
    set('uptime7', (k.uptime7 != null ? String(k.uptime7).replace('.', TR ? ',' : '.') : '0') + '%');
    set('online7', fmtDur(k.online7));
    set('disconnects7', String(k.disconnects7 || 0));
    set('deaths7', String(k.deaths7 || 0));
    set('avgPing', k.avgPing != null ? k.avgPing + ' ms' : '—');
    $('st-note').textContent = t('sts.note', { tz: d.tz });
    Charts.columns($('ch-online'), {
      title: t('sts.daily_online'), name: t('sts.online'), xName: t('sts.day'),
      data: d.daily.map(function (x) { return { label: fmtDay(x.day, true), tip: fmtDay(x.day, false), value: Math.round(x.online / 36) / 100 }; }),
      fmt: function (v) { return fmtDur(v * 3600); }, yFmt: function (v) { return v + (TR ? ' sa' : ' h'); }, minMax: 1,
    });
    var xs = d.series.map(function (p) { return p.t; });
    Charts.lines($('ch-ping'), {
      title: t('sts.ping24'), xName: t('sts.time'), x: xs, xFmt: fmtClock,
      series: [{ name: t('sts.ping'), color: SERIES[0], values: d.series.map(function (p) { return p.ping; }) }],
      fmt: function (v) { return Math.round(v) + ' ms'; }, yMin: 0,
    });
    Charts.lines($('ch-vitals'), {
      title: t('sts.vitals24'), xName: t('sts.time'), x: xs, xFmt: fmtClock,
      series: [
        { name: t('sts.health'), color: SERIES[0], values: d.series.map(function (p) { return p.health; }) },
        { name: t('sts.food'), color: SERIES[1], values: d.series.map(function (p) { return p.food; }) },
      ],
      fmt: function (v) { return (Math.round(v * 10) / 10) + ' / 20'; }, yFmt: String, yMin: 0, yMax: 20,
    });
    var ICON = { start: 'play', stop: 'stop', connect: 'ok', disconnect: 'err', death: 'warn', error: 'err', schedule: 'info' };
    $('ev-list').innerHTML = d.events.length ? d.events.map(function (e) {
      var detail = e.detail === 'manual' ? t('sts.by_manual') : e.detail === 'schedule' ? t('sts.by_schedule') : (e.detail || '');
      return '<div class="ev ev-' + (ICON[e.kind] || 'info') + '"><span class="ev-dot"></span><span class="ev-t mono">' + H.esc(fmtClock(e.t, false)) + '</span>' +
        '<span class="ev-k">' + H.esc(t('sts.ev.' + e.kind)) + '</span><span class="ev-d">' + H.esc(detail) + '</span></div>';
    }).join('') : '<p class="muted small">' + H.esc(t('sts.empty')) + '</p>';
  }
  if ($('st-refresh')) $('st-refresh').addEventListener('click', function () { loadStats(true); });

  // ---------- Zamanlayıcı ----------
  var schedules = [];
  var DAY_KEYS = ['sch.d1', 'sch.d2', 'sch.d3', 'sch.d4', 'sch.d5', 'sch.d6', 'sch.d7'];
  function daysLabel(mask) {
    if (mask === 127) return t('sch.every');
    if (mask === 31) return t('sch.weekdays');
    if (mask === 96) return t('sch.weekend');
    return DAY_KEYS.filter(function (k, i) { return mask & (1 << i); }).map(function (k) { return t(k); }).join(', ');
  }
  function renderSchedules() {
    var el = $('sch-list');
    if (!el) return;
    el.innerHTML = schedules.length ? schedules.map(function (s) {
      var parts = [];
      if (s.start_at) parts.push(t('sch.rule_start', { t: s.start_at }));
      if (s.stop_at) parts.push(t('sch.rule_stop', { t: s.stop_at }));
      return '<div class="sch-row' + (s.enabled ? '' : ' off') + '"><label class="switch small"><input type="checkbox" data-sch-toggle="' + s.id + '"' + (s.enabled ? ' checked' : '') + (plan.scheduler ? '' : ' disabled') + '><span></span></label>' +
        '<div class="sch-main"><strong>' + H.esc(daysLabel(s.days)) + '</strong><span class="muted small">' + H.esc(parts.join(' · ')) + '</span></div>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-sch-del="' + s.id + '">' + H.esc(t('sch.del')) + '</button></div>';
    }).join('') : '<p class="muted small">' + H.esc(t('sch.empty')) + '</p>';
  }
  function loadSchedules() {
    if (!$('sch-list')) return;
    H.api('/api/bots/' + bot.id + '/schedules').then(function (r) { schedules = r.schedules || []; renderSchedules(); }).catch(function () {});
  }
  if ($('sch-add-btn')) {
    $('sch-add-btn').addEventListener('click', function () {
      var mask = 0;
      document.querySelectorAll('#sch-days input').forEach(function (c) { if (c.checked) mask |= 1 << Number(c.value); });
      if (!mask) { H.toast(t('sch.days_required'), true); return; }
      H.api('/api/bots/' + bot.id + '/schedules', { days: mask, start_at: $('sch-start').value || null, stop_at: $('sch-stop').value || null })
        .then(function () { H.toast(t('sch.added')); $('sch-start').value = ''; $('sch-stop').value = ''; loadSchedules(); })
        .catch(function (x) { H.toast(x.message, true); });
    });
    $('sch-list').addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-sch-toggle');
      if (!id) return;
      H.api('/api/schedules/' + id, { enabled: e.target.checked }).then(loadSchedules).catch(function (x) { H.toast(x.message, true); loadSchedules(); });
    });
    $('sch-list').addEventListener('click', function (e) {
      var id = e.target.getAttribute('data-sch-del');
      if (!id) return;
      H.api('/api/schedules/' + id + '/delete', {}).then(loadSchedules).catch(function (x) { H.toast(x.message, true); });
    });
  }

  // ---------- Başlat ----------
  if (bot.label) $('bot-name').textContent = bot.label;
  fillSettings();
  renderAuto();
  renderStatus();
  renderInventory();
  renderNav();
  connect();
  loadMacros();
})();
