'use strict';
const { html } = require('../lib/html');
const { layout, icon, logo, fmtDate } = require('./layout');
const { pricingCards, money } = require('./marketing');
const { clientDict } = require('../i18n');
const config = require('../config');
const plans = require('../plans');
const { TZ } = require('../lib/stats');

// ---------------- Auth ----------------
function authPage(ctx, mode, { error, email } = {}) {
  const { t } = ctx;
  const isLogin = mode === 'login';
  const body = html`<div class="auth">
    <a class="brand auth-brand" href="/">${logo()}<span>${config.BRAND}</span></a>
    <form class="auth-card" method="post" action="/${mode}">
      <h1>${isLogin ? t('auth.login_title') : t('auth.register_title')}</h1>
      ${error ? html`<div class="alert alert-err">${error}</div>` : ''}
      <input type="hidden" name="_csrf" value="${ctx.csrf}">
      <label class="field"><span>${t('auth.email')}</span><input type="email" name="email" value="${email || ''}" required autocomplete="email" maxlength="120"></label>
      <label class="field"><span>${t('auth.password')}</span><input type="password" name="password" required minlength="${isLogin ? 1 : 8}" autocomplete="${isLogin ? 'current-password' : 'new-password'}"></label>
      ${isLogin ? '' : html`<label class="field"><span>${t('auth.password2')}</span><input type="password" name="password2" required minlength="8" autocomplete="new-password"></label>`}
      ${!isLogin && config.TURNSTILE_SITE_KEY ? html`<div class="cf-turnstile" data-sitekey="${config.TURNSTILE_SITE_KEY}" data-theme="dark"></div>` : ''}
      <button class="btn btn-primary btn-block" type="submit">${isLogin ? t('auth.login_btn') : t('auth.register_btn')}</button>
      ${isLogin ? '' : html`<p class="muted small">${t('auth.accept')}</p>`}
      <p class="muted small center">${isLogin ? t('auth.no_account') : t('auth.have_account')}
        <a href="${isLogin ? '/register' : '/login'}">${isLogin ? t('auth.register_btn') : t('auth.login_btn')}</a></p>
      ${isLogin && config.SUPPORT_EMAIL ? html`<p class="muted small center">${t('auth.forgot', { email: config.SUPPORT_EMAIL })}</p>` : ''}
    </form>
    <p class="auth-foot small"><a href="?lang=${ctx.lang === 'tr' ? 'en' : 'tr'}">${ctx.lang === 'tr' ? 'English' : 'Türkçe'}</a> · <a href="/terms">${t('footer.terms')}</a> · <a href="/privacy">${t('footer.privacy')}</a></p>
  </div>`;
  const scripts = !isLogin && config.TURNSTILE_SITE_KEY ? ['https://challenges.cloudflare.com/turnstile/v0/api.js'] : [];
  return layout(ctx, { title: isLogin ? t('auth.login_btn') : t('auth.register_btn'), body, kind: 'auth', scripts });
}

