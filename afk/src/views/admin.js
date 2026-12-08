'use strict';
const { html } = require('../lib/html');
const { layout, icon, fmtDate } = require('./layout');
const { money } = require('./marketing');
const plans = require('../plans');
const config = require('../config');
const shopier = require('../lib/shopier');
const { clientDict } = require('../i18n');

function tabs(ctx, active) {
  const { t } = ctx;
  const items = [['overview', '/admin', t('adm.tab_overview')], ['users', '/admin/users', t('adm.tab_users')], ['plans', '/admin/plans', t('adm.tab_plans')], ['settings', '/admin/settings', t('adm.tab_settings')]];
  return html`<nav class="tabs">${items.map(([k, href, label]) => html`<a href="${href}" class="${k === active ? 'on' : ''}">${label}</a>`)}</nav>`;
}

function page(ctx, active, title, body, opts = {}) {
  return layout(ctx, {
    title, kind: 'app', wide: true, scripts: opts.scripts, data: opts.data,
    body: html`<div class="wrap wrap-wide">
      <div class="page-head"><h1>${ctx.t('adm.title')}</h1>${opts.actions || ''}</div>
      ${tabs(ctx, active)}
      ${ctx.query.ok ? html`<div class="alert alert-ok">${ctx.t('common.saved')}</div>` : ''}
      ${opts.error ? html`<div class="alert alert-err">${opts.error}</div>` : ''}
      ${body}
    </div>`,
  });
}

const planLabel = (id, lang) => {
  const p = plans.get(id);
  return p ? plans.planName(p, lang) : id;
};

// ---------------- Genel ----------------
function overviewPage(ctx, d) {
  const { t, lang } = ctx;
  const gb = (b) => (b / 1024 / 1024 / 1024).toFixed(1) + ' GB';
  const body = html`
    <div class="stats">
      <div class="stat"><span class="muted small">${t('adm.total_users')}</span><strong>${d.stats.users}</strong></div>
      <div class="stat"><span class="muted small">${t('adm.paid_users')}</span><strong>${d.stats.paid}</strong></div>
      <div class="stat"><span class="muted small">${t('adm.running')}</span><strong>${d.stats.running} / ${plans.maxBots()}</strong></div>
      <div class="stat"><span class="muted small">${t('adm.mem')}</span><strong>${gb(d.stats.freeMem)} / ${gb(d.stats.totalMem)}</strong></div>
      <div class="stat"><span class="muted small">${t('adm.load')}</span><strong>${d.stats.load.toFixed(2)} (${d.stats.cpus} CPU)</strong></div>
    </div>
    <div class="tiles">
      <div class="tile"><span class="tile-l">${t('adm.kpi_rev_try')}</span><strong class="tile-v">${money(d.charts.kpi.revenueTRY, 'TRY', lang)}</strong></div>
      <div class="tile"><span class="tile-l">${t('adm.kpi_rev_usd')}</span><strong class="tile-v">${money(d.charts.kpi.revenueUSD, 'USD', lang)}</strong></div>
      <div class="tile"><span class="tile-l">${t('adm.kpi_orders')}</span><strong class="tile-v">${d.charts.kpi.orders}</strong></div>
      <div class="tile"><span class="tile-l">${t('adm.kpi_signups')}</span><strong class="tile-v">${d.charts.kpi.signups}</strong></div>
    </div>
    <div class="grid-2 grid-top">
      <section class="panel"><div class="panel-h"><h3>${t('adm.ch_revenue_try')}</h3></div><div class="chart-host" id="ch-rev-try"></div></section>
      <section class="panel"><div class="panel-h"><h3>${t('adm.ch_revenue_usd')}</h3></div><div class="chart-host" id="ch-rev-usd"></div></section>
    </div>
    <div class="grid-2 grid-top">
      <section class="panel"><div class="panel-h"><h3>${t('adm.ch_signups')}</h3></div><div class="chart-host" id="ch-signups"></div></section>
      <section class="panel"><div class="panel-h"><h3>${t('adm.ch_bots')}</h3></div><div class="chart-host" id="ch-bots"></div></section>
    </div>
    <div class="grid-2 grid-top">
      <section class="panel">
        <h3>${t('adm.bots')}</h3>
        <div class="table-wrap"><table class="table"><tbody>
          ${d.running.length ? d.running.map((b) => html`<tr><td class="mono muted">${b.id}</td><td>${b.mc_name || b.username}</td><td class="small muted">${b.host}</td><td class="small"><a href="/admin/users/${b.user_id}">${b.email}</a></td><td><span class="tag">${b.status}</span></td>
            <td><form method="post" action="/admin/bots/${b.id}/stop"><input type="hidden" name="_csrf" value="${ctx.csrf}"><button class="btn btn-ghost btn-xs">${t('adm.stop')}</button></form></td></tr>`)
            : html`<tr><td class="muted small">—</td></tr>`}
        </tbody></table></div>
      </section>
      <section class="panel">
        <h3>${t('adm.orders')}</h3>
        <div class="table-wrap"><table class="table"><tbody>
          ${d.orders.length ? d.orders.map((o) => html`<tr><td class="small">${fmtDate(o.created, lang)}</td><td class="small"><a href="/admin/users/${o.user_id}">${o.email}</a></td><td>${planLabel(o.plan, lang)} · ${o.period === 'yearly' ? t('pricing.yearly') : t('pricing.monthly')}</td><td class="mono">${o.amount != null ? money(o.amount, o.currency || 'USD', lang) : ''}</td><td><span class="tag">${o.provider}</span></td><td><span class="tag ${o.status === 'paid' ? 'tag-accent' : ''}">${o.status}</span></td></tr>`)
            : html`<tr><td class="muted small">—</td></tr>`}
        </tbody></table></div>
      </section>
    </div>`;
  return page(ctx, 'overview', t('adm.title'), body, {
    scripts: ['js/charts.js', 'js/admin-stats.js'],
    data: { lang, charts: d.charts, i18n: clientDict(lang, ['adm.', 'chart.', 'sts.']) },
  });
}

