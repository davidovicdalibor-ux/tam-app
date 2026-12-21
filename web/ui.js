// TAM Immobilien – kleine Bedien-Hilfen: Höhe von Kopf und Hinweisleisten für das App-Layout, Cookie-Banner.
// Diese Datei ändert nichts an Daten, Anmeldung oder Bezahlung.
(() => {
  // Die Swipe-Ansicht füllt genau den Bildschirm. Dafür braucht sie die Höhe von Kopf und Demo-/Hinweisleiste.
  const hd = document.querySelector('header.top'), dt = document.getElementById('dtop');
  const set = () => {
    const de = document.documentElement.style;
    if (hd) de.setProperty('--hh', hd.offsetHeight + 'px');
    if (dt) de.setProperty('--dh', dt.offsetHeight + 'px');
  };
  set(); addEventListener('resize', set); addEventListener('load', set);
  if (dt && 'ResizeObserver' in window) new ResizeObserver(set).observe(dt);
})();

// ---------- Fenster (Details, Bezahlen, Anmelden) mit der Zurück-Taste schließen ----------
// Am Handy erwartet man: Zurück-Taste oder Wischgeste schließt das offene Fenster, statt die Seite zu verlassen.
(() => {
  const dlgs = [...document.querySelectorAll('.dlg')]; if (!dlgs.length) return;
  let wasOpen = false, viaBack = false;
  const anyOpen = () => dlgs.some((d) => d.classList.contains('on'));
  new MutationObserver(() => {
    const open = anyOpen();
    if (open && !wasOpen) { try { history.pushState({ tamDlg: 1 }, '', location.href); } catch { /* egal */ } }
    if (!open && wasOpen && !viaBack && history.state?.tamDlg) history.back();
    viaBack = false; wasOpen = open;
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  addEventListener('popstate', () => {
    if (anyOpen()) { viaBack = true; dlgs.forEach((d) => d.classList.remove('on')); }
  });
})();

// ---------- Cookie-Banner ----------
// Speichert die Wahl im Browser (localStorage "tam-consent"). Notwendiges (Anmeldung, Bezahlung, Traumimmobilien) ist immer erlaubt.
// Für spätere Statistik: window.TAM_CONSENT.statistik prüfen oder auf das Ereignis "tam:consent" hören.
(() => {
  const KEY = 'tam-consent', VER = 1;
  const box = document.getElementById('cookie'); if (!box) return;
  const read = () => { try { const c = JSON.parse(localStorage.getItem(KEY)); return c && c.v === VER ? c : null; } catch { return null; } };
  const apply = (c) => { window.TAM_CONSENT = c; document.dispatchEvent(new CustomEvent('tam:consent', { detail: c })); };
  const save = (stat) => {
    const c = { v: VER, notwendig: true, statistik: !!stat, zeit: new Date().toISOString() };
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* privates Fenster: dann nur für diesen Besuch */ }
    apply(c); box.hidden = true;
  };
  const opts = document.getElementById('ckOpts'), all = document.getElementById('ckAll'), stat = document.getElementById('ckStat');
  const open = (withOpts) => {
    const c = read();
    stat.checked = !!c?.statistik;
    opts.hidden = !withOpts; all.textContent = withOpts ? 'Auswahl speichern' : 'Alle akzeptieren';
    box.hidden = false;
  };
  all.onclick = () => save(opts.hidden ? true : stat.checked);
  document.getElementById('ckNo').onclick = () => save(false);
  document.getElementById('ckMore').onclick = () => open(opts.hidden);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-cookie]')) open(true); });
  const c = read();
  // Beim allerersten Besuch zuerst die Begrüßung zeigen, das Cookie-Fenster kommt danach (Ereignis "tam:hello-done")
  if (c) apply(c);
  else if (document.getElementById('hello') && !(() => { try { return localStorage.getItem('tam-hello'); } catch { return 1; } })()) document.addEventListener('tam:hello-done', () => open(false), { once: true });
  else open(false);
})();
