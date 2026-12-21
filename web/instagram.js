// TAM Immobilien – "Folge uns auf Instagram": Links mit richtigem Konto füllen + Pop-up nach ca. 2 Minuten.
// Das Instagram-Konto stellst du in config.js ein:  instagram: 'tamteam2027'   ('' = alles Instagram ausblenden)
// Diese Datei ändert nichts an Daten, Anmeldung oder Bezahlung.
(() => {
  const cfg = window.TAM_CONFIG || {};
  const name = String(cfg.instagram ?? 'tamteam2027').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '').trim();
  const links = document.querySelectorAll('[data-ig]');
  if (!name) { links.forEach((el) => el.remove()); return; }
  const url = 'https://www.instagram.com/' + encodeURIComponent(name) + '/';
  document.querySelectorAll('a[data-ig]').forEach((a) => { a.href = url; a.target = '_blank'; a.rel = 'noopener'; });
  document.querySelectorAll('[data-ig-name]').forEach((el) => { el.textContent = '@' + name; });

  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>';
  document.querySelectorAll('[data-ig-icon]').forEach((el) => { el.innerHTML = ICON; });

  const css = document.createElement('style');
  css.textContent = `
.igbtn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border-radius:12px;font-weight:700;text-decoration:none;color:#fff!important;background:linear-gradient(45deg,#f9a03f,#e1306c 45%,#833ab4);border:0;cursor:pointer;font-size:15px}
[data-ig-icon]{display:inline-flex}
.igbtn:hover{filter:brightness(1.07);text-decoration:none!important}
.igpop{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(16,24,64,.45);backdrop-filter:blur(3px);opacity:0;transition:opacity .25s}
.igpop.on{opacity:1}
.igpop .in{position:relative;max-width:380px;width:100%;background:#fff;color:var(--ink,#1B1B1B);border-radius:24px;padding:30px 26px 24px;text-align:center;box-shadow:0 24px 48px rgba(16,24,64,.18);transform:translateY(12px);transition:transform .25s}
.igpop.on .in{transform:none}
.igpop .ic{width:64px;height:64px;margin:0 auto 14px;border-radius:18px;display:grid;place-items:center;color:#fff;background:linear-gradient(45deg,#f9a03f,#e1306c 45%,#833ab4)}
.igpop .ic svg{width:34px;height:34px}
.igpop h2{font:800 24px/1.15 "Plus Jakarta Sans",Inter,system-ui,sans-serif;letter-spacing:-.03em;margin:0 0 8px}
.igpop p{margin:0 0 18px;color:var(--mute,#5C5C5C);font-size:15px;line-height:1.5}
.igpop .igbtn{width:100%;justify-content:center;min-height:50px;font-size:16px}
.igpop .later{margin-top:10px;background:none;border:0;color:var(--mute,#5C5C5C);font:inherit;font-size:14px;cursor:pointer;padding:8px}
.igpop .x{position:absolute;top:10px;right:10px;width:36px;height:36px;border-radius:50%;border:0;background:#f2f2f2;font-size:20px;line-height:1;cursor:pointer;color:#333}
@media (prefers-reduced-motion:reduce){.igpop,.igpop .in{transition:none}}`;
  document.head.appendChild(css);

  // ---------- Pop-up nach ca. 2 Minuten ----------
  // Die Zeit zählt über alle Seiten von tamteam.at weiter (pro Besuch). Wer es schließt, sieht es 30 Tage nicht mehr.
  const WARTEN = 120 * 1000, PAUSE_TAGE = 30, KEY = 'tamIgPop', START = 'tamIgStart';
  let gesehen = 0; try { gesehen = +localStorage.getItem(KEY) || 0; } catch { /* egal */ }
  if (Date.now() - gesehen < PAUSE_TAGE * 864e5) return;
  let start; try { start = +sessionStorage.getItem(START); if (!start) { start = Date.now(); sessionStorage.setItem(START, start); } } catch { start = Date.now(); }

  const merken = () => { try { localStorage.setItem(KEY, Date.now()); } catch { /* egal */ } };
  const stoert = () => document.hidden
    || document.querySelector('.dlg.on')                       // Details, Bezahlen oder Anmelden ist offen
    || (document.getElementById('cookie') && !document.getElementById('cookie').hidden)
    || (document.getElementById('hello') && !document.getElementById('hello').hidden)
    || /#(admin|konto)/.test(location.hash);

  function zeigen() {
    if (stoert()) { setTimeout(zeigen, 15000); return; }
    merken();
    const p = document.createElement('div');
    p.className = 'igpop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-labelledby', 'igH');
    p.innerHTML = `<div class="in"><button type="button" class="x" aria-label="Schließen">×</button>
      <div class="ic">${ICON}</div>
      <h2 id="igH">Folge uns auf Instagram</h2>
      <p>Neue provisionsfreie Wohnungen, Tipps für Mieter und Eigentümer und ein Blick hinter die Kulissen. Kein TamTam, versprochen.</p>
      <a class="igbtn" href="${url}" target="_blank" rel="noopener">${ICON}<span></span></a>
      <button type="button" class="later">Vielleicht später</button></div>`;
    p.querySelector('.igbtn span').textContent = '@' + name + ' folgen';
    const zu = () => { p.classList.remove('on'); setTimeout(() => p.remove(), 250); removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') zu(); };
    p.addEventListener('click', (e) => { if (e.target === p || e.target.closest('.x,.later,.igbtn')) zu(); });
    addEventListener('keydown', esc);
    document.body.appendChild(p);
    requestAnimationFrame(() => p.classList.add('on'));
    p.querySelector('.igbtn').focus({ preventScroll: true });
  }
  setTimeout(zeigen, Math.max(0, start + WARTEN - Date.now()));
})();