// ---------------- Kullanıcılar ----------------
function usersPage(ctx, users) {
  const { t, lang } = ctx;
  const body = html`<section class="panel">
    <div class="panel-h"><h3>${t('adm.users')}</h3>
      <form method="get" action="/admin/users" class="inline-search"><input name="q" value="${ctx.query.q || ''}" placeholder="${t('adm.search')}"></form></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>#</th><th>${t('auth.email')}</th><th>${t('dash.plan')}</th><th>${t('adm.expires')}</th><th>${t('dash.usage_bots')}</th><th>${t('adm.role')}</th><th></th></tr></thead>
      <tbody>${users.map((u) => html`<tr class="${u.banned ? 'is-banned' : ''}">
        <td class="mono muted">${u.id}</td><td>${u.email}${u.banned ? html` <span class="tag tag-err">${t('adm.banned')}</span>` : ''}</td>
        <td>${planLabel(u.plan, lang)}</td><td class="small">${u.plan !== 'free' && u.plan_expires ? fmtDate(u.plan_expires, lang) : '—'}</td>
        <td class="mono">${u.running}/${u.bots}</td><td class="small">${u.role}</td>
        <td><a class="btn btn-ghost btn-xs" href="/admin/users/${u.id}">${t('dash.edit')}</a></td></tr>`)}</tbody>
    </table></div>
  </section>`;
  return page(ctx, 'users', t('adm.users'), body);
}

