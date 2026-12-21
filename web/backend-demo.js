// Demo-Modus: alle Daten bleiben im Browser (localStorage). Kein Server, keine echten Zahlungen.
const KEY = 'tam-demo-v6';
const day = 864e5;
const iso = (d) => new Date(d).toISOString();

function L(id, owner, title, type, price, plz, ort, adresse, m2, zimmer, bk, frei, hwb, fgee, img, text, created, status = 'aktiv', kategorie = 'wohnung') {
  // img: Bildname, dazu kommen automatisch zwei Ausschnitte (…-a, …-b) als weitere Fotos zum Durchtippen
  const imgs = Array.isArray(img) ? img : [img, img + '-a', img + '-b'];
  return { id, owner, title, type, kategorie, price, plz, ort, adresse, m2, zimmer, bk, frei, hwb, fgee, img: imgs.map((n) => 'img/' + n + '.jpg'), text, created: iso(created), status };
}
const SEED = () => ({
  settings: { feeRent: 0.99, feeBuy: 0.99, passes: { tag: 2.9, woche: 4.9, monat: 9.9 }, approve: true, freeUnlock: false },
  users: [
    { id: 'u1', name: 'Maria Hofer', email: 'maria.hofer@beispiel.at', phone: '+43 660 555 0142', role: 'owner', created: iso('2026-11-02') },
    { id: 'u2', name: 'Thomas Berger', email: 't.berger@beispiel.at', phone: '+43 676 555 0188', role: 'owner', created: iso('2026-11-10') },
    { id: 'u3', name: 'Lisa Novak', email: 'lisa.novak@beispiel.at', phone: '+43 699 555 0117', role: 'seeker', created: iso('2026-11-21') },
    { id: 'u9', name: 'TAM Admin', email: 'admin@tamteam.at', phone: '', role: 'admin', created: iso('2026-11-01') },
  ],
  listings: [
    L('l1', 'u1', 'Helle Familienwohnung mit Balkon', 'miete', 1690, '1190', 'Wien', 'Krottenbachstraße 41/7', 92, 4, 310, '01.02.2027', 38, 0.82, 'familienwohnung', 'Ruhige, sonnige Wohnung im 3. Stock mit Lift. Offene Wohnküche, zwei Kinderzimmer, Balkon in den Innenhof. Volksschule und Straßenbahn 38 in 5 Gehminuten.', '2026-12-08'),
    L('l2', 'u2', 'Moderne Starterwohnung', 'miete', 690, '1160', 'Wien', 'Thaliastraße 120/14', 38, 1, 140, 'sofort', 52, 0.95, 'starterwohnung', 'Kompakte Neubauwohnung mit Einbauküche und kleinem Balkon. Ideal für Singles oder Studierende. U3 Ottakring ums Eck.', '2026-12-09'),
    L('l3', 'u1', 'Penthouse mit Domblick', 'kauf', 1890000, '1040', 'Wien', 'Wiedner Hauptstraße 22/DG', 168, 4, 0, 'nach Vereinbarung', 24, 0.71, 'penthouse', 'Dachgeschoß mit 70 m² Terrasse und Blick über die Innenstadt. Raumhohe Verglasung, Fußbodenheizung, zwei Garagenplätze.', '2026-12-06'),
    L('l4', 'u2', 'Einfamilienhaus mit Garten', 'kauf', 690000, '3400', 'Klosterneuburg', 'Am Weinberg 8', 142, 5, 0, 'Sommer 2027', 61, 0.9, 'einfamilienhaus', 'Gepflegtes Haus auf 620 m² Grund, ruhige Siedlungslage, Garten mit Terrasse und Blick ins Grüne. Keller, Carport, Photovoltaik.', '2026-12-05', 'aktiv', 'haus'),
    L('l5', 'u1', '2-Zimmer-Wohnung mit Loggia', 'miete', 890, '8010', 'Graz', 'Leonhardstraße 75/9', 58, 2, 190, '01.01.2027', 45, 0.88, 'wohnanlage', 'Gepflegte Wohnanlage mit begrünten Balkonen. Wohnzimmer mit Loggia, getrenntes Schlafzimmer, Kellerabteil.', '2026-12-04'),
    L('l6', 'u2', 'Architektenvilla am See', 'kauf', 2950000, '4810', 'Gmunden', 'Seeleiten 3', 280, 6, 0, 'nach Vereinbarung', 29, 0.68, 'premiumvilla', 'Moderne Villa mit Pool und Bergpanorama. Offene Wohnebene, Wellnessbereich, Doppelgarage, 1.400 m² Grund.', '2026-12-03', 'aktiv', 'haus'),
    L('l7', 'u1', 'Stilvolles Stadthaus', 'kauf', 1450000, '1180', 'Wien', 'Gentzgasse 9', 210, 7, 0, 'Frühling 2027', 74, 1.05, 'stadthaus', 'Gründerzeithaus mit Stuck, Flügeltüren und Garten. Drei Ebenen, ausgebautes Dachgeschoß, Sanierung 2019.', '2026-12-02', 'aktiv', 'haus'),
    L('l8', 'u2', 'Gartenwohnung in Mödling', 'miete', 1290, '2340', 'Mödling', 'Hauptstraße 5/1', 74, 3, 240, '01.03.2027', 55, 0.9, 'einfamilienhaus', 'Erdgeschoß mit eigenem Gartenanteil.', '2026-12-07', 'pruefung'),
    L('l9', 'u1', 'Repräsentatives Büro mit Terrasse', 'miete', 3200, '1010', 'Wien', 'Kärntner Ring 4/5', 145, 5, 620, 'sofort', 31, 0.74, ['penthouse-b', 'penthouse', 'penthouse-a'], 'Helles Büro im 6. Stock mit Dachterrasse und Blick auf den Stephansdom. Fünf Räume, Besprechungsraum, Teeküche, Glasfaser. U1/U2 Karlsplatz 3 Minuten.', '2026-12-09', 'aktiv', 'buero'),
    L('l10', 'u2', 'Büro im Gründerzeithaus', 'miete', 1450, '1070', 'Wien', 'Neubaugasse 31/2', 82, 3, 260, '01.01.2027', 66, 1.02, ['stadthaus-a', 'stadthaus', 'stadthaus-b'], 'Drei Altbau-Räume mit Flügeltüren im Mezzanin, ideal für Agentur, Kanzlei oder Praxis. Eigenes WC, Teeküche, Fahrradraum.', '2026-12-08', 'aktiv', 'buero'),
    L('l11', 'u1', 'Geschäftslokal mit Schaufenster', 'kauf', 420000, '5020', 'Salzburg', 'Linzer Gasse 18', 96, 3, 0, 'sofort', 58, 0.97, ['wohnanlage-b', 'wohnanlage', 'wohnanlage-a'], 'Erdgeschoß-Lokal in Toplage nahe der Altstadt, große Fensterfront, Lager im Keller. Für Büro, Praxis oder Geschäft.', '2026-12-01', 'aktiv', 'buero'),
    L('l12', 'u2', 'Dachgeschoß-Wohnung mit Weitblick', 'miete', 1980, '1030', 'Wien', 'Landstraßer Hauptstraße 99/DG', 104, 3, 330, 'sofort', 28, 0.76, ['penthouse-a', 'penthouse', 'penthouse-b'], 'Ausgebautes Dachgeschoß mit Terrasse, offenem Wohnbereich und Klimaanlage. U3 Rochusgasse vor der Tür.', '2026-12-09'),
    L('l13', 'u1', 'Gemütliche Garçonnière', 'miete', 560, '4020', 'Linz', 'Herrenstraße 12/6', 32, 1, 110, 'sofort', 61, 1.0, ['starterwohnung-b', 'starterwohnung', 'starterwohnung-a'], 'Kleine, helle Wohnung mit Kochnische und französischem Balkon. Zur Landstraße 3 Minuten zu Fuß.', '2026-12-07'),
    L('l14', 'u2', 'Familienhaus mit Pool', 'miete', 2600, '2380', 'Perchtoldsdorf', 'Sonnbergstraße 14', 165, 5, 280, '01.02.2027', 49, 0.86, ['premiumvilla-a', 'premiumvilla', 'premiumvilla-b'], 'Modernes Haus mit Pool, Garten und zwei Terrassen. Vier Schlafzimmer, Doppelgarage, Schule und Bahn in der Nähe.', '2026-12-06', 'aktiv', 'haus'),
    L('l15', 'u1', '3-Zimmer-Wohnung beim Augarten', 'kauf', 435000, '1020', 'Wien', 'Obere Augartenstraße 40/12', 78, 3, 0, 'sofort', 47, 0.89, ['familienwohnung-b', 'familienwohnung', 'familienwohnung-a'], 'Sonnige Eckwohnung mit Balkon, saniert 2024, Parkettböden. Augarten und Karmelitermarkt ums Eck.', '2026-12-05'),
    L('l16', 'u2', 'Stadtwohnung in Innsbruck', 'miete', 1150, '6020', 'Innsbruck', 'Anichstraße 22/4', 64, 2, 210, '01.01.2027', 43, 0.85, ['wohnanlage-a', 'wohnanlage', 'wohnanlage-b'], 'Neubauwohnung mit Bergblick, Loggia und Tiefgaragenplatz. Uni und Altstadt zu Fuß erreichbar.', '2026-12-04'),
    L('l17', 'u1', 'Haus am Stadtrand', 'kauf', 540000, '8044', 'Graz', 'Mariatroster Straße 210', 128, 5, 0, 'Frühling 2027', 70, 1.0, ['einfamilienhaus-a', 'einfamilienhaus', 'einfamilienhaus-b'], 'Einfamilienhaus mit sonnigem Garten, Wintergarten und Werkstatt im Keller. Ruhige Lage, Bus ins Zentrum in 20 Minuten.', '2026-12-03', 'aktiv', 'haus'),
    L('l18', 'u2', 'Kompakte Anlegerwohnung', 'kauf', 219000, '1100', 'Wien', 'Favoritenstraße 180/9', 41, 1.5, 0, 'vermietet', 50, 0.93, ['starterwohnung-a', 'starterwohnung', 'starterwohnung-b'], 'Neubau 2021, Balkon, Einbauküche. Derzeit befristet vermietet, ideal als Vorsorgewohnung. U1 Reumannplatz.', '2026-12-02'),
  ],
  unlocks: [
    { id: 'k1', user: 'u3', listing: 'l1', pass: false, title: 'Helle Familienwohnung mit Balkon', amount: 0.99, method: 'EPS', ts: iso('2026-12-04T18:12:00') },
    { id: 'k2', user: 'u3', listing: 'l5', pass: false, title: '2-Zimmer-Wohnung mit Loggia', amount: 0.99, method: 'Karte', ts: iso('2026-12-05T09:40:00') },
  ],
  messages: [
    { id: 'm1', listing: 'l1', seeker: 'u3', from: 'u3', text: 'Guten Tag, ist eine Besichtigung am Samstag möglich?', ts: iso('2026-12-04T18:20:00') },
    { id: 'm2', listing: 'l1', seeker: 'u3', from: 'u1', text: 'Hallo Frau Novak, gerne, Samstag 10 Uhr passt.', ts: iso('2026-12-04T20:05:00') },
  ],
  agents: [
    { id: 'a1', user: 'u3', type: 'miete', ort: 'Wien', maxPrice: 1500, minZimmer: 2, minM2: null, active: true, created: iso('2026-12-01') },
  ],
  session: null,
});

