// TAM Immobilien – reine Regeln ohne Bildschirm (Filter, Einkaufswagen, günstigstes Freischalten).
// Bewusst ohne HTML und ohne Browser-Funktionen: Die spätere App (Expo/React Native) kann diese Datei 1:1 übernehmen.

export const KATEGORIEN = { wohnung: 'Wohnung', haus: 'Haus', buero: 'Büro' };
export const katName = (k) => KATEGORIEN[k] || 'Wohnung';

// Filter: { type: 'miete'|'kauf'|'', kat: ''|'wohnung'|'haus'|'buero', ort: '', min: 0, max: 0, zimmer: 0 }
// max = 0 heißt "egal".
export function passt(l, f) {
  if (f.type && l.type !== f.type) return false;
  if (f.kat && (l.kategorie || 'wohnung') !== f.kat) return false;
  if (f.min && l.price < f.min) return false;
  if (f.max && l.price > f.max) return false;
  if (f.zimmer && !(+l.zimmer >= f.zimmer)) return false;
  const q = (f.ort || '').trim().toLowerCase();
  if (q && !(l.plz + ' ' + l.ort).toLowerCase().includes(q)) return false;
  return true;
}
export const filtern = (listings, f) => listings.filter((l) => l.status === 'aktiv' && passt(l, f)).sort((a, b) => b.created.localeCompare(a.created));

// Wie viele Filter sind gesetzt (für das kleine Zahl-Abzeichen am Filter-Knopf)
export const filterAnzahl = (f) => [f.kat, f.ort, f.min, f.max, f.zimmer].filter(Boolean).length;

// Schiebebalken für den Preis: sinnvoller Bereich und Schrittweite je nach Miete oder Kauf
export function preisBereich(listings, type) {
  const ps = listings.filter((l) => l.status === 'aktiv' && (!type || l.type === type)).map((l) => +l.price);
  const kauf = type === 'kauf' || (!type && ps.some((p) => p > 20000));
  const step = kauf ? 10000 : 50;
  const top = Math.max(kauf ? 1000000 : 3000, ...ps);
  return { min: 0, max: Math.ceil(top / step) * step, step };
}
// Kleines Balkendiagramm über dem Schiebebalken: wie viele Immobilien in welchem Preisbereich
export function histogramm(listings, type, bereich, n = 24) {
  const bins = Array(n).fill(0), w = (bereich.max - bereich.min) / n || 1;
  listings.filter((l) => l.status === 'aktiv' && (!type || l.type === type)).forEach((l) => { bins[Math.min(n - 1, Math.floor((l.price - bereich.min) / w))]++; });
  const top = Math.max(1, ...bins);
  return bins.map((b) => b / top);
}

// Einkaufswagen: Liste von Inserat-IDs. Im Browser in localStorage, in der App z. B. in AsyncStorage.
export function wagenNeu(ids = []) {
  let list = [...new Set(ids.filter(Boolean))];
  return {
    ids: () => [...list],
    hat: (id) => list.includes(id),
    rein: (id) => { if (list.includes(id)) return false; list = [id, ...list]; return true; },
    raus: (id) => { list = list.filter((x) => x !== id); },
    aufraeumen: (gueltig) => { list = list.filter((id) => gueltig.includes(id)); },
    anzahl: () => list.length,
  };
}

// Was ist für den Einkaufswagen am günstigsten? Einzeln freischalten oder ein Pass?
// offen = gemerkte, noch nicht freigeschaltete Inserate; fee(l) = Preis pro Inserat; passes = { tag, woche, monat }
export function empfehlung(offen, fee, passes) {
  const einzeln = Math.round(offen.reduce((a, l) => a + fee(l), 0) * 100) / 100;
  const tag = +passes.tag;
  if (!offen.length) return { einzeln: 0, tipp: null };
  if (tag && tag <= einzeln) return { einzeln, tipp: 'tag', sparen: Math.round((einzeln - tag) * 100) / 100 };
  return { einzeln, tipp: 'einzeln' };
}