// ---------------- Dashboard ----------------
function dashboardPage(ctx, data) {
  const { t, lang, plan, user } = ctx;
  const body = html`<div class="wrap">
    ${ctx.query.paid ? html`<div class="alert alert-ok">${t('bill.success')}</div>` : ''}
    <div class="page-head">
      <div>
        <h1>${t('dash.title')}</h1>
        <p class="muted small" id="usage"></p>
      </div>
      <div class="page-actions">
        <button class="btn btn-outline" data-open="dlg-server">${icon('server')} ${t('dash.add_server')}</button>
        <button class="btn btn-primary" data-open="dlg-bot">${icon('plus')} ${t('dash.add_bot')}</button>
      </div>
    </div>

    <div class="planbar">
      <div><span class="muted small">${t('dash.plan')}</span> <strong>${plans.planName(plan, lang)}</strong>
        ${plan.id !== 'free' && user.plan_expires ? html`<span class="muted small"> · ${t('dash.expires', { d: fmtDate(user.plan_expires, lang) })}</span>` : ''}
        ${plan.sessionHours > 0 ? html`<span class="muted small"> · ${t('dash.free_note', { n: plan.sessionHours })}</span>` : ''}
      </div>
      ${plans.paid().some((p) => p.rank > plan.rank) ? html`<a class="btn btn-sm btn-outline" href="/billing">${t('dash.upgrade')}</a>` : ''}
    </div>

    <div class="tiles tiles-dash">
      <div class="tile"><span class="tile-l">${t('st.online')}</span><strong class="tile-v" id="k-online">0</strong></div>
      <div class="tile"><span class="tile-l">${t('dash.k_busy')}</span><strong class="tile-v" id="k-busy">0</strong></div>
      <div class="tile"><span class="tile-l">${t('st.stopped')}</span><strong class="tile-v" id="k-stopped">0</strong></div>
      <div class="tile"><span class="tile-l">${t('dash.servers')}</span><strong class="tile-v" id="k-servers">0</strong></div>
    </div>

    <div class="bulkbar" id="bulkbar" hidden>
      <label class="chk"><input type="checkbox" id="sel-all"> <span>${t('dash.select_all')}</span></label>
      <span class="muted small" id="sel-count"></span>
      <div class="bulk-actions">
        <button class="btn btn-sm btn-outline" data-bulk="start" type="button">${icon('play')} <span data-all="${t('dash.bulk_start')}" data-sel="${t('dash.bulk_sel_start')}">${t('dash.bulk_start')}</span></button>
        <button class="btn btn-sm btn-outline" data-bulk="restart" type="button">${icon('refresh')} <span data-all="${t('dash.bulk_restart')}" data-sel="${t('dash.bulk_sel_restart')}">${t('dash.bulk_restart')}</span></button>
        <button class="btn btn-sm btn-outline" data-bulk="stop" type="button">${icon('stop')} <span data-all="${t('dash.bulk_stop')}" data-sel="${t('dash.bulk_sel_stop')}">${t('dash.bulk_stop')}</span></button>
      </div>
    </div>
    <section class="panel">
      <div id="bots" class="rows"></div>
    </section>

    <h2 class="sub-h">${t('dash.servers')}</h2>
    <section class="panel">
      <div id="servers" class="rows"></div>
    </section>
  </div>

  <dialog id="dlg-server" class="dlg">
    <form method="dialog" class="dlg-form" data-form="server">
      <h2 data-title-new="${t('dash.add_server')}" data-title-edit="${t('dash.edit')}">${t('dash.add_server')}</h2>
      <input type="hidden" name="id">
      <label class="field"><span>${t('f.server_name')}</span><input name="name" required maxlength="40" placeholder="Survival"></label>
      <div class="grid-2">
        <label class="field"><span>${t('f.host')}</span><input name="host" required maxlength="253" placeholder="play.ornek.net" autocomplete="off" spellcheck="false"></label>
        <label class="field field-sm"><span>${t('f.port')}</span><input name="port" type="number" min="1" max="65535" value="25565" required></label>
      </div>
      <label class="field"><span>${t('f.version')}</span>
        <input name="version" list="mc-versions" value="auto" maxlength="20" spellcheck="false">
        <datalist id="mc-versions">${['auto', '1.21.8', '1.21.5', '1.21.4', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.17.1', '1.16.5', '1.12.2', '1.8.9'].map((v) => html`<option value="${v}">`)}</datalist>
        <small class="muted">${t('f.version_auto')}: auto</small>
      </label>
      <p class="form-err" hidden></p>
      <div class="dlg-actions"><button type="button" class="btn btn-ghost" data-close>${t('f.cancel')}</button><button class="btn btn-primary" type="submit">${t('f.save')}</button></div>
    </form>
  </dialog>

  <dialog id="dlg-bot" class="dlg">
    <form method="dialog" class="dlg-form" data-form="bot">
      <h2>${t('dash.add_bot')}</h2>
      <div class="seg" role="radiogroup">
        <label><input type="radio" name="auth" value="offline" checked><span>${t('f.offline')}</span></label>
        <label><input type="radio" name="auth" value="microsoft"><span>${t('f.microsoft')}</span></label>
      </div>
      <label class="field"><span data-offline="${t('f.username')}" data-microsoft="${t('f.ms_username')}">${t('f.username')}</span><input name="username" required maxlength="16" pattern="[A-Za-z0-9_]{3,16}" placeholder="Steve_AFK" autocomplete="off" spellcheck="false"></label>
      <p class="muted small ms-hint" hidden>${t('f.ms_hint')}</p>
      <label class="field"><span>${t('f.server')}</span><select name="server_id"></select></label>
      <p class="form-err" hidden></p>
      <div class="dlg-actions"><button type="button" class="btn btn-ghost" data-close>${t('f.cancel')}</button><button class="btn btn-primary" type="submit">${t('f.create')}</button></div>
    </form>
  </dialog>`;

  return layout(ctx, {
    title: t('dash.title'), kind: 'app', body, scripts: ['js/dashboard.js'],
    data: { ...data, i18n: clientDict(lang, ['dash.', 'st.', 'err.', 'f.', 'common.']), lang },
  });
}

