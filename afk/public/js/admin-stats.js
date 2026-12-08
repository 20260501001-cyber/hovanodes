(function () {
  'use strict';
  var t = H.t;
  var d = H.data.charts;
  if (!d || !window.Charts) return;
  var TR = H.data.lang === 'tr';
  var loc = TR ? 'tr-TR' : 'en-GB';
  function day(k, short) {
    var x = new Date(k + 'T12:00:00');
    return x.toLocaleDateString(loc, short ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'long' });
  }
  function money(cur) {
    var f = new Intl.NumberFormat(loc, { style: 'currency', currency: cur, maximumFractionDigits: cur === 'USD' ? 2 : 0 });
    return function (v) { return f.format(v || 0); };
  }
  // Eksen: para birimi başlıkta yazdığı için sade sayı (2.000 / 25)
  function compact() {
    var f = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
    return function (v) { return f.format(v || 0); };
  }
  ['TRY', 'USD'].forEach(function (cur) {
    Charts.columns(document.getElementById(cur === 'TRY' ? 'ch-rev-try' : 'ch-rev-usd'), {
      title: t(cur === 'TRY' ? 'adm.ch_revenue_try' : 'adm.ch_revenue_usd'), name: t('adm.revenue'), xName: t('sts.day'),
      data: d.revenue.map(function (r) { return { label: day(r.day, true), tip: day(r.day, false), value: r[cur] }; }),
      fmt: money(cur), yFmt: compact(cur), minMax: cur === 'USD' ? 10 : 100,
    });
  });
  Charts.columns(document.getElementById('ch-signups'), {
    title: t('adm.ch_signups'), name: t('adm.signups'), xName: t('sts.day'),
    data: d.signups.map(function (r) { return { label: day(r.day, true), tip: day(r.day, false), value: r.n }; }),
    fmt: String, minMax: 4,
  });
  Charts.lines(document.getElementById('ch-bots'), {
    title: t('adm.ch_bots'), xName: t('sts.time'),
    x: d.system.map(function (p) { return p.t; }),
    xFmt: function (ts, short) {
      var x = new Date(ts);
      return short ? x.toLocaleDateString(loc, { day: 'numeric', month: 'short' }) : x.toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    },
    series: [
      { name: t('adm.series_running'), color: 'var(--series-2)', values: d.system.map(function (p) { return p.running; }) },
      { name: t('adm.series_online'), color: 'var(--series-1)', values: d.system.map(function (p) { return p.online; }) },
    ],
    fmt: function (v) { return String(Math.round(v * 10) / 10); }, yMin: 0,
  });
})();
