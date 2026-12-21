// TAM Immobilien – Oberfläche. Die Daten kommen aus backend-demo.js (Demo) oder backend-supabase.js (Live).
// Swipe-Version: Karten wischen, Doppeltipp = Traumimmobilie, Filter oben. Regeln ohne Bildschirm liegen in tam-logik.js (auch für die App).
import { KATEGORIEN, katName, filtern, filterAnzahl, preisBereich, histogramm, wagenNeu, empfehlung } from './tam-logik.js';
const C = window.TAM_CONFIG || {};
const LIVE = C.modus === 'live' && !!C.supabaseUrl && !!C.supabaseKey;

let api;
// Pässe: kein Abo, enden automatisch. Preise kommen aus den Einstellungen (Admin).
const PLANS = { tag: ['Tagespass', 1, '1 Tag'], woche: ['Wochenpass', 7, '7 Tage'], monat: ['Monatspass', 30, '30 Tage'] };
let S = { settings: { feeRent: 0.99, feeBuy: 0.99, passes: { tag: 2.9, woche: 4.9, monat: 9.9 }, approve: true, freeUnlock: false }, me: null, listings: [], unlocks: [], messages: [], users: [], agents: [] };

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PHOTO = /^https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/fotos\/[\w\-./%]+$/i;
const src = (v) => esc(/^(img\/[\w-]+\.jpg|data:image\/(jpeg|png|webp);base64,[\w+/=]+)$/.test(v) || PHOTO.test(v) ? v : 'img/signet.png');
const eur = (n, d) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR', minimumFractionDigits: d ?? (n % 1 ? 2 : 0), maximumFractionDigits: 2 }).format(n);
const dt = (v) => new Date(v).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dd = (v) => new Date(v).toLocaleDateString('de-AT');
const untilTxt = (ms) => new Date(ms).toLocaleString('de-AT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const me = () => S.me;
const isAdmin = () => S.me?.role === 'admin';
const fee = (l) => (l.type === 'kauf' ? S.settings.feeBuy : S.settings.feeRent);
const passOf = (u) => u && S.unlocks.filter((k) => k.user === u.id && k.pass && k.until > Date.now()).sort((a, b) => b.until - a.until)[0];
const pp = (k) => +(S.settings.passes?.[k] ?? { tag: 2.9, woche: 4.9, monat: 9.9 }[k]);
const ktitle = (k) => (k.pass ? `${k.title || 'Pass'}, alle Immobilien` : k.title || 'gelöscht');
const userName = (id) => (S.users.find((u) => u.id === id) || (S.me?.id === id ? S.me : null) || { name: '–' }).name;
const first = (n) => String(n || '').split(' ')[0];
const ROLE = { seeker: 'Suchende/r', owner: 'Anbieter/in', admin: 'Administrator' };
const STAT = { aktiv: 'Online', pruefung: 'In Prüfung', abgelehnt: 'Abgelehnt' };
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => (e.style.display = 'none'), 3600); };
const byId = (id) => S.listings.find((x) => x.id === id);
const active = () => S.listings.filter((l) => l.status === 'aktiv');
const placeTitle = (l) => katName(l.kategorie) + (l.type === 'kauf' ? ' zum Kauf' : ' zur Miete') + ' in ' + l.ort;
let admTab = 'inserate', editId = null;

// Führt eine Aktion aus, zeigt Fehler als Hinweis und lädt danach die Daten neu.
async function run(fn, ok, btn) {
  if (btn) btn.disabled = true;
  try { const r = await fn(); await refresh(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); return r; }
  catch (e) { console.error(e); toast(e.message || 'Das hat nicht geklappt.'); return undefined; }
  finally { if (btn) btn.disabled = false; }
}
let loading = null;
async function refresh() {
  loading = loading || api.load().then((d) => { S = d; renderAll(); }).finally(() => { loading = null; });
  return loading;
}

// ---------- Bilder und Video: klein, schnell, fürs Handy passend ----------
// Beispielbilder gibt es als WebP in 800 px (Handy, Karten) und 1400 px (groß).
// Hochgeladene Fotos liegen als 1600 px und als 800-px-Vorschau (…-800.jpg) in Supabase.
function pic(v, big) {
  const m = /^img\/([\w-]+)\.jpg$/.exec(v);
  if (m) return big ? `src="img/${m[1]}.webp" srcset="img/${m[1]}-800.webp 800w, img/${m[1]}.webp 1400w" sizes="(max-width:900px) 100vw, 900px"` : `src="img/${m[1]}-800.webp"`;
  if (PHOTO.test(v) && !big) return `src="${esc(v.replace(/\.jpg$/, '-800.jpg'))}"`;
  return `src="${src(v)}"`;
}
// ---------- Swipe-Stapel: Karten wischen, Doppeltipp = Traumimmobilie ----------
const ICON = {
  bed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18V8M3 14h18v4M21 18v-4a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="11" r="1.6"/></svg>',
  area: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  cartFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  cartBig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
};
const num = (n) => String(n).replace('.', ',');
const isNew = (l) => Date.now() - Date.parse(l.created) < 3 * 864e5;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privates Fenster: nur für diesen Besuch */ } },
};
// Filter: Miete/Kauf kommt aus der Leiste unten (#mieten / #kaufen), der Rest aus dem Filter-Fenster
const F = { type: 'miete', kat: '', ort: '', min: 0, max: 0, zimmer: 0 };
const wagen = wagenNeu(store.get('tam-wagen') || []);
const saveWagen = () => store.set('tam-wagen', wagen.ids());
let deck = [], pos = 0, view = 'karten', busy = false, lastTap = 0, tapTimer = null;
const fotoIdx = {};

// Bilder: auf der großen Karte das scharfe Foto, sonst die kleine Vorschau
function deckUrl(v) {
  const m = /^img\/([\w-]+)\.jpg$/.exec(v);
  if (m) return `img/${m[1]}.webp`;
  return PHOTO.test(v) ? v : 'img/signet.png';
}
const deckPic = (v) => `src="${esc(deckUrl(v))}"`;

function hotFacts(l) {
  return [
    l.zimmer != null ? `<span>${ICON.bed}${esc(num(l.zimmer))} ${l.kategorie === 'buero' ? 'Räume' : 'Zi.'}</span>` : '',
    l.m2 != null ? `<span>${ICON.area}${esc(num(l.m2))} m²</span>` : '',
    `<span>${ICON.pin}${esc(l.plz)} ${esc(l.ort)}</span>`,
  ].join('');
}
const hotText = (l) => [l.zimmer != null ? num(l.zimmer) + (l.kategorie === 'buero' ? ' Räume' : ' Zimmer') : '', l.m2 != null ? num(l.m2) + ' m²' : ''].filter(Boolean).join(' · ');

// Erklär-Karten, die zwischen den Immobilien mitgewischt werden
function deckTips(t) {
  const f = eur(t === 'kauf' ? S.settings.feeBuy : S.settings.feeRent, 2);
  return [
    `<div class="sc tipc"><span class="big">0 %</span><h3>Provision. Für alle.</h3><p>Kein Makler, keine Provision. Weder für dich noch für den Eigentümer. Du schaltest nur frei, was dich wirklich interessiert: ${f} einmalig.</p><span class="hint">Wisch einfach weiter</span></div>`,
    `<div class="sc tipc alt"><h3>Traumwohnung-Alarm</h3><p>Sag uns, wonach du suchst. Sobald genau so eine Immobilie online geht, bekommst du sofort eine E-Mail. Gratis.</p><button class="btn" data-agent="">Alarm einschalten</button><span class="hint">Oder wisch einfach weiter</span></div>`,
    `<div class="sc tipc"><span class="big">${eur(pp('tag'), 2)}</span><h3>Alles freischalten mit dem Tagespass</h3><p>Ab drei Favoriten ist der Tagespass günstiger. Wochenpass ${eur(pp('woche'), 2)}, Monatspass ${eur(pp('monat'), 2)}. Kein Abo, endet automatisch.</p><a class="btn" href="#wagen">Zu deinen Traumimmobilien</a></div>`,
    `<div class="sc tipc alt"><h3>Direkt zum Eigentümer</h3><p>Du schreibst der Person, der die Immobilie gehört. Keine Warteschleife, kein Makler dazwischen.</p><span class="hint">Wisch weiter</span></div>`,
    t === 'kauf'
      ? `<div class="sc tipc"><span class="big">18.000 €</span><h3>So viel kostet ein Makler bei 500.000 € Kaufpreis</h3><p>Bei TAM zahlst du ${f}. Den Vertrag schließt ihr direkt miteinander.</p></div>`
      : `<div class="sc tipc"><h3>Nur echte Interessenten</h3><p>Eigentümer bekommen nur Anfragen von Menschen, die wirklich wollen. Darum antworten sie schneller.</p></div>`,
  ];
}

function buildDeck(keepId) {
  const list = filtern(S.listings, F), T = deckTips(F.type || 'miete');
  deck = []; let ti = 0;
  list.forEach((l, n) => { deck.push({ k: 'l', id: l.id }); if (n % 5 === 2 && ti < T.length) deck.push({ k: 't', html: T[ti++] }); });
  deck.push({ k: 'end' });
  if (keepId) { const i = deck.findIndex((d) => d.id === keepId); pos = i >= 0 ? i : Math.min(pos, deck.length - 1); } else pos = 0;
}

function cardHtml(d, cls) {
  if (d.k === 't') return d.html.replace('class="sc ', `class="sc ${cls} `);
  if (d.k === 'end') {
    const n = filtern(S.listings, F).length, w = wagen.anzahl();
    return `<div class="sc endc ${cls}"><h3>${n ? 'Das war alles für diese Suche' : 'Keine Treffer'}</h3><p class="note">${n ? `Du hast alle ${n} Immobilien gesehen.` : 'Lockere die Filter oder schalte den Traumwohnung-Alarm ein.'}</p>${w ? `<a class="btn sig" href="#wagen">Zu deinen Traumimmobilien (${w})</a>` : ''}${n ? '<button class="btn ghost" data-act="restart">Nochmal von vorne</button>' : ''}<button class="btn ghost" data-act="filter">Filter ändern</button><button class="btn ghost" data-agent="">Traumwohnung-Alarm einschalten</button></div>`;
  }
  const l = byId(d.id); if (!l) return '';
  const i = Math.min(fotoIdx[l.id] || 0, l.img.length - 1), o = l.unlocked;
  return `<article class="sc ${cls}" data-id="${esc(l.id)}" aria-label="${esc(placeTitle(l))}, ${esc(eur(l.price))}">
   <img class="ph1" ${deckPic(l.img[i])} alt="${esc(o ? l.title : placeTitle(l))}" draggable="false" decoding="async">
   ${l.img.length > 1 ? `<div class="bars">${l.img.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>` : ''}
   <div class="tags"><span class="pf">provisionsfrei</span><span>${esc(katName(l.kategorie))}</span>${isNew(l) ? '<span class="nw">Neu</span>' : ''}${wagen.hat(l.id) ? '<span class="inw">♥ Traumimmobilie</span>' : ''}</div>
   <div class="stamp like">♥ Traum</div><div class="stamp nope">Weiter</div>
   <div class="hot" data-hot><div class="ey">${esc(katName(l.kategorie))} · ${l.type === 'kauf' ? 'Kauf' : 'Miete'} · provisionsfrei${isNew(l) ? ' · <b>Neu</b>' : ''}</div><div class="p">${eur(l.price)}${l.type === 'miete' ? ' <small>/ Monat</small>' : ''}</div>
    <div class="f">${hotFacts(l)}</div>
    <div class="k">${o ? `${ICON.ok}<span>Freigeschaltet: Adresse und Kontakt ansehen</span>` : `${ICON.lock}<span>Adresse und Kontakt: <b>${eur(fee(l), 2)}</b> einmalig</span>`}<span class="up">Details ${ICON.up}</span></div></div>
  </article>`;
}

function renderDeck() {
  const el = $('#deck'); if (!el) return;
  const r = view === 'raster';
  $('#raster').hidden = !r; el.hidden = r; $('#actsW').hidden = r;
  $('#vMode').setAttribute('aria-label', r ? 'Als Karten anzeigen' : 'Als Raster anzeigen');
  $('#vMode').innerHTML = r ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="3"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
  if (r) { const a = filtern(S.listings, F); $('#list').innerHTML = a.length ? withTips(a, F.type || 'miete') : '<div class="empty">Keine Immobilien gefunden. Filter lockern?</div>'; return; }
  const a = deck[pos], b = deck[pos + 1];
  el.innerHTML = (b ? cardHtml(b, 'back') : '') + (a ? cardHtml(a, 'top') : '');
  const top = el.querySelector('.sc.top'); if (top) bindCard(top);
  // Nächste Fotos schon vorladen, damit das Wischen flüssig bleibt
  deck.slice(pos + 1, pos + 4).filter((d) => d.k === 'l').map((d) => byId(d.id)).filter(Boolean).forEach((l) => { const im = new Image(); im.src = deckUrl(l.img[0]); });
  const isL = a?.k === 'l';
  document.querySelector('[data-act=undo]').disabled = pos === 0;
  document.querySelector('[data-act=like]').disabled = !isL;
  document.querySelector('[data-act=info]').disabled = !isL;
  document.querySelectorAll('[data-act=nope]').forEach((b) => (b.disabled = !a || a.k === 'end'));
  if (isL) coach();
}

// Beim ersten Mal: animierte Erklärung über der ersten Karte (links = weiter, rechts = merken)
function coach() {
  if (store.get('tam-coach') || $('#deck .coach')) return;
  if (!store.get('tam-hello') && $('#hello')) { document.addEventListener('tam:hello-done', () => setTimeout(coach, 400), { once: true }); return; }
  const top = $('#deck .sc.top'); if (!top) return;
  const el = document.createElement('div');
  el.className = 'coach'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'So funktioniert das Wischen');
  el.innerHTML = `<div class="cl"><span class="ar">←</span><b>Nicht interessant</b><small>nach links wischen</small></div>
   <div class="cr"><span class="ar">→</span><b>Zu deinen Traumimmobilien</b><small>nach rechts wischen</small></div>
   <div class="cdemo" aria-hidden="true"><span class="cmini"><i></i></span><svg class="hand" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5c0 3.6-2.4 6.5-6 6.5-2.6 0-4-1.3-5.4-3.3L4.2 14a1.5 1.5 0 0 1 2.3-1.9L9 14.5"/></svg></div>
   <p class="ctip">Tippen = Details · Doppeltipp = merken</p>
   <button type="button" class="btn sig">Verstanden, los geht's</button>`;
  top.appendChild(el);
  const done = () => { store.set('tam-coach', 1); el.remove(); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); done(); });
  el.addEventListener('click', (e) => e.stopPropagation());
  setTimeout(() => { if (el.isConnected) done(); }, 15000);
}

