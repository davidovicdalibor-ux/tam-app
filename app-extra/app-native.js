// TAM Immobilien – Brücke zwischen Website-Code und Handy (nur in der App aktiv).
// Kümmert sich um: Google-Login im echten Browser, Bezahlen mit Stripe, Zurück-Taste (Android),
// externe Links (WhatsApp, Websites) und Statusleiste.
(function () {
  var Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
  var P = Cap.Plugins;
  var SCHEME = 'at.tamteam.app';
  var paying = false;

  document.documentElement.classList.add('app', 'app-' + Cap.getPlatform());

  window.TAM_APP = {
    platform: Cap.getPlatform(),
    loginRedirect: SCHEME + '://login',
    onLoginLink: null, // wird von backend-supabase.js gesetzt
    openExternal: function (url) { return P.Browser.open({ url: url }); },
    openPayment: function (url) { paying = true; return P.Browser.open({ url: url }); },
  };

  // Rückkehr von Google/Apple-Anmeldung: at.tamteam.app://login?code=…
  P.App.addListener('appUrlOpen', function (ev) {
    var url = ev && ev.url || '';
    if (url.indexOf(SCHEME + '://') !== 0) return;
    try { P.Browser.close(); } catch (e) { /* schon zu */ }
    var q = new URL(url.replace(SCHEME + '://', 'https://app/'));
    var code = q.searchParams.get('code');
    var go = function () { location.hash = 'konto'; location.reload(); };
    if (code && window.TAM_APP.onLoginLink) {
      window.TAM_APP.onLoginLink(code).then(go, function (e) { console.error(e); go(); });
    } else go();
  });

  // Nach dem Bezahlen (Browser geschlossen oder App wieder geöffnet) Daten neu laden,
  // damit die Freischaltung sofort sichtbar ist.
  var afterPay = function () { if (!paying) return; paying = false; setTimeout(function () { location.reload(); }, 400); };
  P.Browser.addListener('browserFinished', afterPay);
  P.App.addListener('resume', afterPay);

  // Android-Zurück-Taste: offene Fenster schließen, sonst eine Seite zurück, sonst App verlassen
  P.App.addListener('backButton', function (ev) {
    var open = document.querySelectorAll('.dlg.on');
    if (open.length) { var x = open[open.length - 1].querySelector('[data-close]'); if (x) x.click(); else open[open.length - 1].classList.remove('on'); return; }
    if (ev.canGoBack && location.hash && location.hash !== '#') history.back();
    else P.App.exitApp();
  });

  // Statusleiste (Uhr, Akku) passend zur Kopfzeile: helle Symbole auf Blau, dunkle auf Weiß
  var SB = Cap.Plugins.SystemBars;
  var lastStyle = '';
  var paintBar = function () {
    if (!SB) return;
    var top = document.querySelector('.top, body > header');
    var bg = top ? getComputedStyle(top).backgroundColor : 'rgb(255,255,255)';
    var m = bg.match(/\d+/g) || [255, 255, 255];
    var dark = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) < 150;
    var style = dark ? 'DARK' : 'LIGHT';
    if (style !== lastStyle) { lastStyle = style; SB.setStyle({ style: style }); }
  };
  window.addEventListener('hashchange', function () { setTimeout(paintBar, 60); });
  document.addEventListener('DOMContentLoaded', paintBar);
  setInterval(paintBar, 1500);

  // Links zu anderen Websites (WhatsApp, Stripe, Google …) im Browser öffnen statt in der App
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!/^https?:\/\//i.test(href)) return; // tel:, mailto:, #mieten, impressum.html bleiben normal
    if (new URL(href).host === location.host) return;
    e.preventDefault();
    // Instagram und WhatsApp direkt in deren App öffnen (falls installiert), alles andere im Browser-Fenster
    if (/(^|\.)(instagram\.com|wa\.me|whatsapp\.com)$/i.test(new URL(href).hostname)) location.href = href;
    else P.Browser.open({ url: href });
  }, true);
})();