// ---------------- Bot sayfası ----------------
function botPage(ctx, data) {
  const { t, lang } = ctx;
  const b = data.bot;
  const pl = data.plan;
  const lock = (ok) => (ok ? '' : html`<span class="lock" title="${t('bot.locked')}">${t('bot.locked')}</span>`);
  const body = html`<div class="wrap wrap-wide">
    <div class="page-head">
      <div class="bot-title">
        <a class="muted small back" href="/dashboard">${icon('back')} ${t('bot.back')}</a>
        <h1><span class="dot" id="st-dot"></span><span id="bot-name">${b.mc_name || b.username}</span></h1>
        <p class="muted small"><span id="st-text"></span> · <span id="bot-server">${data.server ? `${data.server.host}${data.server.port !== 25565 ? ':' + data.server.port : ''}` : t('dash.no_server')}</span> <span id="st-extra" class="mono"></span></p>
      </div>
      <div class="page-actions">
        <button class="btn btn-primary" id="btn-start">${icon('play')} ${t('dash.start')}</button>
        <button class="btn btn-outline" id="btn-stop" hidden>${icon('stop')} ${t('dash.stop')}</button>
      </div>
    </div>

    <div id="msa" class="msa" hidden>
      <div>
        <h3>${t('bot.msa_title')}</h3>
        <p class="muted small">${t('bot.msa_text')}</p>
      </div>
      <div class="msa-code">
        <a id="msa-uri" href="https://www.microsoft.com/link" target="_blank" rel="noopener">microsoft.com/link</a>
        <code id="msa-code">--------</code>
        <button class="btn btn-sm btn-outline" id="msa-copy">${icon('copy')} ${t('bot.copy')}</button>
      </div>
    </div>

    <div id="err-box" class="alert alert-err" hidden></div>

    <div class="tabs" role="tablist">
      <button class="on" data-tab="console">${t('bot.console')}</button>
      <button data-tab="view">${t('bot.view')}${pl.viewer ? '' : html` <span class="lock">★</span>`}</button>
      <button data-tab="stats">${t('bot.stats')}</button>
      <button data-tab="macros">${t('bot.macros')} <span class="count" id="mac-count"></span></button>
      <button data-tab="settings">${t('bot.settings')}</button>
    </div>

    <div class="bot-grid" data-pane="console">
      <section class="panel console-panel">
        <div class="console-tools">
          <label class="small muted chk"><input type="checkbox" id="autoscroll" checked> ${t('bot.autoscroll')}</label>
          <button class="btn btn-ghost btn-xs" id="clear-console">${t('bot.clear')}</button>
        </div>
        <div id="console" class="console mono" aria-live="polite"></div>
        <form id="chat-form" class="chat-form">
          <input id="chat-input" autocomplete="off" maxlength="256" placeholder="${t('bot.chat_ph')}" spellcheck="false">
          <button class="btn btn-primary" type="submit">${t('bot.send')}</button>
        </form>
      </section>

      <aside class="side">
        <section class="panel">
          <div class="vitals">
            <div><span class="muted small">${t('bot.health')}</span><span class="mono small" id="v-health">—</span><div class="bar"><i id="b-health"></i></div></div>
            <div><span class="muted small">${t('bot.food')}</span><span class="mono small" id="v-food">—</span><div class="bar bar-food"><i id="b-food"></i></div></div>
            <div><span class="muted small">${t('bot.level')}</span><span class="mono small" id="v-level">—</span><div class="bar bar-xp"><i id="b-xp"></i></div></div>
          </div>
          <dl class="kv">
            <div><dt>${t('bot.pos')}</dt><dd class="mono" id="v-pos">—</dd></div>
            <div><dt>${t('bot.dim')}</dt><dd class="mono" id="v-dim">—</dd></div>
            <div><dt>${t('bot.ping')}</dt><dd class="mono" id="v-ping">—</dd></div>
            <div><dt>${t('bot.uptime')}</dt><dd class="mono" id="v-uptime">—</dd></div>
          </dl>
        </section>

        <section class="panel" id="window-panel" hidden>
          <div class="panel-h"><h3 id="win-title">${t('bot.window')}</h3><button class="btn btn-ghost btn-xs" id="win-close">${t('bot.close_window')}</button></div>
          <div id="win-grid" class="wingrid"></div>
          <div class="cursor-row" id="win-cursor" hidden><span class="muted xsmall">${t('bot.cursor')}</span><span id="win-cursor-item"></span><button class="btn btn-ghost btn-xs" data-drop-cursor type="button">${t('bot.drop_cursor')}</button></div>
          <p class="muted xsmall">${t('bot.win_hint')}</p>
        </section>

        <section class="panel">
          <div class="panel-h"><h3>${t('bot.controls')}</h3>${lock(pl.movement)}</div>
          <div class="controls ${pl.movement ? '' : 'is-locked'}">
            <div class="dpad">
              <span></span><button data-ctl="forward" title="W">W</button><span></span>
              <button data-ctl="left" title="A">A</button><button data-ctl="back" title="S">S</button><button data-ctl="right" title="D">D</button>
            </div>
            <div class="ctl-col">
              <button data-ctl="jump">${t('bot.jump')}</button>
              <button data-toggle="sneak">${t('bot.sneak')}</button>
              <button data-toggle="sprint">${t('bot.sprint')}</button>
            </div>
            <div class="look">
              <span class="muted xsmall">${t('bot.look')}</span>
              <div class="look-grid">
                <span></span><button data-look="0,-30">↑</button><span></span>
                <button data-look="-45,0">←</button><span class="mono xsmall" id="v-look">0°</span><button data-look="45,0">→</button>
                <span></span><button data-look="0,30">↓</button><span></span>
              </div>
            </div>
          </div>
          <div class="clicks">
            <button class="btn btn-sm btn-outline" data-act="swing">${t('bot.left')}</button>
            <button class="btn btn-sm btn-outline" data-act="use">${t('bot.right')}</button>
            <button class="btn btn-sm btn-outline ${pl.hold ? '' : 'is-locked'}" data-hold="left">${t('bot.hold_left')}</button>
            <button class="btn btn-sm btn-outline ${pl.hold ? '' : 'is-locked'}" data-hold="right">${t('bot.hold_right')}</button>
            <button class="btn btn-sm btn-outline ${pl.inventory ? '' : 'is-locked'}" data-act="eat">${t('bot.eat')}</button>
            <button class="btn btn-sm btn-outline ${pl.inventory ? '' : 'is-locked'}" data-act="swapHands">${t('bot.swap_hands')}</button>
            <button class="btn btn-sm btn-outline ${pl.hold ? '' : 'is-locked'}" data-auto="attack">${t('bot.auto_attack')}</button>
            <button class="btn btn-sm btn-outline ${pl.inventory ? '' : 'is-locked'}" data-auto="eat">${t('bot.auto_eat')}</button>
            <button class="btn btn-sm btn-outline ${pl.hold ? '' : 'is-locked'}" data-auto="fish">${t('bot.auto_fish')}</button>
            <button class="btn btn-sm btn-outline" data-act="sleep">${t('bot.sleep')}</button>
            <button class="btn btn-sm btn-outline" data-act="wake">${t('bot.wake')}</button>
            <button class="btn btn-sm btn-outline" data-act="dismount">${t('bot.dismount')}</button>
          </div>
        </section>

        <section class="panel nav-panel ${pl.movement ? '' : 'is-locked'}">
          <div class="panel-h"><h3>${t('pf.title')}</h3>${lock(pl.movement)}</div>
          <div class="nav-status" id="nav-status"><span class="nav-dot"></span><span id="nav-text">${t('pf.idle')}</span></div>
          <form id="goto-form" class="goto-row">
            <input name="x" type="number" inputmode="numeric" placeholder="X" aria-label="X" required ${pl.movement ? '' : 'disabled'}>
            <input name="y" type="number" inputmode="numeric" placeholder="Y" aria-label="Y" required ${pl.movement ? '' : 'disabled'}>
            <input name="z" type="number" inputmode="numeric" placeholder="Z" aria-label="Z" required ${pl.movement ? '' : 'disabled'}>
            <button class="btn btn-sm btn-primary" type="submit" ${pl.movement ? '' : 'disabled'}>${t('pf.go')}</button>
          </form>
          <div class="goto-row goto-follow">
            <select id="follow-name" aria-label="${t('pf.follow')}" ${pl.movement ? '' : 'disabled'}><option value="">${t('pf.pick_player')}</option></select>
            <button class="btn btn-sm btn-outline" id="follow-btn" type="button" ${pl.movement ? '' : 'disabled'}>${t('pf.follow')}</button>
          </div>
          <div class="clicks">
            <button class="btn btn-sm btn-outline" id="nav-stop" type="button">${t('pf.stop')}</button>
            <button class="btn btn-sm btn-outline" id="home-go" type="button" ${pl.movement ? '' : 'disabled'}>${t('pf.home_go')}</button>
            <button class="btn btn-sm btn-outline" id="home-set" type="button" ${pl.movement ? '' : 'disabled'}>${t('pf.home_set')}</button>
            <button class="btn btn-sm btn-ghost" id="home-clear" type="button" ${pl.movement ? '' : 'disabled'}>${t('pf.home_clear')}</button>
          </div>
          <p class="muted xsmall" id="home-info"></p>
          <label class="switch small"><input type="checkbox" id="return-home" ${pl.movement ? '' : 'disabled'}><span>${t('pf.return_home')}</span></label>
          <p class="muted xsmall">${t('pf.note')}</p>
        </section>

        <section class="panel">
          <div class="panel-h"><h3>${t('bot.inventory')}</h3>${lock(pl.inventory)}</div>
          <div id="inv" class="inv ${pl.inventory ? '' : 'is-locked'}"></div>
          <p class="muted xsmall">${t('bot.inv_hint')}</p>
        </section>

        <section class="panel ${pl.inventory ? '' : 'is-locked'}">
          <details id="craft-box"><summary><h3>${t('bot.craft')}</h3></summary>
            <div class="craft-ui" data-craft-ui>
              <div class="craft-tools"><input data-craft-q placeholder="${t('bot.craft_search')}" spellcheck="false"><button class="btn btn-xs btn-outline" data-craft-refresh type="button">${t('bot.reload_view')}</button></div>
              <div class="craft-list" data-craft-list></div>
              <p class="muted xsmall" data-craft-hint>${t('bot.craft_hint')}</p>
            </div>
          </details>
        </section>

        <section class="panel">
          <details id="players-box"><summary><h3>${t('bot.players')} <span class="count" id="pl-count">0</span></h3></summary><div id="players" class="players small"></div></details>
        </section>
      </aside>
    </div>

    <div class="pane" data-pane="view" hidden>
      ${pl.viewer ? html`
      <div class="stage" id="stage">
        <iframe id="stage-frame" class="stage-frame" title="${t('bot.view')}" tabindex="-1"></iframe>
        <div class="stage-hud" id="stage-hud">
          <div class="hud-boss" id="hud-boss"></div>
          <div class="hud-debug" id="hud-debug" hidden></div>
          <div class="hud-score" id="hud-score" hidden></div>
          <div class="hud-tab" id="hud-tab" hidden></div>
          <div class="hud-title" id="hud-title" hidden><div class="t" id="hud-title-t"></div><div class="s" id="hud-title-s"></div></div>
          <div class="hud-dead" id="hud-dead" hidden>${t('bot.dead')}</div>
          <div class="hud-chat" id="hud-chat"></div>
          <div class="hud-cross" aria-hidden="true"></div>
          <div class="hud-bottom">
            <div class="hud-itemname" id="hud-itemname"></div>
            <div class="hud-actionbar" id="hud-actionbar"></div>
            <div class="hud-bars"><div class="hud-armor" id="hud-armor"></div><div class="hud-air" id="hud-air"></div></div>
            <div class="hud-bars"><div class="hud-hearts" id="hud-hearts"></div><div class="hud-food" id="hud-food"></div></div>
            <div class="hud-xp"><i id="hud-xp"></i><span id="hud-level"></span></div>
            <div class="hud-hotbar" id="hud-hotbar"></div>
          </div>
          <div class="stage-msg" id="stage-msg">${t('bot.view_click')}</div>
          <form class="hud-input" id="hud-chatform" hidden><input id="hud-chatinput" maxlength="256" autocomplete="off" spellcheck="false" placeholder="${t('bot.chat_ph')}"></form>
        </div>
        <div class="inv-overlay" id="inv-overlay" hidden>
          <span class="slot has-item mini ov-float" id="ov-float" hidden></span>
          <div class="inv-panel">
            <div class="panel-h">
              <div class="ov-tabs"><button type="button" class="on" data-ov="inv" id="ov-title">${t('bot.inventory')}</button><button type="button" data-ov="craft">${t('bot.craft')}</button></div>
              <button class="btn btn-xs btn-ghost" id="ov-close" type="button">${t('bot.close')} (E)</button>
            </div>
            <div data-ovpane="inv">
              <div id="ov-grid" class="inv"></div>
              <div class="cursor-row" id="ov-cursor" hidden><span class="muted xsmall">${t('bot.cursor')}</span><span id="ov-cursor-item"></span><button class="btn btn-ghost btn-xs" data-drop-cursor type="button">${t('bot.drop_cursor')}</button></div>
              <p class="muted xsmall" id="ov-hint">${t('bot.inv_ov_hint')}</p>
            </div>
            <div data-ovpane="craft" hidden>
              <div class="craft-ui" data-craft-ui>
                <div class="craft-tools"><input data-craft-q placeholder="${t('bot.craft_search')}" spellcheck="false"><button class="btn btn-xs btn-outline" data-craft-refresh type="button">${t('bot.reload_view')}</button></div>
                <div class="craft-list" data-craft-list></div>
                <p class="muted xsmall" data-craft-hint>${t('bot.craft_hint')}</p>
              </div>
            </div>
          </div>
        </div>
        <div class="stage-tools">
          ${pl.hold ? html`<button class="btn btn-xs btn-ghost" data-auto="attack" type="button">${t('bot.auto_attack')}</button>` : ''}
          ${pl.inventory ? html`<button class="btn btn-xs btn-ghost" data-auto="eat" type="button">${t('bot.auto_eat')}</button>` : ''}
          ${pl.hold ? html`<button class="btn btn-xs btn-ghost" data-auto="fish" type="button">${t('bot.auto_fish')}</button>` : ''}
          ${pl.inventory ? html`<button class="btn btn-xs btn-ghost" id="stage-inv" type="button">${t('bot.inventory')} (E)</button>` : ''}
          <button class="btn btn-xs btn-ghost" id="stage-tab" type="button">${t('bot.tab_btn')}</button>
          <button class="btn btn-xs btn-ghost" id="stage-reload" type="button">${t('bot.reload_view')}</button>
          <button class="btn btn-xs btn-ghost" id="stage-fs" type="button">${t('bot.fullscreen')}</button>
        </div>
      </div>
      <p class="muted xsmall stage-hint">${t('bot.view_hint')}</p>
      <p class="alert alert-warn small" id="view-version" hidden></p>
      ${pl.movement ? '' : html`<p class="muted xsmall">${t('bot.view_nomove')}</p>`}`
      : html`<section class="panel empty">${t('bot.view_locked')} <a href="/billing">${t('dash.upgrade')}</a></section>`}
    </div>

    <div class="pane" data-pane="stats" hidden>
      <div class="tiles" id="st-kpis">
        <div class="tile"><span class="tile-l">${t('sts.uptime7')}</span><strong class="tile-v" data-kpi="uptime7">—</strong></div>
        <div class="tile"><span class="tile-l">${t('sts.online7')}</span><strong class="tile-v" data-kpi="online7">—</strong></div>
        <div class="tile"><span class="tile-l">${t('sts.disconnects7')}</span><strong class="tile-v" data-kpi="disconnects7">—</strong></div>
        <div class="tile"><span class="tile-l">${t('sts.deaths7')}</span><strong class="tile-v" data-kpi="deaths7">—</strong></div>
        <div class="tile"><span class="tile-l">${t('sts.avg_ping')}</span><strong class="tile-v" data-kpi="avgPing">—</strong></div>
      </div>
      <div class="grid-2 grid-top">
        <section class="panel"><div class="panel-h"><h3>${t('sts.daily_online')}</h3></div><div class="chart-host" id="ch-online"></div></section>
        <section class="panel"><div class="panel-h"><h3>${t('sts.ping24')}</h3></div><div class="chart-host" id="ch-ping"></div></section>
      </div>
      <div class="grid-2 grid-top">
        <section class="panel"><div class="panel-h"><h3>${t('sts.vitals24')}</h3></div><div class="chart-host" id="ch-vitals"></div></section>
        <section class="panel"><div class="panel-h"><h3>${t('sts.events')}</h3><button class="btn btn-ghost btn-xs" id="st-refresh" type="button">${icon('refresh')} ${t('sts.refresh')}</button></div><div id="ev-list" class="events"></div></section>
      </div>
      <p class="muted xsmall" id="st-note"></p>
    </div>

    <div class="pane" data-pane="macros" hidden>
      <div class="pane-head">
        <p class="muted small" id="mac-limit"></p>
        <button class="btn btn-primary btn-sm" id="mac-new">${icon('plus')} ${t('mac.new')}</button>
      </div>
      <section class="panel"><div id="macros" class="rows"></div></section>
    </div>

    <div class="pane" data-pane="settings" hidden>
      <form id="settings" class="panel settings">
        <div class="grid-2">
          <label class="field"><span>${t('f.server')}</span><select name="server_id"></select></label>
          <label class="field"><span>${t('f.label')}</span><input name="label" maxlength="40"></label>
        </div>
        <div class="grid-2">
          <label class="switch"><input type="checkbox" name="auto_reconnect"><span>${t('set.auto_reconnect')}</span></label>
          <label class="field field-sm"><span>${t('set.delay')}</span><input name="reconnect_delay" type="number" min="5" max="600"></label>
        </div>
        <label class="switch"><input type="checkbox" name="anti_afk"><span>${t('set.anti_afk')}</span></label>
        <fieldset>
          <legend>${t('set.survival')}</legend>
          <div class="grid-2 ${pl.inventory ? '' : 'is-locked'}">
            <label class="switch"><input type="checkbox" name="auto_eat" ${pl.inventory ? '' : 'disabled'}><span>${t('set.auto_eat')}</span></label>
            <label class="field field-sm"><span>${t('set.eat_threshold')}</span><input name="eat_threshold" type="number" min="1" max="19" ${pl.inventory ? '' : 'disabled'}></label>
          </div>
          ${pl.inventory ? '' : html`<p class="lock">${t('bot.locked')}</p>`}
          <div class="grid-3 ${pl.hold ? '' : 'is-locked'}" style="margin-top:10px">
            <label class="switch"><input type="checkbox" name="auto_attack" ${pl.hold ? '' : 'disabled'}><span>${t('set.auto_attack')}</span></label>
            <label class="field"><span>${t('set.attack_mode')}</span><select name="attack_mode" ${pl.hold ? '' : 'disabled'}><option value="hostile">${t('set.mode_hostile')}</option><option value="mobs">${t('set.mode_mobs')}</option></select></label>
            <label class="field"><span>${t('set.attack_interval')}</span><input name="attack_interval" type="number" min="250" max="5000" step="50" ${pl.hold ? '' : 'disabled'}></label>
          </div>
          <p class="muted xsmall">${t('set.attack_note')}</p>
          <label class="switch ${pl.hold ? '' : 'is-locked'}"><input type="checkbox" name="auto_fish" ${pl.hold ? '' : 'disabled'}><span>${t('set.auto_fish')}</span></label>
          <p class="muted xsmall">${t('set.fish_note')}</p>
          ${pl.hold ? '' : html`<p class="lock">${t('bot.locked')}</p>`}
        </fieldset>
        <fieldset class="${pl.scheduler ? '' : 'is-locked'}" id="sched-box">
          <legend>${t('sch.title')} ${lock(pl.scheduler)}</legend>
          <p class="muted xsmall" id="sch-note">${t('sch.note', { tz: TZ })}</p>
          <div id="sch-list" class="sch-list"></div>
          <div class="sch-add" id="sch-add">
            <div class="day-chips" id="sch-days">${['1', '2', '3', '4', '5', '6', '7'].map((d, i) => html`<label class="day"><input type="checkbox" value="${i}" checked ${pl.scheduler ? '' : 'disabled'}><span>${t('sch.d' + d)}</span></label>`)}</div>
            <label class="field field-sm"><span>${t('sch.start')}</span><input type="time" id="sch-start" ${pl.scheduler ? '' : 'disabled'}></label>
            <label class="field field-sm"><span>${t('sch.stop')}</span><input type="time" id="sch-stop" ${pl.scheduler ? '' : 'disabled'}></label>
            <button class="btn btn-outline btn-sm" type="button" id="sch-add-btn" ${pl.scheduler ? '' : 'disabled'}>${icon('plus')} ${t('sch.add')}</button>
          </div>
        </fieldset>
        <fieldset class="${pl.webhook ? '' : 'is-locked'}">
          <legend>${t('set.webhook')} ${lock(pl.webhook)}</legend>
          <input name="webhook" placeholder="https://discord.com/api/webhooks/…" spellcheck="false" ${pl.webhook ? '' : 'disabled'}>
          <div class="chips">
            <label class="chk"><input type="checkbox" name="ev_connect"> ${t('set.ev_connect')}</label>
            <label class="chk"><input type="checkbox" name="ev_disconnect"> ${t('set.ev_disconnect')}</label>
            <label class="chk"><input type="checkbox" name="ev_death"> ${t('set.ev_death')}</label>
          </div>
        </fieldset>
        <fieldset class="${pl.proxy ? '' : 'is-locked'}">
          <legend>${t('set.proxy')} ${lock(pl.proxy)}</legend>
          <input name="proxy" placeholder="${t('set.proxy_ph')}" spellcheck="false" ${pl.proxy ? '' : 'disabled'}>
        </fieldset>
        <p class="form-err" hidden></p>
        <div class="form-actions"><span class="muted small" id="set-ok" hidden>${t('set.saved')}</span><button class="btn btn-primary" type="submit">${t('f.save')}</button></div>
      </form>
      <section class="panel danger">
        <h3>${t('set.danger')}</h3>
        <div class="danger-row">
          ${b.auth === 'microsoft' ? html`<button class="btn btn-outline btn-sm" id="relogin">${t('set.relogin')}</button>` : ''}
          <button class="btn btn-danger btn-sm" id="delete-bot">${icon('trash')} ${t('set.delete_bot')}</button>
        </div>
      </section>
    </div>
  </div>

  <div class="item-menu" id="item-menu" hidden></div>
  <dialog id="dlg-macro" class="dlg dlg-wide">
    <form method="dialog" class="dlg-form" id="macro-form">
      <h2 id="mac-title">${t('mac.new')}</h2>
      <input type="hidden" name="id">
      <div class="grid-2">
        <label class="field"><span>${t('mac.name')}</span><input name="name" required maxlength="40"></label>
        <label class="field"><span>${t('mac.trigger')}</span>
          <select name="trig">${['join', 'spawn', 'interval', 'chat', 'death', 'manual'].map((k) => html`<option value="${k}">${t('mac.trg.' + k)}</option>`)}</select>
        </label>
      </div>
      <label class="field" id="trig-value-wrap" hidden><span id="trig-value-label"></span><input name="trig_value" maxlength="100"></label>
      <div class="panel-h"><h3>${t('mac.actions')}</h3></div>
      <div id="actions" class="actions"></div>
      <div class="add-action">
        <select id="action-type">${['chat', 'wait', 'jump', 'sneak', 'swing', 'attack', 'use', 'hotbar', 'look', 'move', 'goto', 'home', 'wait_window', 'click_slot', 'close_window'].map((k) => html`<option value="${k}">${t('act.' + k)}</option>`)}</select>
        <button type="button" class="btn btn-outline btn-sm" id="add-action">${icon('plus')} ${t('mac.add_action')}</button>
      </div>
      <label class="switch"><input type="checkbox" name="enabled" checked><span>${t('mac.enabled')}</span></label>
      <p class="form-err" hidden></p>
      <div class="dlg-actions"><button type="button" class="btn btn-ghost" data-close>${t('f.cancel')}</button><button class="btn btn-primary" type="submit">${t('f.save')}</button></div>
    </form>
  </dialog>`;

  return layout(ctx, {
    title: b.mc_name || b.username, kind: 'app', wide: true, body, scripts: ['js/charts.js', 'js/bot.js'],
    data: { ...data, lang, i18n: clientDict(lang, ['st.', 'err.', 'bot.', 'mac.', 'act.', 'dir.', 'set.', 'f.', 'dash.', 'common.', 'item.', 'pf.', 'sts.', 'sch.', 'chart.']) },
  });
}

