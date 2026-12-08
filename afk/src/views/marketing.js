'use strict';
const { html, raw } = require('../lib/html');
const { layout, icon } = require('./layout');
const plans = require('../plans');
const config = require('../config');
const mcAssets = require('../lib/mcAssets');

// Açılış sayfasındaki eşya/blok görselleri için doku sürümü (yerelde olan)
function texVer() {
  const vs = mcAssets.localVersions();
  return vs.includes('1.21.4') ? '1.21.4' : vs[0] || '1.21.4';
}
const tex = (kind, name) => `/mc-assets/${texVer()}/${kind}/${name}.png`;

/** Havada süzülen 3D blok (doku yoksa renkli yedek yüzler görünür). */
function floatBlock(cls, top, side, front, colors) {
  const face = (c, url, extra = '') => raw(`<i class="${c}" style="background-image:url(${url});${extra}"></i>`);
  return html`<div class="float-block ${cls}" aria-hidden="true"><div class="blk" style="--c:${colors.c};--ct:${colors.t || colors.c}">
    ${face('t', top, colors.tint ? 'filter:sepia(1) saturate(3.4) hue-rotate(48deg) brightness(.9)' : '')}${face('f', front)}${face('l', side)}
  </div></div>`;
}

const money = (v, cur, lang) => {
  const loc = lang === 'tr' ? 'tr-TR' : 'en-US';
  return new Intl.NumberFormat(loc, { style: 'currency', currency: cur, minimumFractionDigits: v % 1 ? 2 : 0 }).format(v);
};

function planFeatures(p, t) {
  const f = [];
  f.push(p.bots === 1 ? t('lim.bot1') : t('lim.bots', { n: p.bots }));
  f.push(p.servers >= 999 ? t('lim.servers_unl') : p.servers === 1 ? t('lim.server1') : t('lim.servers', { n: p.servers }));
  f.push(p.macros >= 999 ? t('lim.macros_unl') : p.macros === 1 ? t('lim.macro1') : t('lim.macros', { n: p.macros }));
  f.push(t('lim.antiafk'));
  f.push(p.sessionHours > 0 ? t('lim.session', { n: p.sessionHours }) : t('lim.nosession'));
  const extra = [['viewer', 'lim.viewer'], ['scheduler', 'lim.scheduler'], ['webhook', 'lim.webhook'], ['inventory', 'lim.inventory'], ['movement', 'lim.movement'], ['proxy', 'lim.proxy'], ['hold', 'lim.hold']];
  return { on: f, extra: extra.map(([k, key]) => ({ on: p[k], label: t(key) })) };
}

/**
 * Fiyat kartları. mode: 'public' (kayıt/giriş linkleri) | 'billing' (satın al butonları)
 */