function userPage(ctx, u, bots, orders) {
  const { t, lang } = ctx;
  const exp = u.plan_expires ? new Date(u.plan_expires).toISOString().slice(0, 10) : '';
  const body = html`
    <div class="page-head sub-head"><div><a class="muted small back" href="/admin/users">${icon('back')} ${t('adm.users')}</a><h2>${u.email}</h2>
      <p class="muted small">#${u.id} · ${fmtDate(u.created, lang)} · IP ${u.reg_ip || '—'}</p></div></div>
    <div class="grid-2 grid-top">
      <section class="panel">
        <form method="post" action="/admin/users/${u.id}" class="stack">
          <input type="hidden" name="_csrf" value="${ctx.csrf}">
          <label class="field"><span>${t('dash.plan')}</span><select name="plan">${plans.all().map((p) => html`<option value="${p.id}" ${u.plan === p.id ? 'selected' : ''}>${plans.planName(p, lang)}${p.visible ? '' : ` (${t('adm.hidden')})`}</option>`)}</select></label>
          <div class="grid-2">
            <label class="field"><span>${t('adm.expires')}</span><input type="date" name="expires" value="${exp}"><small class="muted">${t('adm.expires_hint')}</small></label>
            <label class="field"><span>${t('adm.add_days')}</span><input type="number" name="add_days" min="0" max="3650" placeholder="30"><small class="muted">${t('adm.add_days_hint')}</small></label>
          </div>
          <div class="chips">${[7, 30, 90, 365].map((n) => html`<button type="button" class="btn btn-outline btn-xs" data-days="${n}">+${n}</button>`)}</div>
          <div class="grid-2">
            <label class="field"><span>${t('adm.role')}</span><select name="role"><option value="user" ${u.role === 'user' ? 'selected' : ''}>user</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option></select></label>
            <label class="switch"><input type="checkbox" name="banned" ${u.banned ? 'checked' : ''}><span>${t('adm.banned')}</span></label>
          </div>
          <label class="field"><span>${t('adm.set_pw')}</span><input type="text" name="password" minlength="8" autocomplete="off" placeholder="—"></label>
          <div><button class="btn btn-primary btn-sm" type="submit">${t('adm.save')}</button></div>
        </form>
      </section>
      <div>
        <section class="panel">
          <h3>${t('dash.title')}</h3>
          <table class="table"><tbody>${bots.length ? bots.map((b) => html`<tr><td class="mono muted">${b.id}</td><td>${b.mc_name || b.username}</td><td class="small">${b.auth}</td><td class="small muted">${b.host || '—'}</td><td><span class="tag">${b.status}</span></td></tr>`) : html`<tr><td class="muted small">—</td></tr>`}</tbody></table>
        </section>
        <section class="panel">
          <h3>${t('adm.all_orders')}</h3>
          <table class="table"><tbody>${orders.length ? orders.map((o) => html`<tr><td class="small">${fmtDate(o.created, lang)}</td><td>${planLabel(o.plan, lang)}</td><td class="mono">${o.amount != null ? money(o.amount, o.currency || 'USD', lang) : ''}</td><td><span class="tag">${o.provider}</span></td><td><span class="tag ${o.status === 'paid' ? 'tag-accent' : ''}">${o.status}</span></td></tr>`) : html`<tr><td class="muted small">—</td></tr>`}</tbody></table>
        </section>
      </div>
    </div>`;
  return page(ctx, 'users', u.email, body);
}

// ---------------- Planlar ----------------
function plansPage(ctx, counts) {
  const { t, lang } = ctx;
  const lim = (n) => (n >= 999 ? '∞' : n);
  const body = html`<section class="panel">
    <div class="table-wrap"><table class="table">
      <thead><tr><th>#</th><th>${t('dash.plan')}</th><th>${t('adm.price_col')}</th><th>${t('adm.limits')}</th><th>${t('adm.features')}</th><th>${t('adm.users')}</th><th></th></tr></thead>
      <tbody>${plans.all().map((p) => html`<tr>
        <td class="mono muted">${p.rank}</td>
        <td><strong>${plans.planName(p, lang)}</strong> <span class="mono muted small">${p.id}</span>
          ${p.visible ? '' : html` <span class="tag">${t('adm.hidden')}</span>`}${p.featured ? html` <span class="tag tag-accent">★</span>` : ''}</td>
        <td class="mono small">${p.free ? '—' : html`${money(p.priceTRY, 'TRY', lang)} · ${money(p.priceUSD, 'USD', lang)}`}
          ${!p.free && !p.paddle.monthly ? html` <span class="tag" title="${t('adm.paddle_hint')}">Paddle ✕</span>` : ''}</td>
        <td class="mono small">${p.bots} bot · ${lim(p.servers)} srv · ${lim(p.macros)} mak${p.sessionHours ? ` · ${p.sessionHours}s` : ''}</td>
        <td class="small">${[['viewer', 'lim.viewer'], ['scheduler', 'lim.scheduler'], ['movement', 'lim.movement'], ['inventory', 'lim.inventory'], ['hold', 'lim.hold'], ['webhook', 'lim.webhook'], ['proxy', 'lim.proxy']].filter(([k]) => p[k]).map(([, k]) => t(k)).join(', ') || '—'}</td>
        <td class="mono">${counts[p.id] || 0}</td>
        <td><a class="btn btn-ghost btn-xs" href="/admin/plans/${p.id}">${t('dash.edit')}</a></td></tr>`)}</tbody>
    </table></div>
  </section>`;
  return page(ctx, 'plans', t('adm.tab_plans'), body, {
    actions: html`<a class="btn btn-primary" href="/admin/plans/new">${icon('plus')} ${t('adm.new_plan')}</a>`,
  });
}

