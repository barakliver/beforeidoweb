// Behaviour measurement. Microsoft Clarity records mouse movement, clicks and
// scrolling as replays and heatmaps; the events below say what a visitor did.
//
// Nothing is loaded until the visitor presses "אישור הכל". A refusal, or no
// answer, loads nothing at all. No name, phone or address is ever read here:
// the checkout form is masked in the recording by data-clarity-mask, and the
// only checkout values this file looks at are the step number and whether the
// choice was pickup or delivery.
//
// This file is written without backslashes or template-literal syntax so the
// builders can paste it into a page verbatim.
(function () {
  var CLARITY_ID = 'yt584f3usz';
  if (!CLARITY_ID) return;

  var loaded = false, done = {}, tags = {}, ticks = 0;

  function granted() {
    try {
      var raw = localStorage.getItem('bid-cookie-consent');
      return !!raw && JSON.parse(raw).value === 'all';
    } catch (e) { return false; }
  }
  function live() { return loaded && typeof window.clarity === 'function' && granted(); }

  function ev(name) { if (live()) { try { window.clarity('event', name); } catch (e) {} return true; } return false; }
  function once(name) { if (!done[name] && ev(name)) done[name] = true; }
  function tag(key, value) {
    if (!live() || !value || tags[key] === value) return;
    tags[key] = value;
    try { window.clarity('set', key, value); } catch (e) {}
  }

  function load() {
    if (loaded) return;
    loaded = true;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CLARITY_ID);
    tag('page', location.pathname);
    tag('device', innerWidth <= 480 ? 'phone' : innerWidth <= 1024 ? 'tablet' : 'desktop');
  }

  function where(a) {
    if (a.closest('#bid-offer')) return 'popup';
    if (a.closest('#bid-ticker')) return 'ticker';
    if (a.closest('#bid-countdown')) return 'countdown';
    if (a.closest('.bid-float')) return 'float';
    if (a.closest('#bid-header')) return 'header';
    if (a.closest('footer, #bid-footer')) return 'footer';
    return 'page';
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var a = t.closest('a[href]');
    if (a) {
      var h = a.getAttribute('href') || '';
      if (h.indexOf('/checkout') === 0) ev('cta_' + where(a));
      else if (h.indexOf('pay.grow.link') > -1) ev('checkout_pay_click');
      else if (h.indexOf('tel:') === 0) ev('call_click');
      else if (h.indexOf('wa.me') > -1) ev('whatsapp_share_click');
      else if (h.indexOf('instagram.com') > -1) ev('instagram_click');
      else if (h.indexOf('/blog') === 0) ev('blog_link_click');
      else if (h.indexOf('http') === 0 && a.hostname !== location.hostname) ev('outbound_click');
    }

    var card = t.closest('#bid-try [role="button"]');
    if (card) {
      var cards = document.querySelectorAll('#bid-try [role="button"]');
      ev('card_flip_' + (Array.prototype.indexOf.call(cards, card) + 1));
    }

    var q = t.closest('#bid-faq-section summary');
    if (q) {
      ev('faq_open');
      tag('last_faq', (q.textContent || '').trim().slice(0, 60));
    }

    if (t.closest('[data-of-close]')) ev('popup_closed');
  }, true);

  var SECTIONS = {
    'bid-countdown': 'saw_countdown',
    'bid-where': 'saw_where',
    'bid-try': 'saw_cards',
    'bid-box': 'saw_box',
    'bid-barak': 'saw_story',
    'bid-faq-section': 'saw_faq',
    'bid-footer': 'saw_footer'
  };

  function look() {
    if (!live()) return;
    ticks++;

    if (document.visibilityState === 'visible') {
      var secs = Math.round(ticks * 0.8);
      if (secs >= 30) once('time_30s');
      if (secs >= 60) once('time_60s');
      if (secs >= 120) once('time_120s');
      if (secs >= 300) once('time_300s');
    }

    var max = document.documentElement.scrollHeight - innerHeight;
    if (max > 0) {
      var pct = (scrollY / max) * 100;
      if (pct >= 25) once('scroll_25');
      if (pct >= 50) once('scroll_50');
      if (pct >= 75) once('scroll_75');
      if (pct >= 95) once('scroll_end');
    }

    for (var id in SECTIONS) {
      if (done[SECTIONS[id]]) continue;
      var el = document.getElementById(id);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      if (r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.2) once(SECTIONS[id]);
    }

    var o = document.getElementById('bid-offer');
    if (o && !o.hidden && o.classList.contains('is-open')) once('popup_shown');

    var c = window.__bidCheckout;
    if (c && c.step) {
      once('checkout_step_' + c.step);
      if (c.s && c.s.method) tag('delivery', c.s.method);
    }
  }

  setInterval(function () {
    if (granted()) { done.revoked = false; if (!loaded) load(); }
    if (loaded && !granted() && !done.revoked) {
      done.revoked = true;
      try { window.clarity('consent', false); } catch (e) {}
    }
    look();
  }, 800);
})();