function pricingCards(ctx, mode = 'public') {
  const { t, lang, plan: current } = ctx;
  const cur = lang === 'tr' ? 'TRY' : 'USD';
  const priceOf = (p, period) => plans.price(p, period, cur);
  const list = [plans.free(), ...plans.paid()].filter((p) => p && p.visible);
  const freeMonths = Math.max(0, ...plans.paid().map((p) => Math.round(12 - (p.yearlyMonths || 12))));

  const card = (p) => {
    const feats = planFeatures(p, t);
    const isCurrent = current && current.id === p.id && ctx.user;
    let cta;
    if (p.free) {
      cta = ctx.user ? html`<span class="btn btn-block btn-outline is-static">${isCurrent ? t('pricing.current') : t('pricing.free')}</span>`
        : html`<a class="btn btn-block btn-outline" href="/register">${t('pricing.start_free')}</a>`;
    } else if (mode === 'billing') {
      cta = html`<button class="btn btn-block ${p.featured ? 'btn-primary' : 'btn-outline'}" data-buy="${p.id}">${isCurrent ? t('pricing.extend') : t('pricing.choose')}</button>`;
    } else {
      cta = html`<a class="btn btn-block ${p.featured ? 'btn-primary' : 'btn-outline'}" href="${ctx.user ? '/billing?plan=' + p.id : '/register?plan=' + p.id}">${t('pricing.choose')}</a>`;
    }
    return html`<article class="pcard ${p.featured ? 'is-featured' : ''} ${isCurrent ? 'is-current' : ''}">
      <header>
        <h3>${plans.planName(p, lang)}</h3>
        ${p.featured ? html`<span class="tag tag-accent">${t('pricing.popular')}</span>` : ''}
      </header>
      <div class="pprice">
        ${p.free
          ? html`<span class="amount">${t('pricing.free')}</span>`
          : html`<span class="amount" data-monthly="${money(priceOf(p, 'monthly'), cur, lang)}" data-yearly="${money(priceOf(p, 'yearly'), cur, lang)}">${money(priceOf(p, 'monthly'), cur, lang)}</span>
                 <span class="per" data-monthly="${t('pricing.per_month')}" data-yearly="${t('pricing.per_year')}">${t('pricing.per_month')}</span>`}
      </div>
      ${cta}
      <ul class="pfeat">
        ${feats.on.map((x) => html`<li>${icon('check')}<span>${x}</span></li>`)}
        ${feats.extra.map((x) => html`<li class="${x.on ? '' : 'off'}">${x.on ? icon('check') : icon('x')}<span>${x.label}</span></li>`)}
      </ul>
    </article>`;
  };

  return html`<div class="period-toggle" role="tablist" data-period-toggle>
      <button type="button" class="on" data-period="monthly">${t('pricing.monthly')}</button>
      <button type="button" data-period="yearly">${t('pricing.yearly')}${freeMonths > 0 ? html` <span class="save">${t('pricing.save_n', { n: freeMonths })}</span>` : ''}</button>
    </div>
    <div class="pgrid">${list.map(card)}</div>`;
}

function consolePreview(t, lang) {
  const tr = lang === 'tr';
  const lines = [
    ['sys', tr ? 'play.ornek.net:25565 adresine bağlanılıyor…' : 'Connecting to play.example.net:25565…'],
    ['ok', tr ? 'Sunucuya girildi (1.21.4).' : 'Joined the server (1.21.4).'],
    ['macro', tr ? 'Makro "Giriş" → /login ••••••••' : 'Macro "Login" → /login ••••••••'],
    ['chat', '<span class="mc-a">[Lobi]</span> Hoş geldin, <span class="mc-e">Steve_AFK</span>!'],
    ['macro', tr ? 'Makro "Menü" → slot 13 tıklandı' : 'Macro "Menu" → clicked slot 13'],
    ['chat', '<span class="mc-7">[</span><span class="mc-b">Survival</span><span class="mc-7">]</span> <span class="mc-f">Alex:</span> iron farm hala açık mı?'],
    ['macro', tr ? 'Makro "Satış" → /sell all' : 'Macro "Sell" → /sell all'],
    ['chat', '<span class="mc-a">+$1,284</span> <span class="mc-7">sold 1,284 items</span>'],
  ];
  return html`<div class="preview" aria-hidden="true">
    <div class="pv-top">
      <span class="dot dot-online"></span><strong>Steve_AFK</strong>
      <span class="muted">play.ornek.net</span>
      <span class="pv-up mono muted">14:22:07</span>
    </div>
    <div class="pv-body">
      <div class="pv-console mono">
        ${lines.map(([k, s]) => html`<div class="ln ln-${k}">${raw(s)}</div>`)}
        <div class="pv-input"><span class="muted">${t('bot.chat_ph')}</span></div>
      </div>
      <aside class="pv-side">
        <div class="pv-stat"><span class="muted small">${t('bot.health')}</span><div class="bar"><i style="width:100%"></i></div></div>
        <div class="pv-stat"><span class="muted small">${t('bot.food')}</span><div class="bar bar-food"><i style="width:85%"></i></div></div>
        <div class="pv-stat"><span class="muted small">${t('bot.level')} 30</span><div class="bar bar-xp"><i style="width:42%"></i></div></div>
        <div class="pv-hotbar">${Array.from({ length: 9 }, (_, i) => html`<span class="${i === 0 ? 'sel' : ''}"></span>`)}</div>
      </aside>
    </div>
  </div>`;
}