function planForm(ctx, p, { isNew, error, usersOnPlan = 0 } = {}) {
  const { t } = ctx;
  const v = p || { id: '', nameTr: '', nameEn: '', rank: plans.all().length, bots: 1, servers: 1, macros: 3, sessionHours: 0, minMacroInterval: 10, priceTRY: 0, priceUSD: 0, yearlyMonths: 10, paddle: { monthly: '', yearly: '' }, visible: true, featured: false };
  const isFree = v.id === 'free';
  const num = (name, label, val, attrs = {}) => html`<label class="field"><span>${label}</span><input type="number" name="${name}" value="${val}" min="${attrs.min ?? 0}" max="${attrs.max ?? 999999}" step="${attrs.step || 1}" ${attrs.disabled ? 'disabled' : ''} required></label>`;
  const feat = (k, key) => html`<label class="chk"><input type="checkbox" name="${k}" ${v[k] ? 'checked' : ''}> ${t(key)}</label>`;
  const body = html`
    <div class="page-head sub-head"><div><a class="muted small back" href="/admin/plans">${icon('back')} ${t('adm.tab_plans')}</a>
      <h2>${isNew ? t('adm.new_plan') : `${t('adm.edit_plan')}: ${v.nameTr}`}</h2></div></div>
    <form method="post" action="${isNew ? '/admin/plans' : `/admin/plans/${v.id}`}" class="plan-form">
      <input type="hidden" name="_csrf" value="${ctx.csrf}">
      <div class="grid-2 grid-top">
        <section class="panel stack">
          ${isNew
            ? html`<label class="field"><span>${t('adm.plan_id')}</span><input name="id" value="${v.id}" required pattern="[a-z0-9_-]{2,20}" maxlength="20" spellcheck="false" placeholder="vip"><small class="muted">${t('adm.plan_id_hint')}</small></label>`
            : html`<p class="muted small">${t('adm.plan_id')}: <code>${v.id}</code></p>`}
          <div class="grid-2">
            <label class="field"><span>${t('adm.name_tr')}</span><input name="name_tr" value="${v.nameTr}" required maxlength="30"></label>
            <label class="field"><span>${t('adm.name_en')}</span><input name="name_en" value="${v.nameEn}" maxlength="30"></label>
          </div>
          ${num('rank', t('adm.rank'), v.rank, { max: 999 })}
          <h3>${t('adm.limits')}</h3>
          <div class="grid-3">
            ${num('bots', t('adm.lim_bots'), v.bots, { min: 1, max: 999 })}
            ${num('servers', t('adm.lim_servers'), v.servers, { min: 1, max: 999 })}
            ${num('macros', t('adm.lim_macros'), v.macros, { min: 0, max: 999 })}
          </div>
          <div class="grid-2">
            ${num('session_hours', t('adm.session_hours'), v.sessionHours, { max: 720 })}
            ${num('min_macro_interval', t('adm.min_interval'), v.minMacroInterval, { min: 1, max: 3600 })}
          </div>
          <h3>${t('adm.features')}</h3>
          <div class="chips">
            ${feat('viewer', 'lim.viewer')}${feat('scheduler', 'lim.scheduler')}${feat('webhook', 'lim.webhook')}${feat('inventory', 'lim.inventory')}${feat('movement', 'lim.movement')}${feat('proxy', 'lim.proxy')}${feat('hold', 'lim.hold')}
          </div>
        </section>
        <section class="panel stack">
          <h3>${t('adm.pricing')}</h3>
          ${isFree ? html`<p class="muted small">${t('adm.free_locked')}</p>` : html`
            <div class="grid-2">
              ${num('price_try', t('adm.price_try'), v.priceTRY, { step: '0.01' })}
              ${num('price_usd', t('adm.price_usd'), v.priceUSD, { step: '0.01' })}
            </div>
            ${num('yearly_months', t('adm.yearly_months'), v.yearlyMonths, { min: 1, max: 12, step: '0.5' })}
            <div class="grid-2">
              <label class="field"><span>${t('adm.paddle_monthly')}</span><input name="paddle_monthly" value="${v.paddle.monthly}" placeholder="pri_..." spellcheck="false" maxlength="80"></label>
              <label class="field"><span>${t('adm.paddle_yearly')}</span><input name="paddle_yearly" value="${v.paddle.yearly}" placeholder="pri_..." spellcheck="false" maxlength="80"></label>
            </div>
            <p class="muted small">${t('adm.paddle_hint')}</p>
            <label class="switch"><input type="checkbox" name="visible" ${v.visible ? 'checked' : ''}><span>${t('adm.visible')}</span></label>
            <p class="muted small">${t('adm.visible_hint')}</p>
            <label class="switch"><input type="checkbox" name="featured" ${v.featured ? 'checked' : ''}><span>${t('adm.featured')}</span></label>`}
          <div class="form-actions"><button class="btn btn-primary" type="submit">${t('adm.save')}</button></div>
        </section>
      </div>
    </form>
    ${!isNew && !isFree ? html`<section class="panel danger">
      <h3>${t('set.danger')}</h3>
      ${usersOnPlan ? html`<p class="muted small">${t('adm.plan_in_use', { n: usersOnPlan })}</p>` : ''}
      <form method="post" action="/admin/plans/${v.id}/delete" data-confirm="${t('adm.confirm')}">
        <input type="hidden" name="_csrf" value="${ctx.csrf}">
        <button class="btn btn-danger btn-sm" type="submit" ${usersOnPlan ? 'disabled' : ''}>${icon('trash')} ${t('adm.delete_plan')}</button>
      </form>
    </section>` : ''}`;
  return page(ctx, 'plans', isNew ? t('adm.new_plan') : v.nameTr, body, { error });
}