// ---------------- Hesap ----------------
function accountPage(ctx, { orders, msg, error }) {
  const { t, lang, user } = ctx;
  const body = html`<div class="wrap narrow">
    <div class="page-head"><h1>${t('acc.title')}</h1></div>
    ${msg ? html`<div class="alert alert-ok">${msg}</div>` : ''}
    ${error ? html`<div class="alert alert-err">${error}</div>` : ''}
    <section class="panel">
      <dl class="kv kv-wide">
        <div><dt>${t('auth.email')}</dt><dd>${user.email}</dd></div>
        <div><dt>${t('dash.plan')}</dt><dd>${plans.planName(ctx.plan, lang)}${ctx.plan.id !== 'free' && user.plan_expires ? ` · ${fmtDate(user.plan_expires, lang)}` : ''}</dd></div>
      </dl>
    </section>

    <section class="panel">
      <h3>${t('acc.subscription')}</h3>
      ${user.paddle_sub ? html`<p class="muted small">${t('acc.sub_status', { s: user.sub_status || '—' })}</p>
        <div class="row-actions">
          ${user.paddle_update_url ? html`<a class="btn btn-outline btn-sm" href="${user.paddle_update_url}" target="_blank" rel="noopener">${t('acc.update_payment')}</a>` : ''}
          ${user.paddle_cancel_url && user.sub_status !== 'canceled' ? html`<a class="btn btn-danger btn-sm" href="${user.paddle_cancel_url}" target="_blank" rel="noopener">${t('acc.cancel_sub')}</a>` : ''}
        </div>` : html`<p class="muted small">${t('acc.no_sub')}</p>`}
    </section>

    <section class="panel">
      <h3>${t('acc.change_pw')}</h3>
      <form method="post" action="/account/password" class="stack">
        <input type="hidden" name="_csrf" value="${ctx.csrf}">
        <label class="field"><span>${t('acc.current_pw')}</span><input type="password" name="current" required autocomplete="current-password"></label>
        <label class="field"><span>${t('acc.new_pw')}</span><input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
        <div><button class="btn btn-primary btn-sm" type="submit">${t('f.save')}</button></div>
      </form>
    </section>

    <section class="panel">
      <h3>${t('acc.orders')}</h3>
      ${orders.length ? html`<table class="table"><tbody>
        ${orders.map((o) => html`<tr><td>${fmtDate(o.paid || o.created, lang)}</td><td>${plans.planName(plans.get(o.plan), lang) === '—' ? o.plan : plans.planName(plans.get(o.plan), lang)} · ${o.period === 'yearly' ? t('pricing.yearly') : t('pricing.monthly')}</td><td class="mono">${o.amount != null ? money(o.amount, o.currency || 'USD', lang) : ''}</td><td><span class="tag">${o.provider}</span></td><td><span class="tag ${o.status === 'paid' ? 'tag-accent' : ''}">${o.status}</span></td></tr>`)}
      </tbody></table>` : html`<p class="muted small">${t('acc.no_orders')}</p>`}
    </section>
  </div>`;
  return layout(ctx, { title: t('acc.title'), kind: 'app', body });
}