function landing(ctx, { online }) {
  const { t, lang } = ctx;
  // [yedek çizgi ikon, MC eşya dokusu, özellik no]
  const feats = [
    ['power', 'clock_00', 1], ['refresh', 'ender_pearl', 2], ['shield', 'totem_of_undying', 3], ['chat', 'writable_book', 4],
    ['list', 'repeater', 5], ['cursor', 'compass_00', 6], ['box', 'chest_minecart', 7], ['bell', 'bell', 8], ['key', 'name_tag', 9],
    ['globe', 'spyglass', 10], ['list', 'filled_map', 11], ['arrow', 'recovery_compass_00', 12],
  ];
  const body = html`
  <section class="hero">
    <div class="wrap hero-in">
      <div class="hero-copy">
        <p class="eyebrow">${t('hero.eyebrow')}</p>
        <h1>${t('hero.t1')} <em>${t('hero.t2')}</em></h1>
        <p class="lead">${t('hero.sub')}</p>
        <div class="hero-cta">
          <a class="btn btn-primary btn-lg" href="${ctx.user ? '/dashboard' : '/register'}">${t('hero.cta')} ${icon('arrow')}</a>
          <a class="btn btn-outline btn-lg" href="/pricing">${t('hero.cta2')}</a>
        </div>
        <p class="muted small">${t('hero.note')}${online >= 10 ? html` · <span class="live"><span class="dot dot-online"></span>${t('hero.live', { n: online })}</span>` : ''}</p>
        <div class="hero-proof">
          <div><strong>7/24</strong><span>${t('hero.p1')}</span></div>
          <div><strong>1.8 – 1.21</strong><span>${t('hero.p2')}</span></div>
          <div><strong>${lang === 'tr' ? '0 ₺' : '$0'}</strong><span>${t('hero.p3')}</span></div>
        </div>
      </div>
      <div class="hero-art">
        ${floatBlock('b1', tex('blocks', 'grass_block_top'), tex('blocks', 'grass_block_side'), tex('blocks', 'grass_block_side'), { c: '#6b4a2e', t: '#5fb541', tint: true })}
        ${floatBlock('b2', tex('blocks', 'diamond_ore'), tex('blocks', 'diamond_ore'), tex('blocks', 'diamond_ore'), { c: '#7c7f7a' })}
        ${floatBlock('b3', tex('blocks', 'crafting_table_top'), tex('blocks', 'crafting_table_side'), tex('blocks', 'crafting_table_front'), { c: '#9b6d3c' })}
        ${consolePreview(t, lang)}
        <div class="hero-chip" aria-hidden="true"><span class="dot dot-online"></span><div><div>${t('hero.chip')}</div><div class="mono xsmall muted">${t('hero.chip_sub')}</div></div></div>
      </div>
    </div>
  </section>
  <div class="grass-edge" aria-hidden="true"></div>

  <section class="section" id="features">
    <div class="wrap">
      <div class="sec-head">
        <p class="sec-kicker">${t('feat.kicker')}</p>
        <h2>${t('feat.title')}</h2>
        <p class="muted">${t('feat.sub')}</p>
      </div>
      <div class="flist">
        ${feats.map(([ic, item, n]) => html`<div class="fitem"><span class="ficon"><img class="mc-tex" src="${tex('items', item)}" alt="" loading="lazy">${icon(ic)}</span><div><h3>${t(`feat.${n}.t`)}</h3><p>${t(`feat.${n}.d`)}</p></div></div>`)}
      </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="sec-head"><p class="sec-kicker">${t('how.kicker')}</p><h2>${t('how.title')}</h2></div>
      <ol class="steps">
        ${[1, 2, 3].map((n) => html`<li><span class="num">${n}</span><h3>${t(`how.${n}.t`)}</h3><p class="muted">${t(`how.${n}.d`)}</p></li>`)}
      </ol>
    </div>
  </section>

  <section class="section" id="pricing">
    <div class="wrap">
      <div class="sec-head"><p class="sec-kicker">${t('pricing.kicker')}</p><h2>${t('pricing.title')}</h2><p class="muted">${t('pricing.sub')}</p></div>
      ${pricingCards(ctx, 'public')}
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="sec-head"><p class="sec-kicker">${t('faq.kicker')}</p><h2>${t('faq.title')}</h2></div>
      <div class="faq narrow">
        ${[1, 2, 3, 4, 5, 6].map((n) => html`<details><summary>${t(`faq.${n}.q`)}</summary><p>${t(`faq.${n}.a`)}</p></details>`)}
      </div>
    </div>
  </section>

  <section class="section cta-band">
    <div class="wrap cta-in">
      <h2>${t('hero.title')}</h2>
      <a class="btn btn-primary btn-lg" href="${ctx.user ? '/dashboard' : '/register'}">${t('hero.cta')} ${icon('arrow')}</a>
    </div>
  </section>`;
  return layout(ctx, { body, scripts: [] });
}

