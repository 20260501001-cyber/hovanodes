(function () {
  'use strict';
  var t = H.t;
  var state = { bots: [], servers: [], plan: {} };
  var botsEl = document.getElementById('bots');
  var serversEl = document.getElementById('servers');
  var usageEl = document.getElementById('usage');
  var selected = {};
  var isRunning = function (b) { return b.status !== 'stopped' && b.status !== 'error'; };

  function statusText(b) {
    if (b.locked) return t('err.limit_bots', { n: state.plan.bots });
    var s = t('st.' + b.status);
    if (b.status === 'online' && b.since) s += ' · ' + H.dur(Date.now() - b.since);
    if (b.status === 'reconnecting' && b.nextRetry) s += ' · ' + Math.max(0, Math.round((b.nextRetry - Date.now()) / 1000)) + 's';
    return s;
  }

  function renderBots() {
    if (!state.bots.length) {
      botsEl.innerHTML = '<div class="empty">' + H.esc(t('dash.empty_bots')) + '</div>';
      return;
    }
    botsEl.innerHTML = state.bots.map(function (b) {
      var running = b.status !== 'stopped' && b.status !== 'error';
      var srv = b.server ? b.server.host + (b.server.port !== 25565 ? ':' + b.server.port : '') : t('dash.no_server');
      return '<div class="row ' + (b.locked ? 'is-locked-row' : '') + (selected[b.id] ? ' is-sel' : '') + '" data-id="' + b.id + '">' +
        '<div class="row-main"><input type="checkbox" class="sel" data-sel="' + b.id + '" aria-label="' + H.esc(t('dash.select')) + '"' + (selected[b.id] ? ' checked' : '') + '><span class="dot s-' + b.status + '"></span>' +
        '<a href="/bots/' + b.id + '"><strong>' + H.esc(b.label || b.mc_name || b.username) + '</strong>' +
        '<div class="row-sub">' + H.esc(b.auth === 'microsoft' ? 'Microsoft' : 'Cracked') + (b.mc_name && b.label ? ' · ' + H.esc(b.mc_name) : '') + '</div></a></div>' +
        '<div class="row-sub row-sub-col" title="' + H.esc(srv) + '">' + H.esc(srv) + '</div>' +
        '<div class="row-status" data-status="' + b.id + '">' + H.esc(statusText(b)) + '</div>' +
        '<div class="row-actions-r">' +
        (running
          ? '<button class="btn btn-sm btn-outline" data-stop="' + b.id + '">' + H.esc(t('dash.stop')) + '</button>'
          : '<button class="btn btn-sm btn-primary" data-start="' + b.id + '"' + (b.locked ? ' disabled' : '') + '>' + H.esc(t('dash.start')) + '</button>') +
        '<a class="btn btn-sm btn-ghost" href="/bots/' + b.id + '">' + H.esc(t('dash.open')) + '</a>' +
        '</div></div>';
    }).join('');
  }

  function renderServers() {
    if (!state.servers.length) {
      serversEl.innerHTML = '<div class="empty">' + H.esc(t('dash.empty_servers')) + '</div>';
      return;
    }
    serversEl.innerHTML = state.servers.map(function (s) {
      return '<div class="row row-server"><div class="row-main"><strong>' + H.esc(s.name) + '</strong></div>' +
        '<div class="row-sub mono">' + H.esc(s.host + (s.port !== 25565 ? ':' + s.port : '')) + '</div>' +
        '<div class="row-sub mono">' + H.esc(s.version === 'auto' ? 'auto' : s.version) + '</div>' +
        '<div class="row-actions-r"><button class="btn btn-xs btn-ghost" data-edit-server="' + s.id + '">' + H.esc(t('dash.edit')) + '</button>' +
        '<button class="btn btn-xs btn-ghost" data-del-server="' + s.id + '">' + H.esc(t('dash.delete')) + '</button></div></div>';
    }).join('');
  }

  function renderTiles() {
    var n = { online: 0, busy: 0, stopped: 0 };
    state.bots.forEach(function (b) {
      if (b.status === 'online') n.online++;
      else if (isRunning(b)) n.busy++;
      else n.stopped++;
    });
    document.getElementById('k-online').textContent = n.online + ' / ' + state.bots.length;
    document.getElementById('k-busy').textContent = String(n.busy);
    document.getElementById('k-stopped').textContent = String(n.stopped);
    document.getElementById('k-servers').textContent = String(state.servers.length);
  }
  function renderBulk() {
    var ids = Object.keys(selected).filter(function (k) { return selected[k]; });
    document.getElementById('bulkbar').hidden = state.bots.length < 2;
    document.getElementById('sel-count').textContent = ids.length ? t('dash.bulk_selected', { n: ids.length }) : '';
    var all = document.getElementById('sel-all');
    all.checked = ids.length > 0 && ids.length === state.bots.length;
    all.indeterminate = ids.length > 0 && ids.length < state.bots.length;
    document.querySelectorAll('[data-bulk] span').forEach(function (sp) { sp.textContent = sp.getAttribute(ids.length ? 'data-sel' : 'data-all'); });
  }

  function renderUsage() {
    usageEl.textContent = t('dash.usage_bots') + ' ' + state.bots.length + '/' + state.plan.bots + ' · ' +
      t('dash.usage_servers') + ' ' + state.servers.length + '/' + (state.plan.servers >= 999 ? '∞' : state.plan.servers);
  }

  function load() {
    return H.api('/api/state').then(function (s) {
      state = s;
      Object.keys(selected).forEach(function (k) { if (!state.bots.some(function (b) { return String(b.id) === k; })) delete selected[k]; });
      renderBots(); renderServers(); renderUsage(); renderTiles(); renderBulk();
    });
  }

  // Canlı durum
  function connect() {
    var es = new EventSource('/api/events');
    es.addEventListener('status', function (e) {
      var d = JSON.parse(e.data);
      var b = state.bots.find(function (x) { return x.id === d.id; });
      if (!b) return;
      var wasRunning = b.status !== 'stopped' && b.status !== 'error';
      Object.assign(b, d);
      var isRunning = b.status !== 'stopped' && b.status !== 'error';
      renderTiles();
      if (wasRunning !== isRunning) renderBots();
      else {
        var row = botsEl.querySelector('.row[data-id="' + b.id + '"]');
        if (row) {
          row.querySelector('.dot').className = 'dot s-' + b.status;
          row.querySelector('[data-status]').textContent = statusText(b);
        }
      }
    });
  }
  setInterval(function () {
    state.bots.forEach(function (b) {
      if (b.status !== 'online' && b.status !== 'reconnecting') return;
      var el = botsEl.querySelector('[data-status="' + b.id + '"]');
      if (el) el.textContent = statusText(b);
    });
  }, 1000);

  // Seçim ve toplu işlem
  document.addEventListener('change', function (e) {
    if (e.target.matches('.sel')) {
      selected[e.target.getAttribute('data-sel')] = e.target.checked;
      e.target.closest('.row').classList.toggle('is-sel', e.target.checked);
      renderBulk();
    } else if (e.target.id === 'sel-all') {
      state.bots.forEach(function (b) { selected[b.id] = e.target.checked; });
      renderBots(); renderBulk();
    }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-bulk]');
    if (!b) return;
    var action = b.getAttribute('data-bulk');
    var ids = Object.keys(selected).filter(function (k) { return selected[k]; }).map(Number);
    if (action === 'stop' && !confirm(t('dash.bulk_confirm_stop'))) return;
    document.querySelectorAll('[data-bulk]').forEach(function (x) { H.busy(x, true); });
    H.api('/api/bots/bulk', { action: action, ids: ids }).then(function (r) {
      var fails = (r.results || []).filter(function (x) { return x.error; });
      var ok = (r.results || []).filter(function (x) { return !x.error && !x.skipped; }).length;
      H.toast(fails.length ? t('dash.bulk_fail', { n: fails.length, e: fails[0].error }) : t('dash.bulk_done', { ok: ok }), fails.length > 0);
      return load();
    }).catch(function (x) { H.toast(x.message, true); })
      .finally(function () { document.querySelectorAll('[data-bulk]').forEach(function (x) { H.busy(x, false); }); });
  });

  // Başlat / durdur / sunucu düzenle / sil
  document.addEventListener('click', function (e) {
    var el;
    if ((el = e.target.closest('[data-start]'))) {
      H.busy(el, true);
      H.api('/api/bots/' + el.getAttribute('data-start') + '/start', {}).then(load)
        .catch(function (err) { H.toast(err.message, true); }).finally(function () { H.busy(el, false); });
    } else if ((el = e.target.closest('[data-stop]'))) {
      H.busy(el, true);
      H.api('/api/bots/' + el.getAttribute('data-stop') + '/stop', {}).then(load)
        .catch(function (err) { H.toast(err.message, true); }).finally(function () { H.busy(el, false); });
    } else if ((el = e.target.closest('[data-del-server]'))) {
      if (!confirm(t('dash.confirm_delete'))) return;
      H.api('/api/servers/' + el.getAttribute('data-del-server') + '/delete', {}).then(load)
        .catch(function (err) { H.toast(err.message, true); });
    } else if ((el = e.target.closest('[data-edit-server]'))) {
      var s = state.servers.find(function (x) { return String(x.id) === el.getAttribute('data-edit-server'); });
      var dlg = document.getElementById('dlg-server');
      var f = dlg.querySelector('form');
      f.id.value = s.id; f.name.value = s.name; f.host.value = s.host; f.port.value = s.port; f.version.value = s.version;
      f.querySelector('h2').textContent = f.querySelector('h2').getAttribute('data-title-edit');
      dlg.showModal();
    }
  });

  // Sunucu formu
  var serverDlg = document.getElementById('dlg-server');
  serverDlg.addEventListener('prepare', function () {
    var f = serverDlg.querySelector('form');
    f.reset(); f.id.value = '';
    f.querySelector('h2').textContent = f.querySelector('h2').getAttribute('data-title-new');
    f.querySelector('.form-err').hidden = true;
  });
  serverDlg.querySelector('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var d = H.formData(f);
    var url = d.id ? '/api/servers/' + d.id : '/api/servers';
    var err = f.querySelector('.form-err');
    H.api(url, d).then(function () { serverDlg.close(); return load(); })
      .catch(function (x) { err.textContent = x.message; err.hidden = false; });
  });

  // Bot formu
  var botDlg = document.getElementById('dlg-bot');
  var botForm = botDlg.querySelector('form');
  function syncAuth() {
    var ms = botForm.querySelector('input[name=auth]:checked').value === 'microsoft';
    var label = botForm.querySelector('[data-offline]');
    label.textContent = label.getAttribute(ms ? 'data-microsoft' : 'data-offline');
    botForm.username.pattern = ms ? '.{1,32}' : '[A-Za-z0-9_]{3,16}';
    botForm.username.maxLength = ms ? 32 : 16;
    botForm.username.placeholder = ms ? '' : 'Steve_AFK';
    botForm.querySelector('.ms-hint').hidden = !ms;
  }
  botForm.addEventListener('change', function (e) { if (e.target.name === 'auth') syncAuth(); });
  botDlg.addEventListener('prepare', function () {
    botForm.reset();
    syncAuth();
    botForm.querySelector('.form-err').hidden = true;
    botForm.server_id.innerHTML = '<option value="">' + H.esc(t('f.none')) + '</option>' + state.servers.map(function (s) {
      return '<option value="' + s.id + '">' + H.esc(s.name + ' — ' + s.host) + '</option>';
    }).join('');
    if (state.servers.length) botForm.server_id.value = state.servers[0].id;
  });
  botForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = H.formData(botForm);
    var err = botForm.querySelector('.form-err');
    H.api('/api/bots', d).then(function (r) { botDlg.close(); location.href = '/bots/' + r.id; })
      .catch(function (x) { err.textContent = x.message; err.hidden = false; });
  });

  load().then(connect).catch(function (e) { H.toast(e.message, true); });
})();