// ---------------- Plan / ödeme ----------------
function billingPage(ctx) {
  const { t, lang, user } = ctx;
  const anyProvider = config.paddle.enabled || config.shopier.enabled;
  const paddlePrices = {};
  const tryPrices = {};
  const usdPrices = {};
  const names = {};
  for (const p of plans.paid()) {
    paddlePrices[p.id] = p.paddle;
    tryPrices[p.id] = p.priceTRY > 0 ? { monthly: money(plans.price(p, 'monthly', 'TRY'), 'TRY', lang), yearly: money(plans.price(p, 'yearly', 'TRY'), 'TRY', lang) } : null;
    usdPrices[p.id] = { monthly: money(plans.price(p, 'monthly', 'USD'), 'USD', lang), yearly: money(plans.price(p, 'yearly', 'USD'), 'USD', lang) };
    names[p.id] = plans.planName(p, lang);
  }

  const body = html`<div class="wrap">
    <div class="page-head"><div><h1>${t('bill.title')}</h1><p class="muted small">${t('bill.extend_note')}</p></div></div>
    ${ctx.query.failed ? html`<div class="alert alert-err">${t('bill.failed')}</div>` : ''}
    ${anyProvider ? '' : html`<div class="alert alert-err">${t('bill.none')}</div>`}
    ${pricingCards(ctx, 'billing')}
  </div>

  <dialog id="dlg-pay" class="dlg">
    <div class="dlg-form">
      <h2 id="pay-title"></h2>
      <p class="muted small" id="pay-period"></p>
      <div class="paylist">
        ${config.paddle.enabled ? html`<button class="payopt" data-provider="paddle"><strong>${t('bill.pay_card')}</strong><span class="muted small">${t('bill.pay_card_d')}</span><span class="mono" data-price="usd"></span></button>` : ''}
        ${config.shopier.enabled ? html`<button class="payopt" data-provider="shopier"><strong>${t('bill.pay_tr')}</strong><span class="muted small">${t('bill.pay_tr_d')}</span><span class="mono" data-price="try"></span></button>` : ''}
      </div>
      <form id="shopier-form" method="post" action="/billing/shopier" class="stack" hidden>
        <input type="hidden" name="_csrf" value="${ctx.csrf}">
        <input type="hidden" name="plan"><input type="hidden" name="period">
        ${config.shopier.mode === 'legacy' ? html`<div class="grid-2">
          <label class="field"><span>${t('bill.name')}</span><input name="name" required maxlength="40" autocomplete="given-name"></label>
          <label class="field"><span>${t('bill.surname')}</span><input name="surname" required maxlength="40" autocomplete="family-name"></label>
        </div>
        <label class="field"><span>${t('bill.phone')}</span><input name="phone" type="tel" maxlength="20" autocomplete="tel" placeholder="05xx xxx xx xx"></label>` : ''}
        <button class="btn btn-primary btn-block" type="submit">${t('bill.continue')}</button>
      </form>
      <div class="dlg-actions"><button type="button" class="btn btn-ghost" data-close>${t('f.cancel')}</button></div>
    </div>
  </dialog>`;

  const scripts = ['js/billing.js'];
  if (config.paddle.enabled) scripts.unshift('https://cdn.paddle.com/paddle/v2/paddle.js');
  return layout(ctx, {
    title: t('nav.billing'), kind: 'app', body, scripts,
    data: {
      lang, email: user.email, userId: user.id, preselect: ctx.query.plan || null,
      paddle: config.paddle.enabled ? { env: config.paddle.env, token: config.paddle.clientToken, prices: paddlePrices } : null,
      tryPrices, usdPrices, names, shopierMode: config.shopier.mode,
      i18n: { ...clientDict(lang, ['plan.', 'pricing.', 'bill.']) },
      successUrl: `${config.BASE_URL}/dashboard?paid=1`,
    },
  });
}

function shopierRedirectPage(ctx, fields, action) {
  const body = html`<div class="wrap narrow page-top center">
    <p class="muted">${ctx.t('bill.redirecting')}</p>
    <form id="shopier-auto" method="post" action="${action}">
      ${Object.entries(fields).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}
      <noscript><button class="btn btn-primary" type="submit">${ctx.t('bill.continue')}</button></noscript>
    </form>
  </div>`;
  return layout(ctx, { title: 'Shopier', kind: 'auth', body, scripts: ['js/autosubmit.js'] });
}

module.exports = { authPage, dashboardPage, botPage, accountPage, billingPage, shopierRedirectPage };