// Wischen, Tippen, Doppeltippen auf der obersten Karte
function bindCard(c) {
  let sx = 0, sy = 0, dx = 0, dy = 0, t0 = 0, down = false;
  const back = c.parentNode.querySelector('.sc.back'), lk = c.querySelector('.stamp.like'), np = c.querySelector('.stamp.nope');
  const reset = () => {
    c.classList.add('anim'); c.style.transform = '';
    if (lk) lk.style.opacity = 0; if (np) np.style.opacity = 0;
    if (back) { back.classList.add('anim'); back.style.opacity = ''; }
  };
  c.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || busy || e.target.closest('button,a,input,select')) return;
    down = true; sx = e.clientX; sy = e.clientY; dx = dy = 0; t0 = performance.now();
    try { c.setPointerCapture(e.pointerId); } catch { /* alte Browser */ }
    c.classList.remove('anim'); if (back) back.classList.remove('anim');
  });
  c.addEventListener('pointermove', (e) => {
    if (!down) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    c.style.transform = `translate(${dx}px, ${Math.min(dy, 0) * 0.5 + Math.max(dy, 0) * 0.2}px) rotate(${dx / 20}deg)`;
    if (lk) lk.style.opacity = Math.max(0, Math.min(1, dx / 90));
    if (np) np.style.opacity = Math.max(0, Math.min(1, -dx / 90));
    if (back) { back.style.opacity = Math.min(1, Math.abs(dx) / 40); }
  });
  const end = (e) => {
    if (!down) return; down = false;
    const v = Math.abs(dx) / Math.max(performance.now() - t0, 1);
    if (Math.abs(dx) > 110 || (Math.abs(dx) > 45 && v > 0.55)) { swipe(dx > 0 ? 'like' : 'nope'); return; }
    if (dy < -90 && Math.abs(dx) < 70) { reset(); act('info'); return; }
    reset();
    if (e.type === 'pointerup' && Math.abs(dx) < 10 && Math.abs(dy) < 10) tap(c, e);
  };
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
  c.addEventListener('dblclick', (e) => e.preventDefault());
}
function tap(c, e) {
  const id = c.dataset.id; if (!id) return;
  const now = Date.now();
  if (now - lastTap < 330) { clearTimeout(tapTimer); lastTap = 0; addToCart(id); return; } // Doppeltipp
  lastTap = now;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
  const hot = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-hot]');
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => { if (hot) openDet(id); else photo(id, x < 0.4 ? -1 : 1); }, 300);
}
// Fotos einer Karte durchtippen (links = zurück, rechts = weiter)
function photo(id, d) {
  const l = byId(id); if (!l || l.img.length < 2) return;
  const n = l.img.length, i = ((fotoIdx[id] || 0) + d + n) % n; fotoIdx[id] = i;
  const c = $('#deck .sc.top'); if (!c || c.dataset.id !== id) return;
  c.querySelector('.ph1').src = deckUrl(l.img[i]);
  c.querySelectorAll('.bars i').forEach((b, k) => b.classList.toggle('on', k === i));
}
function swipe(dir) {
  const d = deck[pos], c = $('#deck .sc.top');
  if (!d || d.k === 'end' || busy) return;
  busy = true;
  store.set('tam-coach', 1);
  if (dir === 'like' && d.k === 'l') addToCart(d.id, true);
  if (c) {
    const w = Math.max(innerWidth, 600), s = c.querySelector(dir === 'like' ? '.stamp.like' : '.stamp.nope');
    if (s) s.style.opacity = 1;
    c.classList.add('anim');
    c.style.transform = `translate(${dir === 'like' ? w : -w}px, 40px) rotate(${dir === 'like' ? 24 : -24}deg)`;
    c.style.opacity = 0;
    const b = $('#deck .sc.back'); if (b) { b.classList.add('anim'); b.style.opacity = 1; }
  }
  setTimeout(() => { pos++; busy = false; renderDeck(); }, c ? 240 : 0);
}
function act(a) {
  const d = deck[pos];
  if (a === 'undo') { if (pos > 0 && !busy) { pos--; renderDeck(); } }
  else if (a === 'nope' || a === 'like') swipe(a);
  else if (a === 'info') { if (d?.k === 'l') openDet(d.id); }
  else if (a === 'restart') { pos = 0; renderDeck(); }
  else if (a === 'filter') openFilter();
}

// ---------- Traumimmobilien (Merkliste) ----------
function badges(bump) {
  const n = wagen.anzahl();
  document.querySelectorAll('[data-wagen]').forEach((b) => {
    b.textContent = n || ''; b.dataset.n = n;
    if (bump) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  });
}
function addToCart(id, swiped) {
  const neu = wagen.rein(id); saveWagen(); badges(neu);
  const c = $('#deck .sc.top');
  if (c && c.dataset.id === id && !swiped) {
    c.insertAdjacentHTML('beforeend', `<div class="burst">${ICON.cartFill}</div>`);
    setTimeout(() => c.querySelector('.burst')?.remove(), 850);
    const t = c.querySelector('.tags'); if (t && !t.querySelector('.inw')) t.insertAdjacentHTML('beforeend', '<span class="inw">♥ Traumimmobilie</span>');
  }
  if (neu && !store.get('tam-wagen-tipp')) { store.set('tam-wagen-tipp', 1); toast('Als Traumimmobilie gemerkt! Unter ♥ schaltest du Adresse und Kontakt frei.'); }
  else if (!neu && !swiped) toast('Ist schon bei deinen Traumimmobilien.');
  renderWagen();
}
function removeFromCart(id) { wagen.raus(id); saveWagen(); badges(); renderWagen(); if (view === 'raster') renderDeck(); }

function wagenHtml(side) {
  const items = wagen.ids().map(byId).filter(Boolean), u = me(), pass = passOf(u);
  const offen = items.filter((l) => !l.unlocked), r = empfehlung(offen, fee, S.settings.passes || { tag: pp('tag') });
  const head = `<div class="ch"><div><h2>${side ? 'Traumimmobilien' : 'Meine Traumimmobilien'}</h2><p class="note" style="margin:4px 0 0">${items.length ? `${items.length} gemerkt${offen.length ? ` · ${offen.length} noch gesperrt` : ' · alles freigeschaltet'}` : 'Noch leer'}</p></div>${items.length && !side ? `<a class="btn sm ghost" href="#${F.type === 'kauf' ? 'kaufen' : 'mieten'}">Weiter wischen</a>` : ''}</div>`;
  if (!items.length) {
    return `<div class="cart">${head}<div class="cempty">${ICON.cartBig}<b style="color:var(--ink)">Noch keine Traumimmobilie</b><span>Doppeltipp auf ein Foto, nach rechts wischen oder das Herz merkt die Immobilie hier vor. Hier siehst du dann alles auf einen Blick und schaltest frei, was dir gefällt.</span>${side ? '' : '<a class="btn" href="#mieten">Wohnungen ansehen</a>'}</div>${pass ? '' : passesHtml(r)}</div>`;
  }
  let reco = '';
  if (pass) reco = `<div class="passon">${ICON.ok} ${esc(pass.title || 'Pass')} aktiv bis ${esc(untilTxt(pass.until))}: alles ist freigeschaltet.</div>`;
  else if (r.tipp === 'tag') reco = `<div class="reco"><div><h3>Tipp: Tagespass statt einzeln</h3><p>${offen.length} × einzeln ${eur(r.einzeln, 2)}, Tagespass ${eur(pp('tag'), 2)} für alle.${r.sparen > 0 ? ` Du sparst ${eur(r.sparen, 2)}.` : ''}</p></div><button class="btn sm ghost" data-pass="tag">Tagespass</button></div>`;
  else if (offen.length) reco = `<div class="reco"><div><h3>${offen.length === 1 ? '1 Immobilie freischalten' : offen.length + ' Immobilien freischalten'}</h3><p>Einzeln ${offen.length === 1 ? 'um' : 'zusammen'} ${eur(r.einzeln, 2)}. Ab ${Math.max(2, Math.ceil(pp('tag') / Math.max(0.01, fee(offen[0]))))} Favoriten ist der Tagespass günstiger.</p></div></div>`;
  const rows = items.map((l) => {
    const o = l.unlocked, id = esc(l.id);
    return `<div class="ci"><div class="im" data-open="${id}" role="button" tabindex="0" aria-label="Details ansehen"><img loading="lazy" decoding="async" ${pic(l.img[0])} alt=""></div><div class="tx"><div class="pr">${eur(l.price)}${l.type === 'miete' ? ' <small>/ Monat</small>' : ''}</div><div class="fx">${esc(katName(l.kategorie))}${hotText(l) ? ' · ' + esc(hotText(l)) : ''}</div><div class="fx">${o && l.adresse ? esc(l.adresse) + ', ' : ''}${esc(l.plz)} ${esc(l.ort)}</div><div class="ac">${o ? `<span class="ok">${ICON.ok}Freigeschaltet</span><button class="btn sm ghost" data-open="${id}">Kontakt ansehen</button>` : `<button class="btn sm sig" data-pay="${id}">${eur(fee(l), 2)} freischalten</button><button class="btn sm ghost" data-open="${id}">Details</button>`}</div></div><button class="rm" data-unlike="${id}" aria-label="Von den Traumimmobilien entfernen">×</button></div>`;
  }).join('');
  return `<div class="cart">${head}${reco}<div class="citems">${rows}</div>${pass ? '' : passesHtml(r)}${side ? '' : '<p class="note">Deine Traumimmobilien werden auf diesem Gerät gespeichert. Freigeschaltete Immobilien findest du immer auch unter „Konto“.</p>'}</div>`;
}
function passesHtml(r) {
  const one = eur(S.settings.feeRent, 2) + (S.settings.feeBuy !== S.settings.feeRent ? ` (Kauf ${eur(S.settings.feeBuy, 2)})` : '');
  return `<div><h3 style="font-size:17px;margin:6px 0 10px">So schaltest du frei, kein Abo</h3><div class="passes"><div class="one"><span>Einzeln</span><b>${one}</b><span>pro Immobilie, dauerhaft. Knopf „freischalten“ bei jeder Traumimmobilie.</span></div>${Object.entries(PLANS).map(([k, [n, , d]]) => `<button type="button" class="${r?.tipp === 'tag' && k === 'tag' ? 'best' : ''}" data-pass="${k}"><span>${n}</span><b>${eur(pp(k), 2)}</b><span>${d} alle Immobilien</span></button>`).join('')}</div><p class="note" style="margin-top:8px">Jeder Pass endet automatisch. </p>${payLogos()}</div>`;
}
function renderWagen() {
  if (S.listings.length) { wagen.aufraeumen(S.listings.map((l) => l.id)); saveWagen(); }
  const w = $('#wagen'), s = $('#cartSide');
  if (w) w.innerHTML = wagenHtml(false);
  if (s) s.innerHTML = wagenHtml(true);
  badges();
}