export function create() {
  let D;
  try { D = JSON.parse(localStorage.getItem(KEY)) || SEED(); } catch { D = SEED(); }
  D.agents = D.agents || [];
  if (!D.settings.passes) D.settings.passes = { tag: 2.9, woche: 4.9, monat: 9.9 };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(D)); }
    catch { throw new Error('Browser-Speicher voll: bitte weniger oder kleinere Fotos verwenden.'); }
  };
  const uid = (p) => p + Math.random().toString(36).slice(2, 9);
  const me = () => D.users.find((u) => u.id === D.session) || null;
  const user = (id) => D.users.find((u) => u.id === id) || { name: 'Gelöscht', email: '', phone: '' };
  const need = () => { const u = me(); if (!u) throw new Error('Bitte zuerst anmelden.'); if (u.blocked) throw new Error('Dieses Konto ist gesperrt.'); return u; };
  const hasPass = (u) => D.unlocks.some((k) => k.user === u.id && k.pass && k.until > Date.now());
  const access = (l, u) => !!u && (u.role === 'admin' || u.id === l.owner || hasPass(u) || D.unlocks.some((k) => k.user === u.id && k.listing === l.id));

  return {
    mode: 'demo',
    async init() {},
    onAuth() {},
    onRecovery() {},
    async load() {
      const u = me();
      const isAdm = u?.role === 'admin';
      const listings = D.listings
        .filter((l) => l.status === 'aktiv' || (u && (l.owner === u.id || isAdm)))
        .map((l) => {
          const ok = access(l, u), o = user(l.owner);
          const base = { id: l.id, owner: l.owner, type: l.type, kategorie: l.kategorie || 'wohnung', m2: l.m2, zimmer: l.zimmer, price: l.price, plz: l.plz, ort: l.ort, hwb: l.hwb, fgee: l.fgee, img: l.img, status: l.status, created: l.created, unlocked: ok };
          const det = ok ? { title: l.title, adresse: l.adresse, bk: l.bk, frei: l.frei, text: l.text, contact: { name: o.name, phone: o.phone, email: o.email } } : {};
          const cnt = u && (l.owner === u.id || isAdm) ? { unlockCount: D.unlocks.filter((k) => k.listing === l.id).length } : {};
          return { ...base, ...det, ...cnt };
        });
      const mineL = u ? D.listings.filter((l) => l.owner === u.id).map((l) => l.id) : [];
      return {
        settings: { ...D.settings },
        me: u ? { ...u } : null,
        listings,
        unlocks: u ? D.unlocks.filter((k) => isAdm || k.user === u.id).map((k) => ({ ...k })) : [],
        messages: u ? D.messages.filter((m) => m.seeker === u.id || mineL.includes(m.listing))
          .map((m) => ({ ...m, fromName: user(m.from).name, seekerName: user(m.seeker).name })) : [],
        users: isAdm ? D.users.map((x) => ({ ...x })) : [],
        agents: u ? D.agents.filter((a) => a.user === u.id).map((a) => ({ ...a })) : [],
      };
    },
    async signUp({ name, phone, email, role }) {
      email = email.toLowerCase();
      if (D.users.some((x) => x.email.toLowerCase() === email)) throw new Error('Diese E-Mail ist schon registriert.');
      const u = { id: uid('u'), name, email, phone, role: role === 'owner' ? 'owner' : 'seeker', created: iso(Date.now()) };
      D.users.push(u); D.session = u.id; save();
      return { needsConfirm: false };
    },
    async signIn(email) {
      const u = D.users.find((x) => x.email.toLowerCase() === email.toLowerCase());
      if (!u) throw new Error('Kein Konto mit dieser E-Mail gefunden.');
      if (u.blocked) throw new Error('Dieses Konto ist gesperrt.');
      D.session = u.id; save();
    },
    async signInWith(provider) {
      // Demo: tut so, als käme man von Google/Apple zurück
      const names = { google: 'Gabi Google', apple: 'Anton Apple', microsoft: 'Mia Microsoft', facebook: 'Fritz Facebook' };
      const email = `demo.${provider}@beispiel.at`;
      let u = D.users.find((x) => x.email === email);
      if (!u) { u = { id: uid('u'), name: names[provider] || 'Demo', email, phone: '', role: 'seeker', created: iso(Date.now()) }; D.users.push(u); }
      D.session = u.id; save();
      return { done: true };
    },
    async signOut() { D.session = null; save(); },
    async deleteAccount() {
      const u = need();
      D.users = D.users.filter((x) => x.id !== u.id);
      D.listings = (D.listings || []).filter((l) => l.owner !== u.id);
      D.session = null; save();
    },
    async resetPassword() { throw new Error('Im Demo-Modus gibt es keine Passwörter.'); },
    async setPassword() {},
    async updateProfile(p) {
      const u = need();
      if (p.name != null) u.name = p.name;
      if (p.phone != null) u.phone = p.phone;
      if (p.role === 'owner' && u.role === 'seeker') u.role = 'owner';
      save();
    },
    async saveListing(data, images, id) {
      const u = need();
      const status = D.settings.approve && u.role !== 'admin' ? 'pruefung' : 'aktiv';
      if (id) {
        const l = D.listings.find((x) => x.id === id && (x.owner === u.id || u.role === 'admin'));
        if (!l) throw new Error('Inserat nicht gefunden.');
        const before = JSON.stringify(l);
        Object.assign(l, data, { img: images.length ? images : l.img, status: u.role === 'admin' ? l.status : status });
        try { save(); } catch (e) { Object.assign(l, JSON.parse(before)); throw e; }
        return l.status;
      }
      const l = { id: uid('l'), owner: u.id, ...data, img: images.length ? images : ['img/starterwohnung.jpg'], created: iso(Date.now()), status };
      D.listings.push(l);
      try { save(); } catch (e) { D.listings.pop(); throw e; }
      return status;
    },
    async deleteListing(id) {
      const u = need();
      D.listings = D.listings.filter((l) => !(l.id === id && (l.owner === u.id || u.role === 'admin')));
      D.unlocks.forEach((k) => { if (k.listing === id) k.listing = null; });
      save();
    },
    async buy(listingId, plan, method) {
      const PL = { tag: ['Tagespass', 1], woche: ['Wochenpass', 7], monat: ['Monatspass', 30] }, pass = PL[plan];
      const u = need();
      const s = D.settings;
      if (pass) D.unlocks.push({ id: uid('k'), user: u.id, listing: null, pass: true, title: pass[0], amount: s.freeUnlock ? 0 : s.passes[plan], method: s.freeUnlock ? 'Testbetrieb' : method, ts: iso(Date.now()), until: Date.now() + pass[1] * day });
      else {
        const l = D.listings.find((x) => x.id === listingId);
        D.unlocks.push({ id: uid('k'), user: u.id, listing: l.id, pass: false, title: l.title, amount: s.freeUnlock ? 0 : (l.type === 'kauf' ? s.feeBuy : s.feeRent), method: s.freeUnlock ? 'Testbetrieb' : method, ts: iso(Date.now()) });
      }
      save();
      return { done: true };
    },
    async sendMessage(listing, seeker, text) {
      const u = need();
      D.messages.push({ id: uid('m'), listing, seeker, from: u.id, text, ts: iso(Date.now()) });
      save();
    },
    async saveAgent(a) {
      const u = need();
      if (D.agents.filter((x) => x.user === u.id).length >= 10) throw new Error('Höchstens 10 Traumwohnung-Alarme pro Konto.');
      D.agents.push({ id: uid('a'), user: u.id, ...a, active: true, created: iso(Date.now()) }); save();
    },
    async setAgentActive(id, on) { const u = need(); const a = D.agents.find((x) => x.id === id && x.user === u.id); if (a) a.active = !!on; save(); },
    async unsubscribeAgent() { return { ok: true, found: true }; },
    async deleteAgent(id) { const u = need(); D.agents = D.agents.filter((x) => !(x.id === id && x.user === u.id)); save(); },
    async setListingStatus(id, st) { D.listings.find((l) => l.id === id).status = st; save(); },
    async setBlocked(id, b) { user(id).blocked = b; save(); },
    async saveSettings(s) { D.settings = { ...D.settings, ...s }; save(); },
    demo: {
      users: () => D.users.filter((x) => x.role !== 'admin' || x.id === D.session),
      current: () => D.session,
      async switchTo(id) { D.session = id || null; save(); },
      async reset() { D = SEED(); save(); },
    },
  };
}
