/* Ortak yardımcılar — tüm sayfalarda yüklenir. */
(function () {
  'use strict';
  var H = {};
  window.H = H;

  var dataEl = document.getElementById('page-data');
  H.data = dataEl ? JSON.parse(dataEl.textContent) : {};
  var dict = (H.data && H.data.i18n) || {};
  H.t = function (key, vars) {
    var s = dict[key] != null ? dict[key] : key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  };

  var meta = document.querySelector('meta[name="csrf"]');
  H.csrf = meta ? meta.getAttribute('content') : '';

  H.api = function (url, body, method) {
    return fetch(url, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': H.csrf },
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || j.error) {
          var e = new Error(j.message || H.t(j.error || 'err.generic'));
          e.code = j.error;
          throw e;
        }
        return j;
      });
    });
  };

  var toastTimer;
  H.toast = function (msg, isErr) {
    var el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.toggle('err', Boolean(isErr));
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3500);
  };

  // Açılış sayfasındaki MC dokuları: yüklenemezse yedek ikon görünür
  function texBroken(img) { img.classList.add('broken'); }
  document.addEventListener('error', function (e) {
    var el = e.target;
    if (el && el.tagName === 'IMG' && el.classList && el.classList.contains('mc-tex')) texBroken(el);
  }, true);
  document.querySelectorAll('img.mc-tex').forEach(function (img) { if (img.complete && img.naturalWidth === 0) texBroken(img); });

  H.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /** Minecraft § kodlu metni güvenli HTML'e çevirir. */
  H.mc = function (text) {
    var out = '';
    var color = null;
    var fmt = {};
    var hex = null;
    var buf = '';
    function flush() {
      if (!buf) return;
      var cls = [];
      if (color) cls.push('mc-' + color);
      Object.keys(fmt).forEach(function (k) { cls.push('mc-' + k); });
      var style = hex ? ' style="color:' + hex + '"' : '';
      out += cls.length || style ? '<span class="' + cls.join(' ') + '"' + style + '>' + H.esc(buf) + '</span>' : H.esc(buf);
      buf = '';
    }
    var s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === '§' && i + 1 < s.length) {
        var c = s[i + 1].toLowerCase();
        if (c === '#' && /^[0-9a-f]{6}$/i.test(s.substr(i + 2, 6))) {
          flush(); hex = '#' + s.substr(i + 2, 6); color = null; fmt = {}; i += 7; continue;
        }
        if (c === 'x' && i + 13 < s.length + 1) {
          var m = s.substr(i, 14).match(/^§x(§[0-9a-f]){6}$/i);
          if (m) { flush(); hex = '#' + m[0].replace(/§x|§/gi, ''); color = null; fmt = {}; i += 13; continue; }
        }
        if (/[0-9a-f]/.test(c)) { flush(); color = c; hex = null; fmt = {}; i++; continue; }
        if (/[klmno]/.test(c)) { flush(); fmt[c] = true; i++; continue; }
        if (c === 'r') { flush(); color = null; hex = null; fmt = {}; i++; continue; }
      }
      buf += ch;
    }
    flush();
    return out;
  };

  H.dur = function (ms) {
    if (!ms || ms < 0) return '—';
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d ? d + 'g ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s);
  };

  H.formData = function (form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value;
    });
    return o;
  };

  H.busy = function (btn, on) { if (btn) btn.classList.toggle('is-busy', on); };

  // Dialog aç/kapat
  document.addEventListener('click', function (e) {
    var open = e.target.closest('[data-open]');
    if (open) {
      var d = document.getElementById(open.getAttribute('data-open'));
      if (d && d.showModal) { d.dispatchEvent(new CustomEvent('prepare', { detail: open })); d.showModal(); }
    }
    var close = e.target.closest('[data-close]');
    if (close) { var dl = close.closest('dialog'); if (dl) dl.close(); }
  });

  // Onay isteyen formlar
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.hasAttribute && f.hasAttribute('data-confirm') && !confirm(f.getAttribute('data-confirm'))) e.preventDefault();
  }, true);

  // Admin: hızlı gün ekleme
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-days]');
    if (!b) return;
    var input = b.form && b.form.querySelector('[name="add_days"]');
    if (input) input.value = b.getAttribute('data-days');
  });

  // Aylık / yıllık fiyat düğmesi
  document.querySelectorAll('[data-period-toggle]').forEach(function (tg) {
    tg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-period]');
      if (!b) return;
      var p = b.getAttribute('data-period');
      tg.querySelectorAll('[data-period]').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.querySelectorAll('[data-monthly]').forEach(function (el) { el.textContent = el.getAttribute('data-' + p); });
      document.body.setAttribute('data-period', p);
    });
  });
})();
