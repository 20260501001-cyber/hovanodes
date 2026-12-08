(function () {
  'use strict';
  var D = H.data;
  var t = H.t;
  var dlg = document.getElementById('dlg-pay');
  var shopierForm = document.getElementById('shopier-form');
  var current = { plan: null, period: 'monthly' };

  if (D.paddle && window.Paddle) {
    if (D.paddle.env === 'sandbox') window.Paddle.Environment.set('sandbox');
    window.Paddle.Initialize({
      token: D.paddle.token,
      eventCallback: function (ev) {
        if (ev && ev.name === 'checkout.completed') {
          setTimeout(function () { location.href = '/dashboard?paid=1'; }, 2500);
        }
      },
    });
  }

  function period() { return document.body.getAttribute('data-period') || 'monthly'; }

  function open(plan) {
    current.plan = plan;
    current.period = period();
    document.getElementById('pay-title').textContent = (D.names && D.names[plan]) || plan;
    document.getElementById('pay-period').textContent = current.period === 'yearly' ? t('pricing.yearly') : t('pricing.monthly');
    var usd = dlg.querySelector('[data-price="usd"]');
    var tr = dlg.querySelector('[data-price="try"]');
    if (usd && D.usdPrices[plan]) usd.textContent = D.usdPrices[plan][current.period];
    if (tr && D.tryPrices[plan]) tr.textContent = D.tryPrices[plan][current.period];
    var paddleBtn = dlg.querySelector('[data-provider="paddle"]');
    if (paddleBtn) paddleBtn.hidden = !(D.paddle && D.paddle.prices[plan] && D.paddle.prices[plan][current.period]);
    var shopierBtn = dlg.querySelector('[data-provider="shopier"]');
    if (shopierBtn) shopierBtn.hidden = !D.tryPrices[plan];
    shopierForm.hidden = true;
    dlg.showModal();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-buy]');
    if (b) { open(b.getAttribute('data-buy')); return; }
    var p = e.target.closest('[data-provider]');
    if (!p) return;
    var provider = p.getAttribute('data-provider');
    if (provider === 'paddle') {
      var priceId = D.paddle.prices[current.plan][current.period];
      dlg.close();
      window.Paddle.Checkout.open({
        items: [{ priceId: priceId, quantity: 1 }],
        customer: { email: D.email },
        customData: { user_id: String(D.userId) },
        settings: { displayMode: 'overlay', theme: 'dark', locale: D.lang === 'tr' ? 'tr' : 'en', successUrl: D.successUrl },
      });
    } else if (provider === 'shopier') {
      shopierForm.plan.value = current.plan;
      shopierForm.period.value = current.period;
      if (D.shopierMode === 'pat') {
        p.classList.add('is-busy');
        shopierForm.submit();
        return;
      }
      shopierForm.hidden = false;
      shopierForm.name.focus();
    }
  });

  if (D.preselect && document.querySelector('[data-buy="' + D.preselect + '"]')) open(D.preselect);
})();