// ---------- Filter oben ----------
function openFilter() { $('#fbox').classList.add('open'); $('#fdim').classList.add('on'); }
function closeFilter() { $('#fbox').classList.remove('open'); $('#fdim').classList.remove('on'); }
const short = (n) => (n >= 1e6 ? num(Math.round(n / 1e5) / 10) + ' Mio. €' : n >= 1e4 ? Math.round(n / 1e3) + ' Tsd. €' : eur(n));
function priceLabel() {
  if (!F.min && !F.max) return '';
  if (F.min && F.max) return short(F.min) + ' bis ' + short(F.max);
  return F.max ? 'bis ' + short(F.max) : 'ab ' + short(F.min);
}
function syncFilterUI() {
  const B = preisBereich(S.listings, F.type), mn = $('#pMin'), mx = $('#pMax');
  [mn, mx].forEach((i) => { i.min = B.min; i.max = B.max; i.step = B.step; });
  mn.value = F.min || 0; mx.value = F.max || B.max;
  const lo = (+mn.value - B.min) / (B.max - B.min) * 100, hi = (+mx.value - B.min) / (B.max - B.min) * 100;
  $('#pFill').style.left = lo + '%'; $('#pFill').style.right = (100 - hi) + '%';
  $('#pTitle').textContent = F.type === 'kauf' ? 'Kaufpreis' : F.type === 'miete' ? 'Miete pro Monat' : 'Preis';
  $('#pLbl').textContent = priceLabel() || 'egal';
  const H = histogramm(S.listings, F.type, B), w = (B.max - B.min) / H.length;
  $('#hist').innerHTML = H.map((h, i) => { const a = B.min + i * w, inR = a + w > +mn.value && a < +mx.value; return `<i class="${inR ? 'in' : ''}" style="height:${Math.max(6, h * 100)}%"></i>`; }).join('');
  $('#fTyp').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === F.type));
  $('#fKat').querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === F.kat));
  $('#fZi').querySelectorAll('[data-z]').forEach((b) => b.classList.toggle('on', +b.dataset.z === F.zimmer));
  ['#fOrt', '#qOrt'].forEach((s) => { const i = $(s); if (i !== document.activeElement && i.value !== F.ort) i.value = F.ort; });
  const n = filtern(S.listings, F).length;
  $('#fGo').textContent = n === 1 ? '1 Treffer ansehen' : n + ' Treffer ansehen';
  $('#fCnt').textContent = filterAnzahl(F) || '';
  const pl = priceLabel();
  $('#qChips').innerHTML = [['', 'Alle'], ...Object.entries(KATEGORIEN)].map(([k, v]) => `<button type="button" class="chip ${F.kat === k ? 'on' : ''}" data-k="${k}">${v}</button>`).join('')
    + `<button type="button" class="chip ${pl ? 'val' : ''}" data-fopen>${pl || 'Preis'}</button><button type="button" class="chip ${F.zimmer ? 'val' : ''}" data-fopen>${F.zimmer ? F.zimmer + '+ Zimmer' : 'Zimmer'}</button><span class="hits">${n === 1 ? '1 Treffer' : n + ' Treffer'}</span>`;
}
let fT = null;
function onFilter(now) {
  syncFilterUI();
  clearTimeout(fT);
  fT = setTimeout(() => { buildDeck(); renderDeck(); }, now ? 0 : 140);
}
function renderPrices() {
  const r = eur(S.settings.feeRent, 2), k = eur(S.settings.feeBuy, 2);
  document.querySelectorAll('.feeR').forEach((e) => (e.textContent = r));
  document.querySelectorAll('.feeK').forEach((e) => (e.textContent = k));
  const kw = $('#feeKw'); if (kw) kw.hidden = S.settings.feeRent === S.settings.feeBuy;
  Object.keys(PLANS).forEach((p) => document.querySelectorAll('.pass-' + p).forEach((e) => (e.textContent = eur(pp(p), 2))));
  const cr = $('#cmpR'), ck = $('#cmpK');
  if (cr) cr.textContent = r + ' je Wohnung';
  if (ck) ck.textContent = k + ' je Objekt';
}

// ---------- Raster-Karten (Konto, Raster-Ansicht) ----------
function card(l) {
  const o = l.unlocked, w = wagen.hat(l.id);
  return `<button class="card" data-open="${esc(l.id)}"><div class="ph"><img loading="lazy" decoding="async" width="800" height="600" ${pic(l.img[0])} alt="${esc(o ? l.title : placeTitle(l))}"><span class="tag ${l.type}">${esc(katName(l.kategorie))} · ${l.type === 'kauf' ? 'Kauf' : 'Miete'}</span><span class="tag pf">provisionsfrei</span><span class="heart ${w ? 'on' : ''}" data-like="${esc(l.id)}" role="button" aria-label="${w ? 'Ist eine Traumimmobilie' : 'Als Traumimmobilie merken'}">${ICON.cart}</span></div><div class="cb"><div class="price">${eur(l.price)}${l.type === 'miete' ? ' <small>/ Monat</small>' : ''}</div>${hotText(l) ? `<div class="hotl">${esc(hotText(l))}</div>` : ''}<div class="loc">${esc(l.plz)} ${esc(l.ort)}</div><div class="lock ${o ? 'open' : ''}"><span class="seal"><img src="${logo('signet-weiss')}" alt=""></span>${o ? 'Freigeschaltet' : `Details und Kontakt: ${eur(fee(l), 2)} einmalig`}</div></div></button>`;
}
function tips(t) {
  const f = eur(t === 'kauf' ? S.settings.feeBuy : S.settings.feeRent, 2);
  return [
    `<div class="tip"><span class="big">0 %</span><h3>Alle Immobilien provisionsfrei</h3><p>Kein Makler, keine Provision. Weder für dich noch für den Eigentümer.</p></div>`,
    `<div class="tip alt agent"><h3>Traumwohnung-Alarm</h3><p>Sag uns, wie deine Traum${t === 'kauf' ? 'immobilie' : 'wohnung'} aussieht. Sobald sie online geht, bekommst du sofort eine E-Mail.</p><button class="btn sm" data-agent="${t}">Alarm einschalten</button></div>`,
    `<div class="tip alt"><h3>So einfach geht's</h3><p>Fotos, Preis, Zimmer und Fläche siehst du gratis. Gefällt dir etwas, merkst du es mit dem Herz und schaltest um ${f} frei.</p><a class="btn sm" href="#info">Mehr erfahren</a></div>`,
    `<div class="tip"><span class="big">ab ${eur(pp('tag'), 2)}</span><h3>Alle Immobilien mit einem Pass</h3><p>Tagespass ${eur(pp('tag'), 2)}, Wochenpass ${eur(pp('woche'), 2)}, Monatspass ${eur(pp('monat'), 2)}. Kein Abo, endet automatisch.</p></div>`,
  ];
}
function withTips(list, t) {
  const T = tips(t); let out = '', i = 0;
  list.forEach((l, n) => { out += card(l); if (n % 3 === 1 && i < T.length) out += T[i++]; });
  if (!list.length) out = '<div class="empty">Gerade nichts frei. Schau bald wieder vorbei.</div>';
  else while ((list.length + i) % 3 && i < T.length) out += T[i++];
  return out;
}

// ---------- Detail, Bezahlen, Login ----------
function openDet(id) {
  const l = byId(id); if (!l) { toast('Dieses Inserat ist nicht mehr online.'); return; }
  const o = l.unlocked, u = me(), ct = l.contact || {};
  const gal = l.img.map((s, i) => `<img ${pic(s, true)} ${i ? 'loading="lazy" ' : ''}decoding="async" width="1600" height="900" alt="${esc(o ? l.title : placeTitle(l))}">`).join('');
  const thread = u ? S.messages.filter((m) => m.listing === l.id && m.seeker === u.id) : [];
  const canWrite = u && u.id !== l.owner && !isAdmin();
  const right = o
    ? `<div class="contact"><b>Kontakt</b><span>${esc(ct.name)}</span>${ct.phone ? `<span class="tel"><a href="tel:${esc(String(ct.phone).replace(/[^\d+]/g, ''))}">${esc(ct.phone)}</a>${waNum(ct.phone) ? `<a class="wa" href="https://wa.me/${waNum(ct.phone)}" target="_blank" rel="noopener">${WA}WhatsApp</a>` : ''}</span>` : ''}<a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a></div>
    ${canWrite ? `<div style="margin-top:16px"><b>Nachricht an ${esc(first(ct.name))}</b><div class="msgs" id="thr">${thread.map((m) => `<div class="msg ${m.from === u.id ? 'me' : ''}"><small>${esc(m.fromName)} · ${esc(dt(m.ts))}</small>${esc(m.text)}</div>`).join('') || '<span class="note">Noch keine Nachrichten.</span>'}</div><form class="form" id="msgF"><textarea id="msgT" required maxlength="2000" placeholder="Hallo, ich interessiere mich für Ihre Immobilie …" style="min-height:80px"></textarea><button class="btn">Senden</button></form></div>` : ''}`
    : `<div class="locked"><div class="blur">Adresse: Musterstraße 12/4<br>Wohnfläche: 00 m² · 0 Zimmer<br>Betriebskosten: 000 €<br>Kontakt: Max Muster, +43 600 000000<br>Beschreibung der Immobilie mit allen Details</div><div class="over"><span class="seal"><img src="${logo('signet-weiss')}" alt=""></span><b>Details und Kontakt freischalten</b><span class="note">${eur(fee(l), 2)} für diese Immobilie oder alle Immobilien mit dem Tagespass um ${eur(pp('tag'), 2)}</span><button class="btn" data-pay="${esc(l.id)}">Jetzt freischalten</button></div></div>`;
  $('#det').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><div class="gal" id="gal">${gal}</div>${l.img.length > 1 ? '<div class="galnav"><button class="btn sm ghost" data-g="-1">Zurück</button><button class="btn sm ghost" data-g="1">Weiter</button></div>' : ''}
   <div class="dbody"><div><span class="st">${l.type === 'kauf' ? 'Kauf' : 'Miete'}</span>${l.status !== 'aktiv' ? ` <span class="st ${l.status}">${STAT[l.status]}</span>` : ''}<h2 style="margin:10px 0 6px">${esc(o ? l.title : placeTitle(l))}</h2><div class="price">${eur(l.price)}${l.type === 'miete' ? ' <small>/ Monat</small>' : ''}</div><div class="loc">${o ? esc(l.adresse) + ', ' : ''}${esc(l.plz)} ${esc(l.ort)}</div>
   <div style="margin-top:12px"><button class="btn sm ${wagen.hat(l.id) ? 'ghost' : 'sig'}" data-like="${esc(l.id)}">${ICON.cart}${wagen.hat(l.id) ? 'Ist eine Traumimmobilie' : 'Als Traumimmobilie merken'}</button></div>
   <div class="facts"><div>Art<b>${esc(katName(l.kategorie))}</b></div>${l.m2 != null ? `<div>Wohnfläche<b>${esc(num(l.m2))} m²</b></div>` : ''}${l.zimmer != null ? `<div>${l.kategorie === 'buero' ? 'Räume' : 'Zimmer'}<b>${esc(num(l.zimmer))}</b></div>` : ''}<div>HWB<b>${esc(l.hwb)} kWh/m²a</b></div><div>fGEE<b>${esc(l.fgee)}</b></div>${o ? `${l.type === 'miete' ? `<div>Betriebskosten<b>${eur(+l.bk || 0)}</b></div>` : ''}<div>Verfügbar<b>${esc(l.frei)}</b></div>` : ''}</div>
   ${o ? `<p style="white-space:pre-line">${esc(l.text)}</p>` : '<p class="note">Energiekennwerte sind laut Energieausweis-Vorlage-Gesetz immer sichtbar.</p>'}</div><div>${right}</div></div>
   <div style="padding:0 18px calc(22px + env(safe-area-inset-bottom,0px))"><button class="btn ghost" data-close style="width:100%">Zurück zur Übersicht</button></div>`;
  $('#dDet').classList.add('on');
  const f = $('#msgF');
  if (f) f.onsubmit = async (e) => {
    e.preventDefault(); const t = $('#msgT').value.trim(); if (!t) return;
    await run(() => api.sendMessage(l.id, u.id, t), 'Nachricht gesendet', f.querySelector('button'));
    openDet(l.id);
  };
}

function openPay(id, wantPass) {
  const l = id ? byId(id) : null, u = me();
  if (!u) { openAuth('login', 'Bitte melde dich an oder registriere dich, um freizuschalten.', () => openPay(id, wantPass)); return; }
  if (l && l.unlocked) { openDet(l.id); return; }
  const free = S.settings.freeUnlock;
  const pick = typeof wantPass === 'string' && PLANS[wantPass] ? wantPass : wantPass || !l ? 'woche' : 'one';
  const opt = (v, name, sub, price) => `<label><input type="radio" name="pp" value="${v}" ${pick === v ? 'checked' : ''}><span><b>${name}</b><br><span class="note">${sub}</span></span><b style="margin-left:auto;white-space:nowrap">${eur(price, 2)}</b></label>`;
  $('#pay').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><h3>Freischalten</h3>${l ? `<p class="note" style="margin-top:6px">${esc(katName(l.kategorie))} ${l.type === 'kauf' ? 'zum Kauf' : 'zur Miete'} in ${esc(l.plz)} ${esc(l.ort)}</p>` : ''}
   <div class="pay" id="prod">${l ? opt('one', 'Nur diese Immobilie', 'Details und Kontakt, dauerhaft', fee(l)) : ''}${Object.entries(PLANS).map(([k, [n, , d]]) => opt(k, n, d + ' lang alle Immobilien', pp(k))).join('')}</div>
   <p class="note" style="margin:-6px 0 12px">Kein Abo: Jeder Pass endet automatisch, es wird nichts verlängert.</p>
   ${free ? '<p class="note" style="margin:12px 0"><b>Testbetrieb:</b> Freischalten ist gerade kostenlos.</p>'
     : api.mode === 'demo' ? `<b>Bezahlen mit</b><div class="pay"><label><input type="radio" name="pm" value="Karte" checked><span class="pmt">Kredit- oder Debitkarte</span>${payLogos(['karte'])}</label><label><input type="radio" name="pm" value="Apple Pay / Google Pay"><span class="pmt">Apple Pay oder Google Pay</span>${payLogos(['apple', 'google'])}</label><label><input type="radio" name="pm" value="EPS"><span class="pmt">EPS-Überweisung</span>${payLogos(['eps'])}</label></div><p class="note" style="margin:12px 0">Demo-Modus: Es wird nichts abgebucht. Im echten Betrieb öffnet sich hier die sichere Bezahlseite von Stripe.</p>`
     : `<p class="note" style="margin:12px 0 6px">Du wirst zur sicheren Bezahlseite von Stripe weitergeleitet.</p><div style="margin-bottom:14px">${payLogos()}</div>`}
   <button class="btn" style="width:100%" id="payGo"></button>`;
  $('#dPay').classList.add('on');
  const plan = () => { const v = document.querySelector('input[name=pp]:checked').value; return PLANS[v] ? v : null; };
  const lbl = () => { $('#payGo').textContent = free ? 'Kostenlos freischalten' : eur(plan() ? pp(plan()) : fee(l), 2) + (api.mode === 'live' ? ' bezahlen' : ' bezahlen und freischalten'); };
  lbl(); $('#prod').onchange = lbl;
  $('#payGo').onclick = async () => {
    const p = plan(), m = document.querySelector('input[name=pm]:checked')?.value || '';
    const r = await run(() => api.buy(l ? l.id : null, p, m), null, $('#payGo'));
    if (r?.done) {
      $('#dPay').classList.remove('on');
      if (l) openDet(l.id);
      toast(p ? PLANS[p][0] + ' aktiv: alle Immobilien sind freigeschaltet.' : 'Freigeschaltet. Viel Erfolg!');
    }
  };
}


