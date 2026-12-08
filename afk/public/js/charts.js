/* HovaAFK — küçük SVG grafik çizici (harici kütüphane yok; CSP 'self').
 * Charts.columns(el, { data:[{label, value, tip?}], fmt, title })
 * Charts.lines(el, { x:[t], series:[{name, color, values:[]}], xFmt, fmt, yMin, yMax })
 * Her grafik: yatay ince ızgara, fareyle/klavyeyle ipucu, altında tablo görünümü.
 */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var PAD = { t: 18, r: 14, b: 26, l: 42 };

  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function hel(tag, cls, parent, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  // Temiz eksen değerleri (0, 5, 10… / 0, 250, 500…)
  function niceTicks(min, max, count) {
    if (max <= min) max = min + 1;
    var span = max - min;
    var step = Math.pow(10, Math.floor(Math.log10(span / count)));
    var err = (count * step) / span;
    if (err <= 0.15) step *= 10; else if (err <= 0.35) step *= 5; else if (err <= 0.75) step *= 2;
    var lo = Math.floor(min / step) * step;
    var hi = Math.ceil(max / step) * step;
    var out = [];
    for (var v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }

  function frame(root, opts) {
    root.innerHTML = '';
    root.classList.add('chart');
    var box = hel('div', 'chart-box', root);
    var tip = hel('div', 'chart-tip', box);
    tip.hidden = true;
    var w = Math.max(260, Math.round(box.clientWidth || root.clientWidth || 600));
    var h = opts.height || 200;
    var svg = el('svg', { viewBox: '0 0 ' + w + ' ' + h, width: w, height: h, role: 'img', 'aria-label': opts.title || '' }, box);
    return { box: box, tip: tip, svg: svg, w: w, h: h };
  }

  function showTip(f, x, y, head, rows) {
    var tip = f.tip;
    tip.innerHTML = '';
    rows.forEach(function (r) {
      var row = hel('div', 'ct-row', tip);
      if (r.color) { var k = hel('i', 'ct-key', row); k.style.background = r.color; }
      hel('strong', null, row, r.value);
      if (r.name) hel('span', null, row, r.name);
    });
    if (head) hel('div', 'ct-head', tip, head);
    tip.hidden = false;
    var bw = f.box.clientWidth;
    var tw = tip.offsetWidth;
    var left = x + 12 + tw > bw ? x - tw - 12 : x + 12;
    tip.style.left = Math.max(0, left) + 'px';
    tip.style.top = Math.max(0, y - tip.offsetHeight - 8) + 'px';
  }

  function axisY(f, ticks, y, fmt) {
    var g = el('g', { class: 'c-grid' }, f.svg);
    ticks.forEach(function (v) {
      var yy = Math.round(y(v)) + 0.5;
      el('line', { x1: PAD.l, x2: f.w - PAD.r, y1: yy, y2: yy }, g);
      var tx = el('text', { x: PAD.l - 8, y: yy + 4, 'text-anchor': 'end', class: 'c-tick' }, g);
      tx.textContent = fmt(v);
    });
  }

  function table(root, head, rows) {
    var d = hel('details', 'chart-table', root);
    hel('summary', null, d, (window.H && H.t('chart.table')) || 'Tablo');
    var wrap = hel('div', 'table-wrap', d);
    var tb = hel('table', 'table', wrap);
    var tr = hel('tr', null, hel('thead', null, tb));
    head.forEach(function (x) { hel('th', null, tr, x); });
    var body = hel('tbody', null, tb);
    rows.forEach(function (r) {
      var row = hel('tr', null, body);
      r.forEach(function (c) { hel('td', null, row, c); });
    });
  }

  function watch(root, draw) {
    if (root._ro) root._ro.disconnect();
    var last = 0;
    root._ro = new ResizeObserver(function () {
      var w = Math.round(root.clientWidth);
      if (Math.abs(w - last) < 8) return;
      last = w;
      draw();
    });
    root._ro.observe(root);
  }

  // ---------- Sütun grafik ----------
  function columns(root, opts) {
    function draw() {
      var data = opts.data || [];
      var fmt = opts.fmt || String;
      var f = frame(root, opts);
      var max = Math.max.apply(null, data.map(function (d) { return d.value || 0; }).concat([opts.minMax || 1]));
      var ticks = niceTicks(0, max, 4);
      var top = ticks[ticks.length - 1];
      var ih = f.h - PAD.t - PAD.b;
      var y = function (v) { return PAD.t + ih - (v / top) * ih; };
      axisY(f, ticks, y, opts.yFmt || fmt);
      var band = (f.w - PAD.l - PAD.r) / Math.max(1, data.length);
      var bw = Math.max(3, Math.min(24, band * 0.62));
      var base = y(0);
      var peak = -1;
      data.forEach(function (d, i) { if (d.value > 0 && (peak < 0 || d.value > data[peak].value)) peak = i; });
      var labelEvery = Math.ceil(data.length / Math.max(2, Math.floor((f.w - PAD.l) / 54)));
      data.forEach(function (d, i) {
        var cx = PAD.l + band * i + band / 2;
        var x = cx - bw / 2;
        var v = d.value || 0;
        var yy = y(v);
        var hgt = base - yy;
        if (v > 0) {
          var r = Math.min(4, bw / 2, hgt);
          var p = 'M' + x + ',' + base + 'V' + (yy + r) + 'Q' + x + ',' + yy + ' ' + (x + r) + ',' + yy + 'H' + (x + bw - r) +
            'Q' + (x + bw) + ',' + yy + ' ' + (x + bw) + ',' + (yy + r) + 'V' + base + 'Z';
          el('path', { d: p, class: 'c-bar', fill: opts.color || 'var(--series-1)', 'data-i': i }, f.svg);
        }
        if ((data.length - 1 - i) % labelEvery === 0) { // en yeni günden geriye doğru etiketle
          var t = el('text', { x: cx, y: f.h - 8, 'text-anchor': 'middle', class: 'c-tick' }, f.svg);
          t.textContent = d.label;
        }
        if (i === peak) {
          var vt = el('text', { x: cx, y: yy - 6, 'text-anchor': 'middle', class: 'c-val' }, f.svg);
          vt.textContent = fmt(v);
        }
        // Çubuktan büyük tıklama/odak alanı
        var hit = el('rect', { x: PAD.l + band * i, y: PAD.t, width: band, height: ih, class: 'c-hit', tabindex: 0, 'aria-label': d.label + ': ' + fmt(v) }, f.svg);
        var on = function () {
          f.svg.querySelectorAll('.c-bar.on').forEach(function (b) { b.classList.remove('on'); });
          var bar = f.svg.querySelector('.c-bar[data-i="' + i + '"]');
          if (bar) bar.classList.add('on');
          showTip(f, cx, Math.min(yy, base - 4), d.tip || d.label, [{ value: fmt(v), name: opts.name || '' }]);
        };
        hit.addEventListener('pointermove', on);
        hit.addEventListener('focus', on);
        var off = function () { f.tip.hidden = true; f.svg.querySelectorAll('.c-bar.on').forEach(function (b) { b.classList.remove('on'); }); };
        hit.addEventListener('pointerleave', off);
        hit.addEventListener('blur', off);
      });
      el('line', { x1: PAD.l, x2: f.w - PAD.r, y1: Math.round(base) + 0.5, y2: Math.round(base) + 0.5, class: 'c-base' }, f.svg);
      if (opts.table !== false) table(root, [opts.xName || '', opts.name || ''], data.map(function (d) { return [d.tip || d.label, fmt(d.value || 0)]; }));
    }
    draw();
    watch(root, draw);
  }

  // ---------- Çizgi grafik ----------
  function lines(root, opts) {
    function draw() {
      var xs = opts.x || [];
      var series = opts.series || [];
      var fmt = opts.fmt || String;
      var xFmt = opts.xFmt || String;
      var f = frame(root, opts);
      var vals = [];
      series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null && v !== undefined) vals.push(v); }); });
      var lo = opts.yMin !== undefined ? opts.yMin : Math.min.apply(null, vals.concat([0]));
      var hi = opts.yMax !== undefined ? opts.yMax : Math.max.apply(null, vals.concat([lo + 1]));
      var ticks = niceTicks(lo, hi, 4);
      lo = ticks[0]; hi = ticks[ticks.length - 1];
      var ih = f.h - PAD.t - PAD.b;
      var iw = f.w - PAD.l - PAD.r;
      var y = function (v) { return PAD.t + ih - ((v - lo) / (hi - lo)) * ih; };
      var x = function (i) { return PAD.l + (xs.length > 1 ? (i / (xs.length - 1)) * iw : iw / 2); };
      axisY(f, ticks, y, opts.yFmt || fmt);
      el('line', { x1: PAD.l, x2: f.w - PAD.r, y1: Math.round(y(lo)) + 0.5, y2: Math.round(y(lo)) + 0.5, class: 'c-base' }, f.svg);
      var every = Math.ceil(xs.length / Math.max(2, Math.floor(iw / 70)));
      xs.forEach(function (t, i) {
        if (i % every !== 0) return;
        var tx = el('text', { x: x(i), y: f.h - 8, 'text-anchor': 'middle', class: 'c-tick' }, f.svg);
        tx.textContent = xFmt(t, true);
      });
      series.forEach(function (s) {
        var d = '';
        var pen = false;
        s.values.forEach(function (v, i) {
          if (v === null || v === undefined) { pen = false; return; }
          d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1);
          pen = true;
        });
        if (series.length === 1 && d) {
          // Tek seride hafif alan dolgusu
          var area = '';
          var seg = [];
          var flush = function () {
            if (seg.length > 1) area += 'M' + seg[0][0] + ',' + y(lo) + seg.map(function (p) { return 'L' + p[0] + ',' + p[1]; }).join('') + 'L' + seg[seg.length - 1][0] + ',' + y(lo) + 'Z';
            seg = [];
          };
          s.values.forEach(function (v, i) { if (v === null || v === undefined) flush(); else seg.push([x(i).toFixed(1), y(v).toFixed(1)]); });
          flush();
          el('path', { d: area, class: 'c-area', fill: s.color }, f.svg);
        }
        el('path', { d: d, class: 'c-line', stroke: s.color }, f.svg);
        // Son değere uç noktası (+ tek seride değer etiketi)
        for (var i = s.values.length - 1; i >= 0; i--) {
          if (s.values[i] === null || s.values[i] === undefined) continue;
          el('circle', { cx: x(i), cy: y(s.values[i]), r: 4, class: 'c-dot', fill: s.color }, f.svg);
          if (series.length === 1) {
            var lt = el('text', { x: Math.min(x(i), f.w - PAD.r) - 6, y: y(s.values[i]) - 9, 'text-anchor': 'end', class: 'c-val' }, f.svg);
            lt.textContent = fmt(s.values[i]);
          }
          break;
        }
      });
      // Artı imleci: işaretçinin en yakın X'ine oturur, tüm serileri listeler
      var cross = el('line', { y1: PAD.t, y2: PAD.t + ih, class: 'c-cross' }, f.svg);
      cross.style.display = 'none';
      var dots = series.map(function (s) { var c = el('circle', { r: 4, class: 'c-dot', fill: s.color }, f.svg); c.style.display = 'none'; return c; });
      var cur = -1;
      var hit = el('rect', { x: PAD.l, y: PAD.t, width: iw, height: ih, class: 'c-hit', tabindex: 0, 'aria-label': opts.title || '' }, f.svg);
      var at = function (i) {
        if (i < 0 || i >= xs.length) return;
        cur = i;
        var cx = x(i);
        cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.style.display = '';
        var rows = [];
        var topY = PAD.t + ih;
        series.forEach(function (s, k) {
          var v = s.values[i];
          if (v === null || v === undefined) { dots[k].style.display = 'none'; rows.push({ color: s.color, value: '—', name: s.name }); return; }
          dots[k].setAttribute('cx', cx); dots[k].setAttribute('cy', y(v)); dots[k].style.display = '';
          topY = Math.min(topY, y(v));
          rows.push({ color: s.color, value: fmt(v), name: s.name });
        });
        showTip(f, cx, topY, xFmt(xs[i], false), rows);
      };
      hit.addEventListener('pointermove', function (e) {
        var r = f.svg.getBoundingClientRect();
        var px = ((e.clientX - r.left) / r.width) * f.w;
        at(Math.round(((px - PAD.l) / iw) * (xs.length - 1)));
      });
      hit.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); at(Math.min(xs.length - 1, cur + 1)); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); at(Math.max(0, cur < 0 ? xs.length - 1 : cur - 1)); }
      });
      hit.addEventListener('focus', function () { at(cur < 0 ? xs.length - 1 : cur); });
      var off = function () { f.tip.hidden = true; cross.style.display = 'none'; dots.forEach(function (d) { d.style.display = 'none'; }); };
      hit.addEventListener('pointerleave', off);
      hit.addEventListener('blur', off);

      if (series.length > 1) {
        var lg = hel('div', 'chart-legend', root);
        series.forEach(function (s) {
          var it = hel('span', null, lg);
          var k = hel('i', 'lg-line', it); k.style.background = s.color;
          it.appendChild(document.createTextNode(s.name));
        });
      }
      if (opts.table !== false) {
        table(root, [opts.xName || ''].concat(series.map(function (s) { return s.name; })),
          xs.map(function (t, i) { return [xFmt(t, false)].concat(series.map(function (s) { var v = s.values[i]; return v === null || v === undefined ? '—' : fmt(v); })); }).reverse());
      }
    }
    draw();
    watch(root, draw);
  }

  window.Charts = { columns: columns, lines: lines };
})();