function pricingPage(ctx) {
  const { t } = ctx;
  const body = html`<section class="section page-top">
    <div class="wrap">
      <div class="sec-head"><h1>${t('pricing.title')}</h1><p class="muted">${t('pricing.sub')}</p></div>
      ${pricingCards(ctx, 'public')}
      <div class="narrow faq faq-gap">
        ${[3, 4, 5].map((n) => html`<details><summary>${t(`faq.${n}.q`)}</summary><p>${t(`faq.${n}.a`)}</p></details>`)}
      </div>
    </div>
  </section>`;
  return layout(ctx, { title: t('pricing.title'), body });
}

function docsPage(ctx) {
  const tr = ctx.lang === 'tr';
  const body = tr ? html`
  <article class="wrap narrow prose page-top">
    <h1>Rehber</h1>
    <p class="lead">Botunu birkaç dakikada çalıştırmak için ihtiyacın olan her şey.</p>
    <h2 id="baslangic">1. Sunucu profili ekle</h2>
    <p>Panelde <strong>Sunucu ekle</strong>'ye tıkla. Sunucu adresini (<code>play.ornek.net</code>) ve portu gir. Port varsayılan olarak <code>25565</code>'tir; SRV kaydı olan sunucularda portu değiştirme. Sürümü bilmiyorsan <em>Otomatik algıla</em> seçili kalsın.</p>
    <h2 id="bot">2. Bot ekle</h2>
    <p><strong>Cracked</strong> sunucular için sadece kullanıcı adı yeterlidir (3–16 karakter, harf, rakam ve alt çizgi).</p>
    <p><strong>Microsoft</strong> hesabı için şifre gerekmez. Botu ilk başlattığında panelde 8 haneli bir kod çıkar. <code>microsoft.com/link</code> adresine gidip kodu gir ve hesabınla onayla. Oturum saklanır, sonraki başlatmalarda kod istenmez. İstersen bot ayarlarından <em>Microsoft oturumunu sıfırla</em> ile silebilirsin.</p>
    <h2 id="afk">3. Anti-AFK ve yeniden bağlanma</h2>
    <p>Anti-AFK açıkken bot 15–35 saniyede bir rastgele zıplar, etrafa bakar ya da kol sallar. Otomatik yeniden bağlanma açıkken bağlantı koparsa bot, ayarladığın bekleme süresinden başlayarak artan aralıklarla tekrar bağlanır. Sunucudan <em>ban</em> mesajıyla atılırsa bot tekrar denemez.</p>
    <h2 id="makro">4. Makrolar</h2>
    <p>Makro, bir <strong>tetikleyici</strong> ve sırayla çalışan <strong>eylemlerden</strong> oluşur.</p>
    <ul>
      <li><strong>Sunucuya girince</strong>: <code>/login şifre</code> gibi giriş komutları için.</li>
      <li><strong>Her doğuşta / dünya değişince</strong>: lobiden oyuna geçişte tekrar çalışır.</li>
      <li><strong>Her N saniyede</strong>: <code>/sell all</code>, <code>/home afk</code> gibi tekrar eden işler.</li>
      <li><strong>Sohbette metin geçince</strong>: örn. "sunucu yeniden başlıyor" görünce <code>/hub</code>.</li>
      <li><strong>Ölünce</strong>: ölüm sonrası <code>/back</code> gibi komutlar.</li>
    </ul>
    <h3>Menüden sunucu seçme (Auto GUI join)</h3>
    <ol>
      <li><em>Hotbar slotu</em> → pusulanın olduğu slot (örn. 5)</li>
      <li><em>Sağ tık</em> → menü açılır</li>
      <li><em>Menü açılmasını bekle</em> → 5000 ms</li>
      <li><em>Menüde slota tıkla</em> → girmek istediğin modun slot numarası</li>
    </ol>
    <p>Slot numarasını öğrenmek için botu çalıştırıp menüyü el ile aç: bot sayfasındaki <em>Açık menü</em> panelinde her slotun numarası yazar.</p>
    <h2 id="webhook">5. Discord bildirimleri</h2>
    <p>Discord'da kanal ayarları → Entegrasyonlar → Webhook oluştur. URL'yi bot ayarlarındaki alana yapıştır ve almak istediğin bildirimleri seç.</p>
    <h2 id="yol">6. Git / takip et ve AFK noktası</h2>
    <p>Hareket kontrolü olan planlarda bot sayfasındaki <em>Git / takip et</em> panelinden koordinat girip botu yürütebilir ya da listeden bir oyuncuyu takip ettirebilirsin. <strong>Burayı AFK noktası yap</strong> botun o anki konumunu kaydeder. <em>Yeniden bağlanınca ya da ölünce AFK noktasına yürü</em> açıksa sunucu yeniden başladıktan veya bot öldükten sonra bot kendiliğinden farm başına döner. Bot blok kırmaz ve blok koymaz. Makrolarda <em>Koordinata git</em> ve <em>AFK noktasına dön</em> eylemleri de var.</p>
    <h2 id="zamanlayici">7. Zamanlayıcı</h2>
    <p>Bot ayarlarındaki <em>Zamanlayıcı</em> bölümünde gün seçip başlatma ve/veya durdurma saati ekle (ör. hafta içi 09:00 başlat, 23:30 durdur). Saatler Türkiye saatine göredir. Ücretsiz planda yoktur.</p>
    <h2 id="istatistik">8. İstatistik ve toplu işlem</h2>
    <p><em>İstatistik</em> sekmesinde son 7 günün çevrim içi oranı, günlük çevrim içi süre, 24 saatlik ping ve can/açlık grafikleri ile bağlanma, kopma ve ölüm geçmişi görünür. Panelde botları seçip tek tıkla başlatabilir, durdurabilir veya yeniden başlatabilirsin.</p>
    <h2 id="kurallar">Kurallar</h2>
    <p>Bazı sunucular AFK botlarını yasaklar. Sunucunun kurallarına uymak senin sorumluluğundadır. Spam, dolandırıcılık veya sunuculara zarar vermek amacıyla kullanılan hesaplar kapatılır.</p>
  </article>` : html`
  <article class="wrap narrow prose page-top">
    <h1>Guide</h1>
    <p class="lead">Everything you need to get your bot running in a few minutes.</p>
    <h2>1. Add a server profile</h2>
    <p>Click <strong>Add server</strong> in the dashboard. Enter the server address (<code>play.example.net</code>) and port. The default port is <code>25565</code>; don't change it for servers that use an SRV record. If you don't know the version, keep <em>Auto detect</em>.</p>
    <h2>2. Add a bot</h2>
    <p>For <strong>cracked</strong> servers a username is enough (3–16 characters: letters, numbers, underscore).</p>
    <p>For a <strong>Microsoft</strong> account no password is needed. When you first start the bot the dashboard shows an 8-character code. Go to <code>microsoft.com/link</code>, enter the code and approve with your account. The session is saved, so later starts don't ask again. You can delete it any time with <em>Reset Microsoft session</em> in the bot settings.</p>
    <h2>3. Anti-AFK and reconnect</h2>
    <p>With Anti-AFK on, the bot jumps, looks around or swings its arm every 15–35 seconds. With auto reconnect on, the bot reconnects after a drop, starting from your delay and backing off gradually. If it is kicked with a <em>ban</em> message, it stops retrying.</p>
    <h2>4. Macros</h2>
    <p>A macro is a <strong>trigger</strong> plus a list of <strong>actions</strong> that run in order.</p>
    <ul>
      <li><strong>On join</strong>: login commands like <code>/login password</code>.</li>
      <li><strong>On every spawn / world change</strong>: runs again when moving from lobby to game.</li>
      <li><strong>Every N seconds</strong>: repeated jobs like <code>/sell all</code> or <code>/home afk</code>.</li>
      <li><strong>When chat contains text</strong>: e.g. run <code>/hub</code> when "server restarting" appears.</li>
      <li><strong>On death</strong>: commands like <code>/back</code>.</li>
    </ul>
    <h3>Joining through a menu (Auto GUI join)</h3>
    <ol>
      <li><em>Hotbar slot</em> → the slot holding the compass (e.g. 5)</li>
      <li><em>Right click</em> → opens the menu</li>
      <li><em>Wait for menu to open</em> → 5000 ms</li>
      <li><em>Click slot in menu</em> → the slot number of the mode you want</li>
    </ol>
    <p>To find slot numbers, open the menu manually while the bot runs: the <em>Open menu</em> panel on the bot page shows every slot number.</p>
    <h2>5. Discord notifications</h2>
    <p>In Discord go to channel settings → Integrations → Create webhook. Paste the URL into the bot settings and pick the notifications you want.</p>
    <h2>6. Go to / follow and the AFK spot</h2>
    <p>On plans with movement control, use the <em>Go to / follow</em> panel on the bot page to walk the bot to coordinates or follow a player from the list. <strong>Set AFK spot here</strong> saves the bot's current position. With <em>Walk back to the AFK spot after reconnecting or dying</em> on, the bot returns to your farm by itself after a server restart or a death. The bot never breaks or places blocks. Macros also have <em>Go to coordinates</em> and <em>Go to AFK spot</em> actions.</p>
    <h2>7. Scheduler</h2>
    <p>In the bot settings, the <em>Scheduler</em> section lets you pick days and a start time, a stop time or both (e.g. weekdays: start 09:00, stop 23:30). Times use the server's time zone (Europe/Istanbul). Not available on the free plan.</p>
    <h2>8. Stats and bulk actions</h2>
    <p>The <em>Stats</em> tab shows the 7-day uptime, daily online time, 24-hour ping and health/food charts, and the connect, disconnect and death log. On the dashboard you can select bots and start, stop or restart them in one click.</p>
    <h2>Rules</h2>
    <p>Some servers forbid AFK bots. Following a server's rules is your responsibility. Accounts used for spam, scams or harming servers are closed.</p>
  </article>`;
  return layout(ctx, { title: ctx.t('nav.docs'), body });
}