// ---------------- Ayarlar ----------------
function settingsPage(ctx) {
  const { t } = ctx;
  const body = html`<form method="post" action="/admin/settings" class="panel stack narrow-form">
    <input type="hidden" name="_csrf" value="${ctx.csrf}">
    <label class="switch"><input type="checkbox" name="register_open" ${plans.registerOpen() ? 'checked' : ''}><span>${t('adm.register_open')}</span></label>
    <label class="field field-sm"><span>${t('adm.max_bots')}</span><input type="number" name="max_bots_global" min="1" max="5000" value="${plans.maxBots()}" required></label>
    <label class="field"><span>${t('adm.announce_tr')}</span><textarea name="announce_tr" rows="2" maxlength="300">${plans.setting('announce_tr', '')}</textarea></label>
    <label class="field"><span>${t('adm.announce_en')}</span><textarea name="announce_en" rows="2" maxlength="300">${plans.setting('announce_en', '')}</textarea></label>
    <p class="muted small">${t('adm.announce_hint')}</p>
    <div><button class="btn btn-primary btn-sm" type="submit">${t('adm.save')}</button></div>
  </form>
  <section class="panel narrow-form">
    <h3>${t('adm.payments')}</h3>
    <ul class="pfeat">
      <li class="${config.paddle.enabled ? '' : 'off'}">${config.paddle.enabled ? icon('check') : icon('x')}<span>${config.paddle.enabled ? t('adm.paddle_on', { env: config.paddle.env }) : t('adm.paddle_off')}</span></li>
      <li class="${shopier.status() === 'ready' || shopier.status() === 'legacy' ? '' : 'off'}">${shopier.status() === 'ready' || shopier.status() === 'legacy' ? icon('check') : icon('x')}<span>${t({ ready: 'adm.shopier_ready', no_webhook: 'adm.shopier_no_webhook', legacy: 'adm.shopier_legacy', off: 'adm.shopier_off' }[shopier.status()])}</span></li>
    </ul>
    ${config.shopier.mode === 'pat' && !config.shopier.webhookToken ? html`<form method="post" action="/admin/shopier/webhook" style="margin-top:12px"><input type="hidden" name="_csrf" value="${ctx.csrf}"><button class="btn btn-outline btn-sm">${t('adm.rewebhook')}</button></form>` : ''}
  </section>`;
  return page(ctx, 'settings', t('adm.tab_settings'), body, { error: ctx.query.err || null });
}

module.exports = { overviewPage, usersPage, userPage, plansPage, planForm, settingsPage };