// ---------- Anmelden mit Google, Apple … ----------
const SOCIAL = {
  google: ['Google', '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>'],
  apple: ['Apple', '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.37 1.43c0 1.14-.5 2.27-1.18 3.08-.74.9-1.99 1.57-2.99 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.57-2.27 1.2-2.98.81-.94 2.15-1.64 3.25-1.68.03.13.06.28.06.43zm4.56 15.71c-.03.07-.46 1.58-1.52 3.12-.94 1.34-1.94 2.71-3.43 2.71-1.52 0-1.9-.88-3.63-.88-1.7 0-2.3.91-3.67.91-1.38 0-2.33-1.26-3.43-2.8-1.29-1.82-2.32-4.63-2.32-7.28 0-4.28 2.8-6.55 5.55-6.55 1.45 0 2.67.95 3.6.95.86 0 2.22-1.01 3.9-1.01.61 0 2.89.06 4.37 2.19-.13.09-2.38 1.37-2.38 4.19 0 3.26 2.85 4.42 2.96 4.45z"/></svg>'],
  microsoft: ['Microsoft', '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M13 1h10v10H13z"/><path fill="#00A4EF" d="M1 13h10v10H1z"/><path fill="#FFB900" d="M13 13h10v10H13z"/></svg>'],
  facebook: ['Facebook', '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.5c-1.5 0-1.96.93-1.96 1.88V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z"/></svg>'],
};
const socialList = () => (Array.isArray(C.anmeldung) ? C.anmeldung : ['google', 'apple']).filter((p) => SOCIAL[p]);
function socialHtml() {
  const l = socialList(); if (!l.length) return '';
  return `<div class="social">${l.map((p) => `<button type="button" class="sbtn ${p}" data-social="${p}">${SOCIAL[p][1]}<span>Mit ${SOCIAL[p][0]} fortfahren</span></button>`).join('')}</div><div class="or"><span>oder mit E-Mail</span></div>`;
}
function bindSocial(root, after) {
  root.querySelectorAll('[data-social]').forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try {
      const r = await api.signInWith(b.dataset.social);
      if (r.redirect) return; // weiter zu Google/Apple, danach kommt man angemeldet zurück
      await refresh();
      document.querySelectorAll('.dlg.on').forEach((d) => d.classList.remove('on'));
      toast('Willkommen, ' + first(S.me?.name || ''));
      if (after) after();
    } catch (e) { toast(e.message); } finally { b.disabled = false; }
  }));
}
function openAuth(mode, msg, after) {
  const reg = mode === 'reg', forgot = mode === 'forgot', live = api.mode === 'live';
  if (forgot) {
    $('#auth').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><h3>Passwort vergessen</h3><p class="note">Wir schicken dir einen Link, mit dem du ein neues Passwort setzen kannst.</p><form class="form" id="authF"><label for="aE">E-Mail<input id="aE" type="email" required autocomplete="email"></label><button class="btn">Link senden</button><button type="button" class="linkbtn" data-am="login">Zurück zum Anmelden</button></form>`;
    $('#dAuth').classList.add('on');
    $('#auth').querySelector('[data-am]').onclick = () => openAuth('login', msg, after);
    $('#authF').onsubmit = async (e) => {
      e.preventDefault();
      try { await api.resetPassword($('#aE').value.trim()); $('#auth').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><h3>E-Mail ist unterwegs</h3><p style="margin-top:10px">Schau in dein Postfach und klicke auf den Link.</p>`; }
      catch (err) { toast(err.message); }
    };
    return;
  }
  $('#auth').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><div class="tabs"><button class="chip ${reg ? '' : 'on'}" data-am="login">Anmelden</button><button class="chip ${reg ? 'on' : ''}" data-am="reg">Registrieren</button></div>${msg ? `<p class="note">${esc(msg)}</p>` : ''}
  ${socialHtml()}<form class="form" id="authF">${reg ? `<div class="seg" id="segR"><button type="button" class="on" data-r="seeker">Ich suche</button><button type="button" data-r="owner">Ich biete an</button></div><label for="aN">Vor- und Nachname<input id="aN" required maxlength="80" autocomplete="name"></label><label for="aP">Telefon (für Anbieter, sehen nur Freischalter)<input id="aP" type="tel" maxlength="30" autocomplete="tel"></label>` : ''}
  <label for="aE">E-Mail<input id="aE" type="email" required autocomplete="email"></label><label for="aW">Passwort<input id="aW" type="password" ${live ? 'required minlength="8"' : ''} autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
  ${reg ? '<label style="display:flex;gap:10px;align-items:flex-start;font-weight:400"><input type="checkbox" required style="width:20px;min-height:20px;margin-top:2px">Ich habe die <a href="datenschutz.html" target="_blank" rel="noopener">Datenschutzerklärung</a> gelesen.</label>' : ''}
  <button class="btn">${reg ? 'Konto anlegen' : 'Anmelden'}</button>
  ${!reg && live ? '<button type="button" class="linkbtn" data-am="forgot">Passwort vergessen?</button>' : ''}
  ${live ? (reg ? '<p class="note">Passwort mindestens 8 Zeichen. Du bekommst danach eine E-Mail zur Bestätigung.</p>' : '') : '<p class="note">Demo: Passwort ist egal. Anmelden klappt mit jeder registrierten E-Mail, z. B. lisa.novak@beispiel.at.</p>'}</form>`;
  $('#dAuth').classList.add('on'); let role = 'seeker';
  bindSocial($('#auth'), after);
  $('#auth').querySelectorAll('[data-am]').forEach((b) => (b.onclick = () => openAuth(b.dataset.am, msg, after)));
  $('#auth').querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { role = b.dataset.r; $('#auth').querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b)); }));
  $('#authF').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('.btn'), em = $('#aE').value.trim(), pw = $('#aW').value;
    btn.disabled = true;
    try {
      if (reg) {
        const r = await api.signUp({ name: $('#aN').value.trim(), phone: $('#aP').value.trim(), email: em, password: pw, role });
        if (r.needsConfirm) {
          $('#auth').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><h3>Fast geschafft!</h3><p style="margin-top:10px">Wir haben dir eine E-Mail an <b>${esc(em)}</b> geschickt. Klicke auf den Link darin, dann bist du angemeldet.</p>`;
          return;
        }
      } else await api.signIn(em, pw);
      await refresh();
      if (S.me?.blocked) { await api.signOut(); await refresh(); throw new Error('Dieses Konto ist gesperrt.'); }
      $('#dAuth').classList.remove('on');
      toast('Willkommen, ' + first(S.me?.name || ''));
      if (after) after();
    } catch (err) { toast(err.message); } finally { btn.disabled = false; }
  };
}
function openNewPassword() {
  $('#auth').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><h3>Neues Passwort</h3><form class="form" id="pwF"><label for="nPw">Neues Passwort<input id="nPw" type="password" required minlength="8" autocomplete="new-password"></label><button class="btn">Speichern</button></form>`;
  $('#dAuth').classList.add('on');
  $('#pwF').onsubmit = async (e) => {
    e.preventDefault();
    const r = await run(() => api.setPassword($('#nPw').value).then(() => true), 'Passwort geändert', e.target.querySelector('.btn'));
    if (r) $('#dAuth').classList.remove('on');
  };
}

// ---------- Anbieten (Selfservice für Eigentümer) ----------
// Logos der Zahlungsarten (Markenzeichen aus simple-icons, CC0) und WhatsApp
const SVG = (d, c, w = 24) => `<svg viewBox="0 0 24 24" width="${w}" height="24" aria-hidden="true"><path fill="${c}" d="${d}"/></svg>`;
const SVGB = (d, c) => `<svg viewBox="0 4.7 24 14.6" width="49" height="30" aria-hidden="true"><path fill="${c}" d="${d}"/></svg>`;
const PAYLOGO = {
  karte: `<span class="plogo" title="Visa / Mastercard (Kredit- oder Debitkarte)">${SVG('M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z', '#1A1F71', 34)}<svg viewBox="0 0 32 20" width="30" height="20" aria-hidden="true"><circle cx="11" cy="10" r="8" fill="#EB001B"/><circle cx="21" cy="10" r="8" fill="#F79E1B"/><path d="M16 3.8a8 8 0 0 1 0 12.4 8 8 0 0 1 0-12.4z" fill="#FF5F00"/></svg></span>`,
  apple: `<span class="plogo badge" title="Apple Pay">${SVGB('M2.15 4.318a42.16 42.16 0 0 0-.454.003c-.15.005-.303.013-.452.04a1.44 1.44 0 0 0-1.06.772c-.07.138-.114.278-.14.43-.028.148-.037.3-.04.45A10.2 10.2 0 0 0 0 6.222v11.557c0 .07.002.138.003.207.004.15.013.303.04.452.027.15.072.291.142.429a1.436 1.436 0 0 0 .63.63c.138.07.278.115.43.142.148.027.3.036.45.04l.208.003h20.194l.207-.003c.15-.004.303-.013.452-.04.15-.027.291-.071.428-.141a1.432 1.432 0 0 0 .631-.631c.07-.138.115-.278.141-.43.027-.148.036-.3.04-.45.002-.07.003-.138.003-.208l.001-.246V6.221c0-.07-.002-.138-.004-.207a2.995 2.995 0 0 0-.04-.452 1.446 1.446 0 0 0-1.2-1.201 3.022 3.022 0 0 0-.452-.04 10.448 10.448 0 0 0-.453-.003zm0 .512h19.942c.066 0 .131.002.197.003.115.004.25.01.375.032.109.02.2.05.287.094a.927.927 0 0 1 .407.407.997.997 0 0 1 .094.288c.022.123.028.258.031.374.002.065.003.13.003.197v11.552c0 .065 0 .13-.003.196-.003.115-.009.25-.032.375a.927.927 0 0 1-.5.693 1.002 1.002 0 0 1-.286.094 2.598 2.598 0 0 1-.373.032l-.2.003H1.906c-.066 0-.133-.002-.196-.003a2.61 2.61 0 0 1-.375-.032c-.109-.02-.2-.05-.288-.094a.918.918 0 0 1-.406-.407 1.006 1.006 0 0 1-.094-.288 2.531 2.531 0 0 1-.032-.373 9.588 9.588 0 0 1-.002-.197V6.224c0-.065 0-.131.002-.197.004-.114.01-.248.032-.375.02-.108.05-.199.094-.287a.925.925 0 0 1 .407-.406 1.03 1.03 0 0 1 .287-.094c.125-.022.26-.029.375-.032.065-.002.131-.002.196-.003zm4.71 3.7c-.3.016-.668.199-.88.456-.191.22-.36.58-.316.918.338.03.675-.169.888-.418.205-.258.345-.603.308-.955zm2.207.42v5.493h.852v-1.877h1.18c1.078 0 1.835-.739 1.835-1.812 0-1.07-.742-1.805-1.808-1.805zm.852.719h.982c.739 0 1.161.396 1.161 1.089 0 .692-.422 1.092-1.164 1.092h-.979zm-3.154.3c-.45.01-.83.28-1.05.28-.235 0-.593-.264-.981-.257a1.446 1.446 0 0 0-1.23.747c-.527.908-.139 2.255.374 2.995.249.366.549.769.944.754.373-.014.52-.242.973-.242.454 0 .586.242.98.235.41-.007.667-.366.915-.733.286-.417.403-.82.41-.841-.007-.008-.79-.308-.797-1.209-.008-.754.615-1.113.644-1.135-.352-.52-.9-.578-1.09-.593a1.123 1.123 0 0 0-.092-.002zm8.204.397c-.99 0-1.606.533-1.652 1.256h.777c.072-.358.369-.586.845-.586.502 0 .803.266.803.711v.309l-1.097.064c-.951.054-1.488.484-1.488 1.184 0 .72.548 1.207 1.332 1.207.526 0 1.032-.281 1.264-.727h.019v.659h.788v-2.76c0-.803-.62-1.317-1.591-1.317zm1.94.072l1.446 4.009c0 .003-.073.24-.073.247-.125.41-.33.571-.711.571-.069 0-.206 0-.267-.015v.666c.06.011.267.019.335.019.83 0 1.226-.312 1.568-1.283l1.5-4.214h-.868l-1.012 3.259h-.015l-1.013-3.26zm-1.167 2.189v.316c0 .521-.45.917-1.024.917-.442 0-.731-.228-.731-.579 0-.342.278-.56.769-.593z', '#000')}</span>`,
  google: `<span class="plogo badge" title="Google Pay">${SVGB('M3.963 7.235A3.963 3.963 0 00.422 9.419a3.963 3.963 0 000 3.559 3.963 3.963 0 003.541 2.184c1.07 0 1.97-.352 2.627-.957.748-.69 1.18-1.71 1.18-2.916a4.722 4.722 0 00-.07-.806H3.964v1.526h2.14a1.835 1.835 0 01-.79 1.205c-.356.241-.814.379-1.35.379-1.034 0-1.911-.697-2.225-1.636a2.375 2.375 0 010-1.517c.314-.94 1.191-1.636 2.225-1.636a2.152 2.152 0 011.52.594l1.132-1.13a3.808 3.808 0 00-2.652-1.033zm6.501.55v6.9h.886V11.89h1.465c.603 0 1.11-.196 1.522-.588a1.911 1.911 0 00.635-1.464 1.92 1.92 0 00-.635-1.456 2.125 2.125 0 00-1.522-.598zm2.427.85a1.156 1.156 0 01.823.365 1.176 1.176 0 010 1.686 1.171 1.171 0 01-.877.357H11.35V8.635h1.487a1.156 1.156 0 01.054 0zm4.124 1.175c-.842 0-1.477.308-1.907.925l.781.491c.288-.417.68-.626 1.175-.626a1.255 1.255 0 01.856.323 1.009 1.009 0 01.366.785v.202c-.34-.193-.774-.289-1.3-.289-.617 0-1.11.145-1.479.434-.37.288-.554.677-.554 1.165a1.476 1.476 0 00.525 1.156c.35.308.785.463 1.305.463.61 0 1.098-.27 1.465-.81h.038v.655h.848v-2.909c0-.61-.19-1.09-.568-1.44-.38-.35-.896-.525-1.551-.525zm2.263.154l1.946 4.422-1.098 2.38h.915L24 9.963h-.965l-1.368 3.391h-.02l-1.406-3.39zm-2.146 2.368c.494 0 .88.11 1.156.33 0 .372-.147.696-.44.973a1.413 1.413 0 01-.997.414 1.081 1.081 0 01-.69-.232.708.708 0 01-.293-.578c0-.257.12-.47.363-.647.24-.173.54-.26.9-.26Z', '#3c4043')}</span>`,
  eps: '<span class="plogo eps" title="EPS-Überweisung">eps</span>',
};
const payLogos = (keys = ['karte', 'apple', 'google', 'eps']) => `<span class="plogos">${keys.map((k) => PAYLOGO[k]).join('')}</span>`;
const WA = SVG('M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z', '#fff', 18).replace('height="24"', 'height="18"');
// Telefonnummer für wa.me: nur Ziffern, österreichische 0 vorne wird zu 43
const waNum = (t) => { let d = String(t || '').replace(/[^\d+]/g, ''); if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '43' + d.slice(1); return d.length >= 8 ? d : ''; };
const MEHR = 6; // weitere Bilder neben dem Startbild
function listingForm(l) {
  const t = l?.type || 'miete', v = (k) => (l ? esc(l[k] ?? '') : '');
  return `<form class="panel form" id="newL"><h3>${l ? 'Inserat bearbeiten' : 'Neues Inserat'}</h3>
   <div class="seg" id="segN"><button type="button" class="${t === 'miete' ? 'on' : ''}" data-t="miete">Vermieten</button><button type="button" class="${t === 'kauf' ? 'on' : ''}" data-t="kauf">Verkaufen</button></div>
   <label for="nK">Art der Immobilie<select id="nK">${Object.entries(KATEGORIEN).map(([k, n]) => `<option value="${k}" ${(l?.kategorie || 'wohnung') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
   <label for="nT">Titel<input id="nT" required minlength="3" maxlength="70" value="${v('title')}" placeholder="z. B. Sonnige 3-Zimmer-Wohnung mit Balkon"></label>
   <div class="row2"><label for="nP" id="nPl">${t === 'kauf' ? 'Kaufpreis in €' : 'Miete pro Monat in €'}<input id="nP" type="number" required min="1" step="any" inputmode="numeric" value="${v('price')}"></label><label for="nB">Betriebskosten in €<input id="nB" type="number" min="0" step="any" inputmode="numeric" value="${v('bk')}"></label></div>
   <div class="row2"><label for="nZ">PLZ<input id="nZ" required pattern="[0-9]{4}" inputmode="numeric" maxlength="4" value="${v('plz')}"></label><label for="nO">Ort<input id="nO" required minlength="2" maxlength="60" value="${v('ort')}"></label></div>
   <label for="nA">Adresse (erst nach Freischaltung sichtbar)<input id="nA" required minlength="3" maxlength="120" value="${v('adresse')}"></label>
   <div class="row2"><label for="nM">Wohnfläche m²<input id="nM" type="number" required min="1" step="any" value="${v('m2')}"></label><label for="nR">Zimmer / Räume<input id="nR" type="number" required min="1" step="0.5" value="${v('zimmer')}"></label><label for="nF">Verfügbar ab<input id="nF" maxlength="40" placeholder="sofort" value="${v('frei')}"></label></div>
   <div class="row2"><label for="nH">HWB (kWh/m²a)<input id="nH" type="number" required min="0" step="any" value="${v('hwb')}"></label><label for="nG">fGEE<input id="nG" type="number" required min="0" step="0.01" value="${v('fgee')}"></label></div>
   <label for="nX">Beschreibung<textarea id="nX" required maxlength="5000">${l ? esc(l.text) : ''}</textarea></label>
   <div class="upl"><div class="uh"><b>Dieses Bild als Startbild verwenden</b><span>Das erste Foto, das alle beim Wischen sehen. Am besten hell und im Querformat.</span></div><div class="ustart" id="nStart"></div><label class="btn sm ghost ubtn" for="nI0">Startbild wählen<input id="nI0" class="vh" type="file" accept="image/*"></label></div>
   <div class="upl"><div class="uh"><b>Weitere Bilder <small id="nCnt"></small></b><span>Bis zu ${MEHR} zusätzliche Fotos, z. B. Küche, Bad, Ausblick.</span></div><div class="umore" id="nPrev"></div><label class="btn sm ghost ubtn" for="nI" id="nIl">Bilder hinzufügen<input id="nI" class="vh" type="file" accept="image/*" multiple></label></div>
   <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn">${l ? 'Änderungen speichern' : S.settings.approve ? 'Inserat zur Prüfung einreichen' : 'Inserat veröffentlichen'}</button>${l ? '<button type="button" class="btn ghost" id="cancelEdit">Abbrechen</button>' : ''}</div>
   <p class="note">Pflicht laut Gesetz: HWB und fGEE aus dem Energieausweis.${l && S.settings.approve && !isAdmin() ? ' Nach einer Änderung prüfen wir das Inserat kurz erneut.' : ''}</p></form>`;
}
function renderAnb() {
  const u = me(), el = $('#anb');
  if (!u || u.role === 'seeker') {
    el.innerHTML = `<div class="split"><div><h2>Deine Immobilie. Dein Preis. Kein TamTam.</h2><p style="margin-top:14px;color:var(--mute)">Inseriere kostenlos und sprich direkt mit Menschen, die wirklich Interesse haben. Jede Anfrage kommt von jemandem, der dein Inserat bewusst freigeschaltet hat.</p><div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:18px">${u ? '<button class="btn" id="beOwner">Jetzt als Anbieter loslegen</button>' : '<button class="btn" data-auth="reg">Kostenlos registrieren</button><button class="btn ghost" data-auth="login">Anmelden</button>'}</div>${u ? '<p class="note" style="margin-top:12px">Du bist als Suchende/r angemeldet. Mit einem Klick kannst du auch Immobilien anbieten.</p>' : ''}</div><img src="img/einfamilienhaus-800.webp" srcset="img/einfamilienhaus-800.webp 800w, img/einfamilienhaus.webp 1400w" sizes="(max-width:860px) 92vw, 600px" width="800" height="533" loading="lazy" decoding="async" alt="Einfamilienhaus mit Garten"></div>`;
    const b = $('#beOwner'); if (b) b.onclick = () => run(() => api.updateProfile({ role: 'owner' }), 'Du kannst jetzt Immobilien anbieten.', b);
    return;
  }
  const mine = S.listings.filter((l) => l.owner === u.id);
  const threads = {};
  S.messages.filter((m) => mine.some((l) => l.id === m.listing)).forEach((m) => (threads[m.listing + '|' + m.seeker] ??= []).push(m));
  const editing = editId ? mine.find((l) => l.id === editId) : null;
  el.innerHTML = `<div class="head"><div><h2>Hallo ${esc(first(u.name))}</h2><p>Deine Inserate, Freischaltungen und Anfragen auf einen Blick.</p></div></div>
  <div class="kpis"><div>Inserate<b>${mine.length}</b></div><div>Freischaltungen<b>${mine.reduce((a, l) => a + (l.unlockCount || 0), 0)}</b></div><div>Anfragen<b>${Object.keys(threads).length}</b></div></div>
  <div class="cols"><div class="panel"><h3>Meine Inserate</h3><div class="scroll"><table class="t stack" style="margin-top:12px"><thead><tr><th></th><th>Inserat</th><th>Status</th><th>Preis</th><th>Freigeschaltet</th><th></th></tr></thead><tbody>${mine.map((l) => `<tr><td data-l=""><img class="thumb" loading="lazy" ${pic(l.img[0])} alt=""></td><td data-l="Inserat"><a href="#anbieten" data-open="${esc(l.id)}">${esc(l.title)}</a></td><td data-l="Status"><span class="st ${l.status}">${STAT[l.status]}</span></td><td class="n" data-l="Preis">${eur(l.price)}</td><td class="n" data-l="Freigeschaltet">${l.unlockCount || 0}×</td><td data-l=""><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm ghost" data-edit="${esc(l.id)}">Bearbeiten</button><button class="btn sm ghost" data-mydel="${esc(l.id)}">Löschen</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Noch kein Inserat. Leg rechts gleich los.</td></tr>'}</tbody></table></div>
   <h3 style="margin-top:28px">Anfragen</h3>${Object.entries(threads).map(([k, ms]) => { const [lid, sid] = k.split('|'), l = byId(lid); return `<div style="border-top:1px solid var(--line);padding-top:12px;margin-top:12px"><b>${esc(ms[0].seekerName)}</b> <span class="note">zu „${esc(l?.title)}“</span><div class="msgs">${ms.map((m) => `<div class="msg ${m.from === u.id ? 'me' : ''}"><small>${esc(dt(m.ts))}</small>${esc(m.text)}</div>`).join('')}</div><form class="form rep" data-l="${esc(lid)}" data-s="${esc(sid)}" style="grid-template-columns:1fr auto"><input required maxlength="2000" placeholder="Antworten …"><button class="btn">Senden</button></form></div>`; }).join('') || '<p class="note" style="margin-top:8px">Noch keine Anfragen.</p>'}</div>
  ${listingForm(editing)}</div>`;
  let nt = editing?.type || 'miete';
  el.querySelectorAll('#segN button').forEach((b) => (b.onclick = () => { nt = b.dataset.t; el.querySelectorAll('#segN button').forEach((x) => x.classList.toggle('on', x === b)); $('#nPl').firstChild.textContent = nt === 'kauf' ? 'Kaufpreis in €' : 'Miete pro Monat in €'; }));
  // Startbild separat, dazu bis zu MEHR weitere Bilder. Bestehende Fotos bleiben, bis man sie ersetzt oder entfernt.
  let start = editing?.img?.[0] || null, mehr = editing ? editing.img.slice(1, 1 + MEHR) : [], bildGeaendert = false;
  const zeigBilder = () => {
    $('#nStart').innerHTML = start ? `<img src="${src(start)}" alt="Startbild"><button type="button" class="ux" data-rm="start" aria-label="Startbild entfernen">✕</button>` : '<span>Noch kein Startbild</span>';
    $('#nPrev').innerHTML = mehr.map((s, i) => `<div class="ut"><img src="${src(s)}" alt=""><button type="button" class="ux" data-rm="${i}" aria-label="Bild entfernen">✕</button></div>`).join('') + (mehr.length ? '' : '<span class="note">Noch keine weiteren Bilder</span>');
    $('#nCnt').textContent = `(${mehr.length} von ${MEHR})`;
    $('#nIl').hidden = mehr.length >= MEHR;
    $('label[for=nI0]').firstChild.textContent = start ? 'Startbild ändern' : 'Startbild wählen';
  };
  zeigBilder();
  $('#nI0').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const s = await shrink(f); if (s) { start = s; bildGeaendert = true; zeigBilder(); } };
  $('#nI').onchange = async (e) => {
    const fs = [...e.target.files]; e.target.value = '';
    if (fs.length > MEHR - mehr.length) toast(`Maximal ${MEHR} weitere Bilder. Die übrigen wurden weggelassen.`);
    for (const f of fs.slice(0, MEHR - mehr.length)) { const s = await shrink(f); if (s) mehr.push(s); }
    bildGeaendert = true; zeigBilder();
  };
  $('#newL').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; if (b.dataset.rm === 'start') start = null; else mehr.splice(+b.dataset.rm, 1); bildGeaendert = true; zeigBilder(); });
  const ce = $('#cancelEdit'); if (ce) ce.onclick = () => { editId = null; renderAnb(); };
  $('#newL').onsubmit = async (e) => {
    e.preventDefault(); const v = (id) => $('#' + id).value.trim();
    const data = { title: v('nT'), type: nt, kategorie: $('#nK').value, price: +v('nP'), plz: v('nZ'), ort: v('nO'), adresse: v('nA'), m2: +v('nM'), zimmer: +v('nR'), bk: +v('nB') || 0, frei: v('nF') || 'sofort', hwb: +v('nH'), fgee: +v('nG'), text: v('nX') };
    const wasEdit = editId;
    // Reihenfolge: Startbild zuerst. Ohne Startbild rückt das erste weitere Bild nach vorne.
    const imgs = bildGeaendert ? [start, ...mehr].filter(Boolean) : [];
    const st = await run(() => api.saveListing(data, imgs, wasEdit || undefined), null, e.target.querySelector('.btn'));
    if (st === undefined) return;
    editId = null; renderAnb();
    toast(st === 'pruefung' ? 'Danke! Dein Inserat wird kurz geprüft.' : wasEdit ? 'Änderungen gespeichert.' : 'Dein Inserat ist online.');
  };
  el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { editId = b.dataset.edit; renderAnb(); $('#newL').scrollIntoView({ behavior: 'smooth' }); }));
  el.querySelectorAll('[data-mydel]').forEach((b) => (b.onclick = () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich löschen?'; return; }
    run(() => api.deleteListing(b.dataset.mydel), 'Inserat gelöscht', b);
  }));
  el.querySelectorAll('form.rep').forEach((f) => (f.onsubmit = (e) => {
    e.preventDefault(); const t = f.querySelector('input').value.trim(); if (!t) return;
    run(() => api.sendMessage(f.dataset.l, f.dataset.s, t), 'Antwort gesendet', f.querySelector('button'));
  }));
}
// Fotos verkleinern (max. 1600 px, JPEG), damit Upload und Seite schnell bleiben
function shrink(f) {
  return new Promise((r) => {
    const i = new Image(), u = URL.createObjectURL(f);
    i.onload = () => { const k = Math.min(1, (api.mode === 'demo' ? 1000 : 1600) / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); r(c.toDataURL('image/jpeg', api.mode === 'demo' ? 0.6 : 0.82)); };
    i.onerror = () => { URL.revokeObjectURL(u); toast(f.name + ' ist kein lesbares Bild.'); r(null); };
    i.src = u;
  });
}

// ---------- Suchagent (Matchmaker) ----------
// Suchende speichern Wünsche (Miete/Kauf, Ort, Höchstpreis, Zimmer, Fläche).
// Live: die Edge Function "matchmaker" schickt eine E-Mail, sobald ein passendes Inserat online geht.
const agentText = (a) => [a.type === 'kauf' ? 'Kaufen' : 'Mieten', a.ort ? 'in ' + a.ort : 'überall', a.maxPrice ? 'bis ' + eur(a.maxPrice) : '', a.minZimmer ? 'ab ' + a.minZimmer + ' Zimmer' : '', a.minM2 ? 'ab ' + a.minM2 + ' m²' : ''].filter(Boolean).join(' · ');
const agentHits = (a) => active().filter((l) => l.type === a.type && (!a.maxPrice || l.price <= a.maxPrice) && (!a.ort || (l.plz + ' ' + l.ort).toLowerCase().includes(a.ort.toLowerCase()))).length;
function openAgent(pre = {}) {
  const u = me();
  if (!u) { openAuth('reg', 'Lege kurz ein kostenloses Konto an, dann schicken wir dir passende Wohnungen per E-Mail.', () => openAgent(pre)); return; }
  const t = pre.type === 'kauf' ? 'kauf' : 'miete';
  $('#auth').innerHTML = `<button class="x" data-close aria-label="Schließen">×</button><h3>Traumwohnung-Alarm einschalten</h3><p class="note" style="margin-top:6px">Wir schreiben dir an <b>${esc(u.email)}</b>, sobald deine Traumwohnung online geht. Kostenlos, jederzeit abbestellbar.</p>
   <form class="form" id="agF" style="margin-top:14px"><div class="seg" id="agT"><button type="button" class="${t === 'miete' ? 'on' : ''}" data-t="miete">Mieten</button><button type="button" class="${t === 'kauf' ? 'on' : ''}" data-t="kauf">Kaufen</button></div>
   <label for="agO">Ort oder PLZ<input id="agO" maxlength="60" placeholder="z. B. Wien oder 1190, leer = überall" value="${esc(pre.ort || '')}"></label>
   <div class="row2"><label for="agP">Höchstpreis in €<input id="agP" type="number" inputmode="numeric" min="0" placeholder="egal" value="${esc(pre.maxPrice || '')}"></label><label for="agZ">Zimmer ab<input id="agZ" type="number" inputmode="decimal" min="0" step="0.5" placeholder="egal" value="${esc(pre.minZimmer || '')}"></label></div>
   <label for="agM">Wohnfläche ab (m²)<input id="agM" type="number" inputmode="numeric" min="0" placeholder="egal"></label>
   <label style="display:flex;gap:10px;align-items:flex-start;font-weight:400"><input type="checkbox" id="agOk" style="flex:none;width:20px;min-height:20px;margin-top:2px"><span class="note" style="font-size:14px">Ja, schickt mir E-Mails, wenn eine passende Immobilie online geht. Abbestellen geht mit einem Klick in jeder E-Mail oder unter „Mein Konto“.</span></label>
   <button class="btn">Alarm einschalten</button></form>`;
  $('#dAuth').classList.add('on');
  let typ = t;
  $('#agT').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; typ = b.dataset.t; $('#agT').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); };
  $('#agF').onsubmit = async (e) => {
    e.preventDefault();
    // Eigene Prüfung statt "required": manche Handys zeigen sonst keinen Hinweis und es wirkt, als passiere nichts
    if (!$('#agOk').checked) { toast('Bitte das Häkchen setzen, damit wir dir E-Mails schicken dürfen.'); $('#agOk').focus(); return; }
    const n = (id) => Math.max(0, +$('#' + id).value || 0) || null;
    const a = { type: typ, ort: $('#agO').value.trim(), maxPrice: n('agP'), minZimmer: n('agZ'), minM2: n('agM') };
    const ok = await run(async () => { await api.saveAgent(a); return true; }, 'Traumwohnung-Alarm ist an. Wir melden uns per E-Mail.', e.target.querySelector('.btn'));
    if (ok) $('#dAuth').classList.remove('on');
  };
}
function agentsHtml(u) {
  const list = S.agents.filter((a) => a.user === u.id);
  return `<div class="head" style="margin:32px 0 14px"><div><h3>Mein Traumwohnung-Alarm</h3><p>Wir schicken dir eine E-Mail, sobald deine Traumwohnung online geht.</p></div><button class="btn sm" data-agent="">Neuer Alarm</button></div>
  ${list.length ? `<div class="agents">${list.map((a) => `<div class="agentrow ${a.active ? '' : 'off'}"><div><b>${esc(agentText(a))}</b><span class="note">${a.active ? `Aktiv · gerade ${agentHits(a)} passend online` : 'Pausiert'}</span></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm ghost" data-agtog="${esc(a.id)}" data-on="${a.active ? '' : '1'}">${a.active ? 'Pausieren' : 'Aktivieren'}</button><button class="btn sm ghost" data-agdel="${esc(a.id)}">Löschen</button></div></div>`).join('')}</div>`
    : '<div class="empty">Noch kein Alarm. Schalte einen ein und verpasse deine Traumwohnung nicht mehr.</div>'}`;
}

// ---------- Mein Konto ----------
function renderKto() {
  const u = me(), el = $('#kto');
  if (!u) { el.innerHTML = `<div class="empty"><h3>Mein Konto</h3><p style="margin-top:10px">Melde dich an, um freigeschaltete Immobilien und Nachrichten zu sehen.</p><button class="btn" data-auth="login">Anmelden</button> <button class="btn ghost" data-auth="reg">Registrieren</button></div>`; return; }
  const ks = S.unlocks.filter((k) => k.user === u.id), ls = [...new Set(ks.map((k) => k.listing))].map(byId).filter(Boolean);
  const pass = passOf(u);
  el.innerHTML = `<div class="head"><div><h2>Mein Konto</h2><p>${esc(u.name)} · ${esc(u.email)} · ${ROLE[u.role]}</p></div><button class="btn ghost" id="logout">Abmelden</button></div>
  ${pass ? `<div class="panel" style="margin-bottom:24px;border-color:var(--bd2)"><b>${esc(pass.title || 'Pass')} aktiv</b> bis ${esc(untilTxt(pass.until))}. Du siehst bis dahin alle Immobilien mit Details und Kontakt.</div>` : `<div class="panel kpass" style="margin-bottom:24px"><h3>Schalte dir gleich frei</h3><p class="note" style="margin:4px 0 14px">Ein Pass öffnet alle Immobilien mit Adresse und Kontakt. Kein Abo, endet automatisch.</p><div class="passes">${Object.entries(PLANS).map(([k, [n, , d]]) => `<button type="button" class="${k === 'woche' ? 'best' : ''}" data-pass="${k}"><span>${n}</span><b>${eur(pp(k), 2)}</b><span>${d} alle Immobilien</span></button>`).join('')}</div><p class="note" style="margin-top:10px">Einzelne Immobilie: ${eur(S.settings.feeRent, 2)} direkt bei der Immobilie. </p>${payLogos()}</div>`}
  <h3 style="margin-bottom:16px">Freigeschaltete Immobilien</h3><div class="grid">${ls.map(card).join('') || '<div class="empty">Noch nichts freigeschaltet. <a href="#mieten">Immobilien ansehen</a></div>'}</div>
  ${agentsHtml(u)}
  ${ks.length ? `<h3 style="margin:32px 0 12px">Zahlungen</h3><div class="scroll"><table class="t stack"><thead><tr><th>Datum</th><th>Immobilie</th><th>Zahlart</th><th>Betrag</th></tr></thead><tbody>${ks.map((k) => `<tr><td data-l="Datum">${esc(dt(k.ts))}</td><td data-l="Immobilie">${esc(ktitle(k))}</td><td data-l="Zahlart">${esc(k.method)}</td><td class="n" data-l="Betrag">${eur(k.amount, 2)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <form class="panel form" id="profF" style="max-width:560px;margin-top:32px"><h3>Meine Daten</h3><label for="pN">Name<input id="pN" required maxlength="80" value="${esc(u.name)}"></label><label for="pP">Telefon<input id="pP" type="tel" maxlength="30" value="${esc(u.phone)}"></label><button class="btn">Speichern</button>${api.mode === 'live' ? '<button type="button" class="linkbtn" id="chPw">Passwort ändern</button>' : ''}<p class="note">Name, Telefon und E-Mail sehen nur Menschen, die dein Inserat freigeschaltet haben.</p></form>
  <div class="panel" style="max-width:560px;margin-top:24px"><h3>Konto löschen</h3><p class="note" style="margin:4px 0 12px">Löscht dein Konto mit deinen Inseraten, Nachrichten und dem Traumwohnung-Alarm. Das kann man nicht rückgängig machen.</p><button type="button" class="btn ghost" id="delAcc">Konto löschen</button></div>`;
  $('#logout').onclick = logout;
  $('#delAcc').onclick = async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich endgültig löschen?'; return; }
    await run(() => api.deleteAccount(), 'Dein Konto wurde gelöscht', b); editId = null;
  };
  el.querySelectorAll('[data-agtog]').forEach((b) => (b.onclick = () => run(() => api.setAgentActive(b.dataset.agtog, !!b.dataset.on), b.dataset.on ? 'Alarm ist an' : 'Alarm pausiert', b)));
  el.querySelectorAll('[data-agdel]').forEach((b) => (b.onclick = () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich löschen?'; return; } run(() => api.deleteAgent(b.dataset.agdel), 'Alarm gelöscht', b); }));
  const cp = $('#chPw'); if (cp) cp.onclick = openNewPassword;
  $('#profF').onsubmit = (e) => { e.preventDefault(); run(() => api.updateProfile({ name: $('#pN').value.trim(), phone: $('#pP').value.trim() }), 'Gespeichert', e.target.querySelector('.btn')); };
}
async function logout() { await api.signOut(); editId = null; await refresh(); toast('Abgemeldet'); }

// ---------- Admin (nur über #admin erreichbar) ----------
function renderAdm() {
  const u = me(), el = $('#adm');
  if (!u || u.role !== 'admin') {
    el.innerHTML = `<form class="panel form" id="admF" style="max-width:420px;margin:0 auto"><h3>Team-Login</h3><p class="note">Nur für das TAM-Team. Dieser Bereich ist nirgends verlinkt.</p>${u ? `<p class="note">Du bist als ${esc(u.email)} angemeldet, das ist kein Team-Zugang.</p>` : ''}${api.mode === 'live' ? socialHtml() : ''}<label for="adE">E-Mail<input id="adE" type="email" required autocomplete="username"></label><label for="adW">Passwort<input id="adW" type="password" ${api.mode === 'live' ? 'required' : ''} autocomplete="current-password"></label><button class="btn">Anmelden</button>${api.mode === 'demo' ? '<p class="note">Demo: admin@tamteam.at mit beliebigem Passwort.</p>' : ''}</form>`;
    bindSocial(el);
    $('#admF').onsubmit = async (e) => {
      e.preventDefault();
      await run(async () => { await api.signIn($('#adE').value.trim(), $('#adW').value); }, null, e.target.querySelector('.btn'));
      if (S.me && S.me.role !== 'admin') toast('Kein Team-Zugang mit dieser E-Mail.');
    };
    return;
  }
  const rev = S.unlocks.reduce((a, k) => a + k.amount, 0), wait = S.listings.filter((l) => l.status === 'pruefung');
  const tabs = { inserate: 'Inserate', nutzer: 'Nutzer', zahlungen: 'Freischaltungen', einst: 'Einstellungen' };
  let body = '';
  if (admTab === 'inserate') body = `<div class="scroll"><table class="t stack"><thead><tr><th></th><th>Inserat</th><th>Anbieter</th><th>Status</th><th>Preis</th><th>Freisch.</th><th>Aktion</th></tr></thead><tbody>${[...S.listings].sort((a, b) => (a.status === 'pruefung' ? -1 : 0) - (b.status === 'pruefung' ? -1 : 0)).map((l) => `<tr><td data-l=""><img class="thumb" loading="lazy" ${pic(l.img[0])} alt=""></td><td data-l="Inserat"><a href="#admin" data-open="${esc(l.id)}">${esc(l.title)}</a><br><span class="note">${esc(l.plz)} ${esc(l.ort)} · ${esc(dd(l.created))}</span></td><td data-l="Anbieter">${esc(l.contact?.name)}</td><td data-l="Status"><span class="st ${l.status}">${STAT[l.status]}</span></td><td class="n" data-l="Preis">${eur(l.price)}</td><td class="n" data-l="Freisch.">${l.unlockCount || 0}</td><td data-l="Aktion"><div style="display:flex;gap:6px;flex-wrap:wrap">${l.status !== 'aktiv' ? `<button class="btn sm" data-st="aktiv" data-id="${esc(l.id)}">Freigeben</button>` : ''}${l.status !== 'abgelehnt' ? `<button class="btn sm ghost" data-st="abgelehnt" data-id="${esc(l.id)}">${l.status === 'aktiv' ? 'Offline nehmen' : 'Ablehnen'}</button>` : ''}<button class="btn sm ghost" data-del="${esc(l.id)}">Löschen</button></div></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Noch keine Inserate.</td></tr>'}</tbody></table></div>`;
  if (admTab === 'nutzer') body = `<div class="scroll"><table class="t stack"><thead><tr><th>Name</th><th>E-Mail</th><th>Telefon</th><th>Rolle</th><th>Seit</th><th>Inserate</th><th>Aktion</th></tr></thead><tbody>${S.users.map((x) => `<tr><td data-l="Name">${esc(x.name)}${x.blocked ? ' <span class="st abgelehnt">gesperrt</span>' : ''}</td><td data-l="E-Mail">${esc(x.email)}</td><td data-l="Telefon">${esc(x.phone)}</td><td data-l="Rolle">${ROLE[x.role]}</td><td data-l="Seit">${esc(dd(x.created))}</td><td class="n" data-l="Inserate">${S.listings.filter((l) => l.owner === x.id).length}</td><td data-l="Aktion">${x.role !== 'admin' ? `<button class="btn sm ghost" data-blk="${esc(x.id)}" data-b="${x.blocked ? '' : '1'}">${x.blocked ? 'Entsperren' : 'Sperren'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  if (admTab === 'zahlungen') body = `<div class="scroll"><table class="t stack"><thead><tr><th>Datum</th><th>Kunde</th><th>Immobilie</th><th>Zahlart</th><th>Betrag</th></tr></thead><tbody>${S.unlocks.map((k) => `<tr><td data-l="Datum">${esc(dt(k.ts))}</td><td data-l="Kunde">${esc(userName(k.user))}</td><td data-l="Immobilie">${esc(ktitle(k))}${k.pass && k.until ? `<br><span class="note">gültig bis ${esc(dt(k.until))}</span>` : ''}</td><td data-l="Zahlart">${esc(k.method)}</td><td class="n" data-l="Betrag">${eur(k.amount, 2)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Noch keine Freischaltungen.</td></tr>'}</tbody></table></div>${api.mode === 'live' ? '<p class="note" style="margin-top:10px">Alle Zahlungen im Detail, Rückerstattungen und Auszahlungen findest du im Stripe-Dashboard.</p>' : ''}`;
  if (admTab === 'einst') body = `<form class="panel form" id="setF" style="max-width:560px"><div class="row2"><label for="eR">Freischalt-Gebühr Miete in €<input id="eR" type="number" step="0.01" min="0.5" value="${S.settings.feeRent}"></label><label for="eK">Freischalt-Gebühr Kauf in €<input id="eK" type="number" step="0.01" min="0.5" value="${S.settings.feeBuy}"></label></div><div class="row2"><label for="eT">Tagespass in €<input id="eT" type="number" step="0.01" min="0.5" value="${pp('tag')}"></label><label for="eW">Wochenpass in €<input id="eW" type="number" step="0.01" min="0.5" value="${pp('woche')}"></label><label for="eM">Monatspass in €<input id="eM" type="number" step="0.01" min="0.5" value="${pp('monat')}"></label></div><p class="note" style="margin:0">Dauer fix: Tagespass 1 Tag, Wochenpass 7 Tage, Monatspass 30 Tage. Kein Abo.</p><label style="display:flex;gap:10px;align-items:center;font-weight:400"><input type="checkbox" id="eA" ${S.settings.approve ? 'checked' : ''} style="width:20px;min-height:20px">Neue Inserate vor dem Veröffentlichen prüfen</label><label style="display:flex;gap:10px;align-items:center;font-weight:400"><input type="checkbox" id="eF" ${S.settings.freeUnlock ? 'checked' : ''} style="width:20px;min-height:20px">Testbetrieb: Freischalten kostenlos (ohne Stripe)</label><button class="btn">Speichern</button><p class="note">Neue Gebühren gelten sofort für alle neuen Freischaltungen. Den Testbetrieb vor dem echten Start ausschalten.</p></form>`;
  el.innerHTML = `<div class="head"><div><h2>Admin</h2><p>Überblick über die Plattform.</p></div><button class="btn ghost" id="admLo">Abmelden</button></div>
  <div class="kpis"><div>Inserate online<b>${S.listings.filter((l) => l.status === 'aktiv').length}</b></div><div>Warten auf Prüfung<b>${wait.length}</b></div><div>Nutzer<b>${S.users.length}</b></div><div>Freischaltungen<b>${S.unlocks.length}</b></div><div>Umsatz<b>${eur(rev, 2)}</b></div></div>
  <div class="tabs">${Object.entries(tabs).map(([k, v]) => `<button class="chip ${k === admTab ? 'on' : ''}" data-tab="${k}">${v}</button>`).join('')}</div>${body}`;
  $('#admLo').onclick = logout;
  el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { admTab = b.dataset.tab; renderAdm(); }));
  el.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => run(() => api.setListingStatus(b.dataset.id, b.dataset.st), b.dataset.st === 'aktiv' ? 'Inserat ist online' : 'Inserat ist offline', b)));
  el.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich löschen?'; return; } run(() => api.deleteListing(b.dataset.del), 'Inserat gelöscht', b); }));
  el.querySelectorAll('[data-blk]').forEach((b) => (b.onclick = () => run(() => api.setBlocked(b.dataset.blk, !!b.dataset.b), b.dataset.b ? 'Nutzer gesperrt' : 'Nutzer entsperrt', b)));
  const sf = $('#setF');
  if (sf) sf.onsubmit = (e) => {
    e.preventDefault();
    const n = (id, min) => Math.max(min, Math.round((+$('#' + id).value || 0) * 100) / 100);
    run(() => api.saveSettings({ feeRent: n('eR', 0.5), feeBuy: n('eK', 0.5), passes: { tag: n('eT', 0.5), woche: n('eW', 0.5), monat: n('eM', 0.5) }, approve: $('#eA').checked, freeUnlock: $('#eF').checked }), 'Einstellungen gespeichert', e.target.querySelector('.btn'));
  };
}

// ---------- Kopf, Navigation ----------
function renderWho() {
  const u = me();
  $('#who').innerHTML = u ? `<span class="nm">${esc(u.name)}</span><button class="btn sm ghost" id="hLo">Abmelden</button>` : `<button class="btn sm ghost" data-auth="login">Anmelden</button><button class="btn sm" data-auth="reg">Registrieren</button>`;
  const lo = $('#hLo'); if (lo) lo.onclick = logout;
  if (api.demo) {
    const cur = api.demo.current();
    $('#asWho').innerHTML = `<option value="">Gast</option>` + api.demo.users().map((x) => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>${esc(first(x.name))} (${{ seeker: 'sucht', owner: 'bietet an', admin: 'Admin' }[x.role]})</option>`).join('');
  }
}
function renderAll() {
  const cur = deck[pos]?.id;
  renderWho(); renderPrices(); syncFilterUI(); buildDeck(cur); renderDeck(); renderWagen(); renderAnb(); renderKto(); renderAdm();
}
const VIEWS = ['start', 'wagen', 'info', 'anbieten', 'konto', 'admin'], TYPES = { mieten: 'miete', kaufen: 'kauf', inserate: '' };
function route() {
  const h = location.hash.slice(1);
  if (h in TYPES && F.type !== TYPES[h]) { F.type = TYPES[h]; F.min = 0; F.max = 0; onFilter(true); }
  const v = h in TYPES ? 'start' : VIEWS.includes(h) ? h : 'start';
  if (h.startsWith('inserat-')) setTimeout(() => openDet(h.slice(8)), 0);
  if (h.startsWith('abmelden-')) {
    history.replaceState(null, '', location.pathname);
    api.unsubscribeAgent(h.slice(9))
      .then((r) => { toast(r?.found === false ? 'Dieser Traumwohnung-Alarm war schon abbestellt.' : 'Traumwohnung-Alarm abbestellt. Du bekommst dazu keine E-Mails mehr.'); return refresh(); })
      .catch((e) => toast(e.message));
  }
  VIEWS.forEach((x) => ($('#v-' + x).hidden = x !== v));
  document.documentElement.classList.toggle('swipe', v === 'start');
  const on = v === 'start' ? (F.type === 'kauf' ? '#kaufen' : F.type === 'miete' ? '#mieten' : '') : '#' + v;
  document.querySelectorAll('#nav a,#tabbar a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === on));
  closeFilter();
  if (v !== 'start') window.scrollTo(0, 0);
}
// Erster Besuch: "Was hast du vor?" mit Mieten / Kaufen / Inserieren und kurzer Wisch-Anleitung
function hello() {
  const box = $('#hello'); if (!box) return;
  const h = location.hash.slice(1);
  if (store.get('tam-hello') || /^(admin|inserat-|abmelden-|konto|anbieten|wagen)/.test(h)) return;
  box.hidden = false;
  box.onclick = (e) => {
    const b = e.target.closest('[data-hello]'); if (!b) return;
    store.set('tam-hello', 1); box.hidden = true;
    document.dispatchEvent(new Event('tam:hello-done'));
    location.hash = b.dataset.hello === 'anbieten' ? 'anbieten' : b.dataset.hello === 'kauf' ? 'kaufen' : 'mieten';
  };
}

// Farbwelten: blau (Standard), rot (Bordeaux), alpenmorgen (Schieferblau + Sonnengelb), waldsaphir (Smaragdgrün + Apricot), marine (Marineblau + Petrol), rita (RITA Blau + Petrol, blaue Leiste oben)
const FARBEN = ['blau', 'rot', 'alpenmorgen', 'waldsaphir', 'marine', 'rita'];
function logo(name) { return (C.farbe === 'rot' ? 'img/' : 'img/' + C.farbe + '/') + name + '.png?v=2'; }
function applyLook() {
  const de = document.documentElement;
  de.dataset.farbe = C.farbe;
  // Alpenmorgen, Waldsaphir und Marine bringen ihre eigene Aktionsfarbe mit
  if (C.signal === 'gelb' || C.signal === 'gruen' || C.farbe === 'alpenmorgen' || C.farbe === 'waldsaphir' || C.farbe === 'marine' || C.farbe === 'rita') de.dataset.signal = C.signal || 'gelb'; else delete de.dataset.signal;
  // RITA hat eine blaue Leiste oben: dort steht das Logo in Weiß
  document.querySelectorAll('[data-logo]').forEach((i) => (i.src = logo(C.farbe === 'rita' && i.dataset.logo === 'logo' && i.closest('header.top') ? 'logo-weiss' : i.dataset.logo)));
  $('#favicon').href = logo('signet');
}

function wire() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-like],[data-unlike],[data-pass],[data-act],[data-open],[data-pay],[data-close],[data-auth],[data-g]'); if (!t) return;
    if (t.dataset.like) {
      e.preventDefault(); e.stopPropagation();
      const id = t.dataset.like;
      if (wagen.hat(id)) { toast('Ist schon bei deinen Traumimmobilien.'); return; }
      addToCart(id, true); toast('Als Traumimmobilie gemerkt.');
      if (view === 'raster') renderDeck();
      if ($('#dDet').classList.contains('on')) openDet(id);
      renderDeck();
    }
    else if (t.dataset.unlike) removeFromCart(t.dataset.unlike);
    else if (t.dataset.pass) openPay(null, t.dataset.pass);
    else if (t.dataset.act) act(t.dataset.act);
    else if (t.dataset.open) { e.preventDefault(); document.querySelectorAll('.dlg.on').forEach((d) => d.classList.remove('on')); openDet(t.dataset.open); }
    else if (t.dataset.pay) openPay(t.dataset.pay);
    else if ('close' in t.dataset) t.closest('.dlg').classList.remove('on');
    else if (t.dataset.auth) openAuth(t.dataset.auth);
    else if (t.dataset.g) { const g = $('#gal'); g.scrollBy({ left: g.clientWidth * +t.dataset.g, behavior: 'smooth' }); }
  });
  document.querySelectorAll('.dlg').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.classList.remove('on'); }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { document.querySelectorAll('.dlg.on').forEach((d) => d.classList.remove('on')); closeFilter(); }
    const g = $('#dDet.on #gal'); if (g && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { g.scrollBy({ left: g.clientWidth * (e.key === 'ArrowRight' ? 1 : -1), behavior: 'smooth' }); return; }
    // Am Computer: Pfeiltasten wie Wischen
    const el = document.activeElement, typing = el && /INPUT|TEXTAREA|SELECT/.test(el.tagName);
    if ($('#v-start').hidden || view !== 'karten' || typing || document.querySelector('.dlg.on') || !$('#hello').hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    const d = deck[pos];
    const k = { ArrowLeft: 'nope', ArrowRight: 'like', ArrowUp: 'info', Enter: 'info', z: 'undo', Z: 'undo', Backspace: 'undo' }[e.key];
    if (k) { e.preventDefault(); act(k); }
    else if (e.key === ' ' && d?.k === 'l') { e.preventDefault(); photo(d.id, 1); }
  });
  document.addEventListener('keydown', (e) => { const im = e.target.closest?.('.ci .im'); if (im && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDet(im.dataset.open); } });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-agent]'); if (!b) return; e.preventDefault();
    try { openAgent({ type: F.type || b.dataset.agent || 'miete', ort: F.ort, maxPrice: F.max || null, minZimmer: F.zimmer || null }); } catch (err) { console.error(err); toast('Der Traumwohnung-Alarm konnte nicht geöffnet werden. Bitte Seite neu laden.'); }
  });

  // Filter
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-fopen]')) { openFilter(); return; }
    if (e.target.closest('[data-fclose]') || e.target.id === 'fdim') { closeFilter(); return; }
    const k = e.target.closest('[data-k]'); if (k && k.closest('#fKat,#qChips')) { F.kat = k.dataset.k; onFilter(true); return; }
    const z = e.target.closest('#fZi [data-z]'); if (z) { F.zimmer = +z.dataset.z; onFilter(true); return; }
    const t = e.target.closest('#fTyp [data-t]'); if (t) { location.hash = t.dataset.t === 'kauf' ? 'kaufen' : 'mieten'; }
  });
  $('#fOpen').onclick = openFilter;
  ['#fOrt', '#qOrt'].forEach((s) => $(s).addEventListener('input', (e) => { F.ort = e.target.value.trim(); onFilter(); }));
  $('#qOrt').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  const B = () => preisBereich(S.listings, F.type);
  $('#pMin').addEventListener('input', () => {
    const b = B(), mx = +$('#pMax').value; let v = +$('#pMin').value;
    if (v > mx - b.step) { v = mx - b.step; $('#pMin').value = v; }
    F.min = v > b.min ? v : 0; onFilter();
  });
  $('#pMax').addEventListener('input', () => {
    const b = B(), mn = +$('#pMin').value; let v = +$('#pMax').value;
    if (v < mn + b.step) { v = mn + b.step; $('#pMax').value = v; }
    F.max = v < b.max ? v : 0; onFilter();
  });
  $('#fReset').onclick = $('#fReset2').onclick = () => { Object.assign(F, { kat: '', ort: '', min: 0, max: 0, zimmer: 0 }); onFilter(true); };
  $('#vMode').onclick = () => { view = view === 'karten' ? 'raster' : 'karten'; renderDeck(); };

  window.addEventListener('hashchange', route);
  if (api.demo) {
    $('#demobar').hidden = false;
    $('#asWho').onchange = (e) => run(() => api.demo.switchTo(e.target.value), e.target.value ? 'Ansicht gewechselt' : 'Du bist jetzt Gast');
    $('#reset').onclick = async () => { ['tam-hello', 'tam-coach', 'tam-wagen'].forEach((k) => localStorage.removeItem(k)); await run(() => api.demo.reset(), 'Demo-Daten zurückgesetzt'); location.hash = ''; location.reload(); };
    const fs = $('#asFarbe');
    if (fs) {
      fs.value = C.farbe;
      fs.onchange = () => { C.farbe = fs.value; try { localStorage.setItem('tam-demo-farbe-3', C.farbe); } catch { /* egal */ } applyLook(); renderAll(); toast('Farbwelt: ' + fs.selectedOptions[0].textContent); };
    }
  }
}


// Rückkehr von Stripe: ?bezahlt=<inserat-id|pass> oder ?abgebrochen=1
async function afterPayment() {
  const q = new URLSearchParams(location.search);
  if (!q.has('bezahlt') && !q.has('abgebrochen')) return;
  history.replaceState(null, '', location.pathname + location.hash);
  if (q.has('abgebrochen')) { toast('Bezahlung abgebrochen. Es wurde nichts abgebucht.'); return; }
  const what = q.get('bezahlt');
  toast('Danke! Deine Zahlung ist eingegangen.');
  // Stripe meldet die Zahlung meist innerhalb weniger Sekunden an die Datenbank
  for (let i = 0; i < 8; i++) {
    const ok = what === 'pass' ? !!passOf(S.me) : !!byId(what)?.unlocked;
    if (ok) { if (what !== 'pass') openDet(what); else toast('Dein Pass ist aktiv: alle Immobilien sind freigeschaltet.'); return; }
    await new Promise((r) => setTimeout(r, 2000));
    await refresh();
  }
  toast('Die Freischaltung dauert etwas länger. Lade die Seite in einer Minute neu.');
}

async function boot() {
  // Demo: Farbwelt kann oben in der Demo-Leiste umgeschaltet werden (nur in diesem Browser)
  if (!LIVE) { try { const f = localStorage.getItem('tam-demo-farbe-3'); if (f) C.farbe = f; } catch { /* egal */ } }
  C.farbe = String(C.farbe || '').trim().toLowerCase(); // verzeiht Leerzeichen und Großbuchstaben in config.js
  if (!FARBEN.includes(C.farbe)) C.farbe = 'rita';
  applyLook();
  if (C.modus === 'live' && !LIVE) { $('#warn').hidden = false; $('#warn').textContent = 'Hinweis: In config.js ist "live" eingestellt, aber Supabase-Adresse oder Schlüssel fehlen. Die Seite läuft deshalb im Demo-Modus.'; }
  try {
    api = LIVE ? await (await import('./backend-supabase.js')).create(C) : (await import('./backend-demo.js')).create();
    await api.init();
    api.onAuth(() => refresh());
    api.onRecovery(openNewPassword);
    wire();
    await refresh();
  } catch (e) {
    console.error(e);
    $('#boot').textContent = 'Die Daten konnten nicht geladen werden. Bitte später erneut versuchen.';
    return;
  }
  $('#boot').remove();
  route();
  hello();
  afterPayment();
}
boot();