function legalPage(ctx, kind) {
  const tr = ctx.lang === 'tr';
  const brand = config.BRAND;
  const L = config.LEGAL_NAME;
  const mail = config.SUPPORT_EMAIL;
  const updated = '2026-09-27';
  let title;
  let content;
  if (kind === 'terms') {
    title = tr ? 'Kullanım Şartları' : 'Terms of Service';
    content = tr ? html`
      <p>Bu şartlar ${brand} hizmetinin (“Hizmet”) kullanımını düzenler. Hizmet ${L} tarafından sunulur. Hesap oluşturarak bu şartları kabul etmiş olursun.</p>
      <h2>Hizmet</h2><p>${brand}, Minecraft: Java Edition sunucularına senin adına bağlanan bulut tabanlı bir istemci sağlar. ${brand} resmi bir Minecraft hizmeti değildir; Mojang veya Microsoft ile bağlantılı değildir.</p>
      <h2>Kullanıcı sorumlulukları</h2><ul><li>Bağlandığın sunucuların kurallarına uymak senin sorumluluğundadır.</li><li>Hizmeti spam, dolandırıcılık, sunuculara saldırı, hizmet engelleme veya yasa dışı amaçlarla kullanamazsın.</li><li>Yalnızca sahibi olduğun ya da kullanma yetkin bulunan Minecraft hesaplarını ekleyebilirsin.</li></ul>
      <h2>Ücretli planlar</h2><p>Paddle üzerinden alınan abonelikler iptal edilene kadar dönem sonunda otomatik yenilenir. Shopier ödemeleri tek seferliktir. Fiyatlar vergiler dahil gösterilir; Paddle, uluslararası satışlarda satıcı kaydıdır (Merchant of Record).</p>
      <h2>Hizmet seviyesi</h2><p>Hizmeti kesintisiz sunmaya çalışırız ancak Minecraft sunucularının, Microsoft kimlik doğrulamasının veya ağ sağlayıcılarının kesintilerinden sorumlu değiliz. Planlı bakımlar önceden duyurulur.</p>
      <h2>Fesih</h2><p>Bu şartları ihlal eden hesapları uyarı yapmadan askıya alabilir veya kapatabiliriz. Hesabını dilediğin zaman kapatmak için ${mail} adresine yazabilirsin.</p>
      <h2>Sorumluluğun sınırlandırılması</h2><p>Hizmet “olduğu gibi” sunulur. Oyun içi kayıplar, sunucu yasakları veya üçüncü taraf sunucuların kararlarından doğan zararlardan sorumlu değiliz. Toplam sorumluluğumuz son 12 ayda ödediğin tutarla sınırlıdır.</p>
      <h2>İletişim</h2><p>${L} · ${config.LEGAL_ADDRESS} · ${mail}</p>` : html`
      <p>These terms govern your use of ${brand} (the “Service”), provided by ${L}. By creating an account you agree to them.</p>
      <h2>The Service</h2><p>${brand} provides a cloud-hosted client that connects to Minecraft: Java Edition servers on your behalf. ${brand} is not an official Minecraft service and is not associated with Mojang or Microsoft.</p>
      <h2>Your responsibilities</h2><ul><li>You are responsible for following the rules of the servers you connect to.</li><li>You may not use the Service for spam, fraud, attacks on servers, denial of service or any unlawful purpose.</li><li>You may only add Minecraft accounts you own or are authorised to use.</li></ul>
      <h2>Paid plans</h2><p>Subscriptions bought through Paddle renew automatically at the end of each period until cancelled. Shopier payments are one-time. Our order process is conducted by our online reseller Paddle.com, who is the Merchant of Record for international orders and handles customer service inquiries and returns for those orders.</p>
      <h2>Availability</h2><p>We aim for uninterrupted service but are not responsible for outages of Minecraft servers, Microsoft authentication or network providers. Planned maintenance is announced in advance.</p>
      <h2>Termination</h2><p>We may suspend or close accounts that break these terms without notice. You can close your account any time by writing to ${mail}.</p>
      <h2>Limitation of liability</h2><p>The Service is provided “as is”. We are not liable for in-game losses, server bans or decisions of third-party servers. Our total liability is limited to the amount you paid in the last 12 months.</p>
      <h2>Contact</h2><p>${L} · ${config.LEGAL_ADDRESS} · ${mail}</p>`;
  } else if (kind === 'privacy') {
    title = tr ? 'Gizlilik Politikası' : 'Privacy Policy';
    content = tr ? html`
      <h2>Topladığımız veriler</h2><ul><li>Hesap: e-posta adresi, şifrenin tek yönlü özeti (scrypt), kayıt IP adresi.</li><li>Botlar: sunucu adresleri, Minecraft kullanıcı adları, makrolar, webhook ve proxy ayarları.</li><li>Microsoft hesapları: yalnızca Microsoft'un verdiği oturum belirteçleri (token). Şifreni hiçbir zaman görmeyiz.</li><li>Ödeme: plan, tutar ve ödeme sağlayıcısı referansı. Kart bilgilerin Paddle veya Shopier tarafından işlenir, bize ulaşmaz.</li><li>Bot oturumu sırasında sohbet satırları yalnızca bellekte tutulur ve bot durdurulunca silinir.</li></ul>
      <h2>Kullanım amacı</h2><p>Verileri yalnızca hizmeti sunmak, kötüye kullanımı önlemek ve ödemeleri işlemek için kullanırız. Satmayız, reklam için paylaşmayız.</p>
      <h2>Üçüncü taraflar</h2><p>Paddle (ödeme, satıcı kaydı), Shopier (TL ödeme), Microsoft (hesap girişi), Discord (senin tanımladığın webhook'lar), Cloudflare (varsa bot koruması).</p>
      <h2>Saklama ve silme</h2><p>Hesabını sildirdiğinde botların, makroların ve Microsoft oturum belirteçlerin kalıcı olarak silinir. Yasal zorunluluk gereği ödeme kayıtları saklanabilir. Talepler için: ${mail}</p>
      <h2>Çerezler</h2><p>Yalnızca oturum ve dil tercihi için gerekli çerezler kullanılır.</p>` : html`
      <h2>What we collect</h2><ul><li>Account: email address, a one-way hash of your password (scrypt), sign-up IP address.</li><li>Bots: server addresses, Minecraft usernames, macros, webhook and proxy settings.</li><li>Microsoft accounts: only the session tokens issued by Microsoft. We never see your password.</li><li>Payments: plan, amount and provider reference. Card details are processed by Paddle or Shopier and never reach us.</li><li>Chat lines during a bot session are kept in memory only and discarded when the bot stops.</li></ul>
      <h2>How we use it</h2><p>Only to provide the Service, prevent abuse and process payments. We do not sell data or share it for advertising.</p>
      <h2>Third parties</h2><p>Paddle (payments, Merchant of Record), Shopier (TRY payments), Microsoft (account sign-in), Discord (webhooks you configure), Cloudflare (bot protection, if enabled).</p>
      <h2>Retention and deletion</h2><p>When you ask us to delete your account, your bots, macros and Microsoft session tokens are permanently deleted. Payment records may be kept where the law requires. Requests: ${mail}</p>
      <h2>Cookies</h2><p>We only use cookies required for your session and language preference.</p>`;
  } else {
    title = tr ? 'İade Politikası' : 'Refund Policy';
    content = tr ? html`
      <p>İlk satın alımdan veya yenilemeden sonraki <strong>14 gün</strong> içinde, gerekçe göstermeden tam iade talep edebilirsin.</p>
      <ul><li>Paddle ile yapılan ödemeler: iade Paddle üzerinden, ödeme yaptığın karta yapılır. Talebini ${mail} adresine veya Paddle makbuzundaki bağlantıya ilet.</li><li>Shopier ile yapılan ödemeler: iade Shopier üzerinden aynı ödeme yöntemine yapılır. Talebini ${mail} adresine ilet.</li><li>İade sonrası plan ücretsiz plana döner.</li><li>Kötüye kullanım nedeniyle kapatılan hesaplara iade yapılmaz.</li></ul>
      <p>Aboneliği iptal etmek iade anlamına gelmez; iptal sonrası dönem sonuna kadar kullanmaya devam edersin.</p>` : html`
      <p>You can request a full refund within <strong>14 days</strong> of your first purchase or of a renewal, no questions asked.</p>
      <ul><li>Paddle payments: refunded through Paddle to the card you paid with. Send your request to ${mail} or use the link in your Paddle receipt.</li><li>Shopier payments: refunded through Shopier to the same payment method. Send your request to ${mail}.</li><li>After a refund your account returns to the free plan.</li><li>Accounts closed for abuse are not eligible for refunds.</li></ul>
      <p>Cancelling a subscription is not a refund; after cancelling you keep access until the end of the period.</p>`;
  }
  const body = html`<article class="wrap narrow prose page-top"><h1>${title}</h1><p class="muted small">${tr ? 'Son güncelleme' : 'Last updated'}: ${updated}</p>${content}</article>`;
  return layout(ctx, { title, body });
}

function errorPage(ctx, status, message) {
  const body = html`<section class="wrap narrow page-top center">
    <p class="mono muted">${status}</p>
    <h1>${message}</h1>
    <p><a class="btn btn-outline" href="/">${ctx.t('common.back')}</a></p>
  </section>`;
  return layout(ctx, { title: String(status), body });
}

module.exports = { landing, pricingPage, pricingCards, docsPage, legalPage, errorPage, money };
