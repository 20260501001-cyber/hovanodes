'use strict';
const { html, raw, jsonScript } = require('../lib/html');
const config = require('../config');
const plans = require('../plans');

const V = config.VERSION + '-' + Math.floor(Date.now() / 1000).toString(36);
const asset = (p) => `/static/${p}?v=${V}`;

// Basit çizgi ikonlar (24x24, stroke)
const ICONS = {
  power: '<path d="M12 3v9"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.9L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14.9 3.9L20 15"/><path d="M20 20v-5h-5"/>',
  shield: '<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  cursor: '<path d="m5 3 14 7-6 2-2 6z"/>',
  box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
};
const icon = (name, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);

// Piksel çim bloğu (16x16): üst çim, damlayan kenar, toprak, iki "göz" (AFK bot)
const LOGO_PX = [
  ['#62d96d', '0,0,16,3'], ['#4fb95c', '0,3,16,1'], ['#3fae50', '0,4,3,1'], ['#3fae50', '5,4,4,1'], ['#3fae50', '11,4,2,1'], ['#3fae50', '14,4,2,1'],
  ['#7a5433', '3,4,2,1'], ['#7a5433', '9,4,2,1'], ['#7a5433', '13,4,1,1'],
  ['#3fae50', '1,5,1,1'], ['#3fae50', '6,5,2,1'], ['#3fae50', '14,5,1,1'],
  ['#7a5433', '0,5,1,11'], ['#7a5433', '2,5,4,11'], ['#7a5433', '8,5,6,11'], ['#7a5433', '15,5,1,11'], ['#7a5433', '1,6,1,10'], ['#7a5433', '6,6,2,10'], ['#7a5433', '14,6,1,10'],
  ['#5e3f25', '3,8,1,1'], ['#5e3f25', '11,12,2,1'], ['#5e3f25', '1,13,2,1'], ['#5e3f25', '7,14,1,1'], ['#916542', '9,9,1,1'], ['#916542', '13,7,1,1'], ['#916542', '4,12,1,1'],
  ['#0a0c09', '4,9,2,2'], ['#0a0c09', '10,9,2,2'], ['#e8ffe9', '4,9,1,1'], ['#e8ffe9', '10,9,1,1'],
].map(([c, r]) => { const [x, y, w, h] = r.split(','); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`; }).join('');
const logo = () => raw(`<svg class="logo-mark" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${LOGO_PX}</svg>`);

function fmtDate(ts, lang) {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function langSwitch(ctx) {
  const other = ctx.lang === 'tr' ? 'en' : 'tr';
  return html`<a class="lang" href="?lang=${other}" title="Language">${icon('globe')}<span>${other.toUpperCase()}</span></a>`;
}

function marketingNav(ctx) {
  const { t, user } = ctx;
  return html`<header class="mnav">
    <div class="wrap mnav-in">
      <a class="brand" href="/">${logo()}<span>${config.BRAND}</span></a>
      <nav class="mnav-links">
        <a href="/#features">${t('nav.features')}</a>
        <a href="/pricing">${t('nav.pricing')}</a>
        <a href="/docs">${t('nav.docs')}</a>
      </nav>
      <div class="mnav-right">
        ${langSwitch(ctx)}
        ${user
          ? html`<a class="btn btn-primary btn-sm" href="/dashboard">${t('nav.dashboard')}</a>`
          : html`<a class="btn btn-ghost btn-sm" href="/login">${t('nav.login')}</a><a class="btn btn-primary btn-sm" href="/register">${t('nav.start')}</a>`}
      </div>
    </div>
  </header>`;
}

function appNav(ctx, wide) {
  const { t, user, path } = ctx;
  const link = (href, label, match) => html`<a href="${href}" class="${(match || ((p) => p === href))(path) ? 'on' : ''}">${label}</a>`;
  return html`<header class="anav">
    <div class="wrap ${wide ? 'wrap-wide' : ''} anav-in">
      <a class="brand" href="/dashboard">${logo()}<span>${config.BRAND}</span></a>
      <nav class="anav-links">
        ${link('/dashboard', t('nav.dashboard'), (p) => p === '/dashboard' || p.startsWith('/bots/'))}
        ${link('/billing', t('nav.billing'))}
        ${link('/account', t('nav.account'))}
        ${user.role === 'admin' ? link('/admin', t('nav.admin'), (p) => p.startsWith('/admin')) : ''}
      </nav>
      <div class="anav-right">
        ${langSwitch(ctx)}
        <span class="who" title="${user.email}">${user.email}</span>
        <form method="post" action="/logout"><input type="hidden" name="_csrf" value="${ctx.csrf}"><button class="btn btn-ghost btn-sm" type="submit">${t('nav.logout')}</button></form>
      </div>
    </div>
  </header>`;
}

function footer(ctx) {
  const { t } = ctx;
  return html`<footer class="foot">
    <div class="grass-edge" aria-hidden="true"></div>
    <div class="wrap foot-in">
      <div class="foot-brand"><a class="brand" href="/">${logo()}<span>${config.BRAND}</span></a>
        <p class="muted small">${t('footer.disclaimer')}</p></div>
      <nav class="foot-links">
        <a href="/pricing">${t('nav.pricing')}</a>
        <a href="/docs">${t('nav.docs')}</a>
        <a href="/terms">${t('footer.terms')}</a>
        <a href="/privacy">${t('footer.privacy')}</a>
        <a href="/refund">${t('footer.refund')}</a>
        ${config.DISCORD_URL ? html`<a href="${config.DISCORD_URL}" rel="noopener" target="_blank">${t('footer.discord')}</a>` : ''}
      </nav>
    </div>
    <div class="wrap foot-copy muted small">© ${new Date().getFullYear()} ${config.LEGAL_NAME}</div>
  </footer>`;
}

/**
 * @param ctx  istek bağlamı
 * @param o    { title, body, kind: 'marketing'|'app'|'auth', scripts: [], data: {}, description }
 */
function layout(ctx, o) {
  const kind = o.kind || 'marketing';
  const title = o.title ? `${o.title} · ${config.BRAND}` : `${config.BRAND}`;
  return html`<!doctype html>
<html lang="${ctx.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${o.description || ctx.t('hero.sub')}">
<meta name="theme-color" content="#0a0c09">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${o.description || ctx.t('hero.sub')}">
<meta name="csrf" content="${kind === 'marketing' ? '' : ctx.csrf || ''}">
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400..700&family=Rubik:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${asset('css/app.css')}">
${o.head || ''}
</head>
<body class="k-${kind}">
${plans.announcement(ctx.lang) ? html`<div class="announce">${plans.announcement(ctx.lang)}</div>` : ''}
${kind === 'app' ? appNav(ctx, o.wide) : kind === 'auth' ? '' : marketingNav(ctx)}
<main class="${kind === 'app' ? 'app-main' : ''}">
${o.body}
</main>
${kind === 'app' || kind === 'auth' ? '' : footer(ctx)}
${o.data ? jsonScript('page-data', o.data) : ''}
<script src="${asset('js/common.js')}"></script>
${(o.scripts || []).map((s) => (s.startsWith('http') ? raw(`<script src="${s}"></script>`) : raw(`<script src="${asset(s)}"></script>`)))}
</body>
</html>`;
}

module.exports = { layout, icon, logo, fmtDate, asset };
