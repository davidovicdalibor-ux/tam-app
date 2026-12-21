// Live-Modus: echte Datenbank, Login und Fotos über Supabase, Bezahlung über Stripe (Edge Function "checkout").
// Die Supabase-Bibliothek liegt lokal im Ordner vendor/ (kein fremder Server nötig).
function loadLib() {
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/supabase-js-2.120.0.js';
    s.onload = () => ok(window.supabase);
    s.onerror = () => no(new Error('Supabase-Bibliothek konnte nicht geladen werden.'));
    document.head.appendChild(s);
  });
}

const ERR = {
  'Invalid login credentials': 'E-Mail oder Passwort ist falsch.',
  'Email not confirmed': 'Bitte bestätige zuerst deine E-Mail-Adresse (Link in deinem Postfach).',
  'User already registered': 'Diese E-Mail ist schon registriert.',
};
const fail = (error) => { if (error) throw new Error(ERR[error.message] || error.message || 'Unbekannter Fehler'); };

const mapListing = (r) => ({
  id: r.id, owner: r.owner_id, type: r.type, kategorie: r.kategorie || 'wohnung', price: +r.price, plz: r.plz, ort: r.ort,
  hwb: +r.hwb, fgee: +r.fgee, img: r.images || [], status: r.status, created: r.created_at, unlocked: !!r.unlocked,
  // Zimmer und Fläche sind "Hot-Info" und für alle sichtbar, sobald swipe.sql eingespielt ist (vorher nur nach Freischalten)
  ...(r.m2 != null ? { m2: +r.m2 } : {}), ...(r.zimmer != null ? { zimmer: +r.zimmer } : {}),
  ...(r.unlocked ? {
    title: r.title, adresse: r.adresse, bk: +r.bk, frei: r.frei, text: r.beschreibung,
    contact: { name: r.contact_name, phone: r.contact_phone, email: r.contact_email },
  } : {}),
  ...(r.unlock_count != null ? { unlockCount: +r.unlock_count } : {}),
});
const mapUser = (p) => p && ({ id: p.id, name: p.name, email: p.email, phone: p.phone, role: p.role, blocked: p.blocked, created: p.created_at });
const mapUnlock = (k) => ({
  id: k.id, user: k.user_id, listing: k.listing_id, pass: k.kind === 'pass', title: k.title, amount: +k.amount,
  method: k.method, ts: k.created_at, until: k.valid_until ? Date.parse(k.valid_until) : 0,
});
const mapAgent = (a) => ({
  id: a.id, user: a.user_id, type: a.type, ort: a.ort || '', maxPrice: a.max_price != null ? +a.max_price : null,
  minZimmer: a.min_zimmer != null ? +a.min_zimmer : null, minM2: a.min_m2 != null ? +a.min_m2 : null, active: a.active, created: a.created_at,
});
const AGENT_MISSING = 'Der Traumwohnung-Alarm ist noch nicht eingerichtet: bitte suchagent.sql in Supabase ausführen (siehe ANLEITUNG.md).';
const mapMsg = (m) => ({ id: m.id, listing: m.listing_id, seeker: m.seeker_id, from: m.sender_id, text: m.body, ts: m.created_at, fromName: m.sender_name, seekerName: m.seeker_name });

async function toBlob(dataUrl) { return (await fetch(dataUrl)).blob(); }
// 800-px-Vorschau für Karten und Listen (lädt am Handy viel schneller als das große Foto)
function thumbBlob(dataUrl) {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => {
      const k = Math.min(1, 800 / Math.max(i.width, i.height)), c = document.createElement('canvas');
      c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? ok(b) : no(new Error('Vorschau fehlgeschlagen'))), 'image/jpeg', 0.75);
    };
    i.onerror = () => no(new Error('Foto konnte nicht gelesen werden'));
    i.src = dataUrl;
  });
}

export async function create(C) {
  const APP = window.TAM_APP; // gesetzt nur in der Handy-App (Android/iOS), sonst leer
  const sb = (await loadLib()).createClient(C.supabaseUrl, C.supabaseKey, APP ? { auth: { flowType: 'pkce', detectSessionInUrl: false } } : undefined);
  // Links in E-Mails (Bestätigen, Passwort) führen in der App auf die Website, weil die App keine Internet-Adresse hat
  const here = () => (APP ? C.siteUrl || 'https://tamteam.at/' : location.origin + location.pathname);
  if (APP) APP.onLoginLink = async (code) => { const { error } = await sb.auth.exchangeCodeForSession(code); fail(error); };
  let session = null, authCb = () => {}, recCb = () => {}, last = null;
  const uid = () => session?.user?.id;
  const need = () => { if (!uid()) throw new Error('Bitte zuerst anmelden.'); return uid(); };

  return {
    mode: 'live',
    async init() {
      const { data } = await sb.auth.getSession();
      session = data.session;
      sb.auth.onAuthStateChange((ev, s) => {
        const changed = (s?.user?.id || null) !== (session?.user?.id || null);
        session = s;
        // Kein await hier drin (Supabase-Empfehlung) – darum setTimeout
        if (ev === 'PASSWORD_RECOVERY') setTimeout(recCb, 0);
        if (changed || ev === 'USER_UPDATED') setTimeout(authCb, 0);
      });
    },
    onAuth(cb) { authCb = cb; },
    onRecovery(cb) { recCb = cb; },

    async load() {
      const id = uid();
      const [st, feed, prof] = await Promise.all([
        sb.from('settings').select('*').eq('id', 1).single(),
        sb.rpc('listings_feed'),
        id ? sb.from('profiles').select('*').eq('id', id).single() : Promise.resolve({ data: null }),
      ]);
      fail(st.error); fail(feed.error);
      const me = mapUser(prof.data);
      const isAdm = me?.role === 'admin' && !me.blocked;
      const [un, ms, us, ag] = await Promise.all([
        id ? sb.from('unlocks').select('*').order('created_at', { ascending: false }).limit(isAdm ? 1000 : 200) : Promise.resolve({ data: [] }),
        id ? sb.rpc('messages_feed') : Promise.resolve({ data: [] }),
        isAdm ? sb.from('profiles').select('*').order('created_at') : Promise.resolve({ data: [] }),
        // Suchagenten: fehlt die Tabelle noch (suchagent.sql nicht ausgeführt), läuft die Seite trotzdem normal weiter
        id ? sb.from('search_agents').select('*').eq('user_id', id).order('created_at') : Promise.resolve({ data: [] }),
      ]);
      const s = st.data;
      last = {
        settings: {
          feeRent: +s.fee_rent, feeBuy: +s.fee_buy, approve: s.approve, freeUnlock: s.free_unlock,
          // Fehlen die neuen Spalten noch (passes.sql nicht ausgeführt), gelten die Standardpreise
          passes: { tag: +(s.pass_day_price ?? 2.9), woche: +(s.pass_week_price ?? s.pass_price ?? 4.9), monat: +(s.pass_month_price ?? 9.9) },
        },
        me,
        listings: (feed.data || []).map(mapListing),
        unlocks: (un.data || []).map(mapUnlock),
        messages: (ms.data || []).map(mapMsg),
        users: (us.data || []).map(mapUser),
        agents: ag.error ? [] : (ag.data || []).map(mapAgent),
      };
      return last;
    },

    async signUp({ name, phone, email, password, role }) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name, phone, role }, emailRedirectTo: here() } });
      fail(error);
      // Supabase meldet bei bereits registrierter E-Mail (mit Bestätigung) einen Benutzer ohne Identitäten
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error(ERR['User already registered']);
      return { needsConfirm: !data.session };
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password }); fail(error);
      const { data } = await sb.auth.getSession(); session = data.session;
    },
    async signInWith(provider) {
      const id = { microsoft: 'azure' }[provider] || provider;
      const { data, error } = await sb.auth.signInWithOAuth({
        provider: id,
        options: APP
          ? { redirectTo: APP.loginRedirect, skipBrowserRedirect: true, scopes: id === 'azure' ? 'email' : undefined }
          : { redirectTo: here(), scopes: id === 'azure' ? 'email' : undefined },
      });
      fail(error); // sonst geht es weiter zur Anmeldeseite von Google/Apple …
      if (APP) await APP.openExternal(data.url); // Google erlaubt die Anmeldung nur im echten Browser, danach geht es zurück in die App
      return { redirect: true };
    },
    async signOut() { await sb.auth.signOut(); session = null; },
    async resetPassword(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: here() }); fail(error); },
    async deleteAccount() {
      const me = need();
      // zuerst eigene Inserate samt Fotos entfernen, dann das Konto selbst (Funktion aus supabase/konto-loeschen.sql)
      for (const l of (last?.listings || []).filter((x) => x.owner === me)) await this.deleteListing(l.id);
      const { error } = await sb.rpc('delete_my_account'); fail(error);
      await sb.auth.signOut(); session = null;
    },
    async setPassword(password) { const { error } = await sb.auth.updateUser({ password }); fail(error); },
    async updateProfile(p) {
      const id = need(), row = {};
      if (p.name != null) row.name = p.name;
      if (p.phone != null) row.phone = p.phone;
      if (p.role === 'owner') row.role = 'owner';
      const { error } = await sb.from('profiles').update(row).eq('id', id); fail(error);
    },

    async saveListing(data, images, id) {
      const me = need();
      const urls = [];
      for (const img of images) {
        if (!img.startsWith('data:')) { urls.push(img); continue; }
        const base = `${me}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, path = base + '.jpg';
        const opt = { contentType: 'image/jpeg', cacheControl: '31536000' };
        const up = await sb.storage.from('fotos').upload(path, await toBlob(img), opt);
        fail(up.error);
        const th = await sb.storage.from('fotos').upload(base + '-800.jpg', await thumbBlob(img), opt);
        fail(th.error);
        urls.push(sb.storage.from('fotos').getPublicUrl(path).data.publicUrl);
      }
      const row = {
        type: data.type, title: data.title, price: data.price, plz: data.plz, ort: data.ort, adresse: data.adresse,
        m2: data.m2, zimmer: data.zimmer, bk: data.bk, frei: data.frei, hwb: data.hwb, fgee: data.fgee, beschreibung: data.text,
      };
      if (urls.length) row.images = urls;
      if (data.kategorie) row.kategorie = data.kategorie;
      const send = (r) => (id
        ? sb.from('listings').update(r).eq('id', id).select('status').single()
        : sb.from('listings').insert({ ...r, owner_id: me, images: urls }).select('status').single());
      let { data: res, error } = await send(row);
      // swipe.sql noch nicht eingespielt? Dann ohne Art (Wohnung/Haus/Büro) speichern, damit nichts verloren geht
      if (error && /kategorie/i.test(error.message || '')) { delete row.kategorie; ({ data: res, error } = await send(row)); }
      fail(error);
      return res.status;
    },
    async deleteListing(id) {
      need();
      const l = last?.listings.find((x) => x.id === id);
      const { error } = await sb.from('listings').delete().eq('id', id); fail(error);
      const marker = '/object/public/fotos/';
      const paths = (l?.img || []).filter((u) => u.includes(marker)).map((u) => decodeURIComponent(u.split(marker)[1]))
        .flatMap((p) => [p, p.replace(/\.jpg$/, '-800.jpg')]);
      if (paths.length) await sb.storage.from('fotos').remove(paths); // Fehler hier sind egal
    },
    async buy(listingId, plan) {
      const pass = plan || null; // 'tag' | 'woche' | 'monat' oder null = nur diese Immobilie
      need();
      if (last?.settings.freeUnlock) {
        const { error } = await sb.rpc('free_unlock_plan', { p_listing: pass ? null : listingId, p_plan: pass || 'one' }); fail(error);
        return { done: true };
      }
      const { data, error } = await sb.functions.invoke('checkout', { body: { listing_id: listingId, pass } });
      if (error) {
        let msg = 'Bezahlung konnte nicht gestartet werden.';
        try { msg = (await error.context.json()).error || msg; } catch { /* egal */ }
        throw new Error(msg);
      }
      if (APP) { await APP.openPayment(data.url); return { redirect: true }; } // Bezahlseite im Browser, danach zurück in die App
      location.href = data.url; // weiter zur sicheren Bezahlseite von Stripe
      return { redirect: true };
    },
    async sendMessage(listing, seeker, text) {
      const { error } = await sb.from('messages').insert({ listing_id: listing, seeker_id: seeker, sender_id: need(), body: text }); fail(error);
    },
    async saveAgent(a) {
      const { error } = await sb.from('search_agents').insert({
        user_id: need(), type: a.type, ort: a.ort || '', max_price: a.maxPrice, min_zimmer: a.minZimmer, min_m2: a.minM2,
      });
      if (error && (error.code === '42P01' || error.code === 'PGRST205')) throw new Error(AGENT_MISSING);
      fail(error);
    },
    async setAgentActive(id, on) { need(); const { error } = await sb.from('search_agents').update({ active: !!on }).eq('id', id); fail(error); },
    async unsubscribeAgent(token) {
      const { data, error } = await sb.functions.invoke('matchmaker', { body: { abmelden: token } });
      if (error) throw new Error('Abbestellen hat nicht geklappt. Du kannst den Alarm auch unter „Mein Konto“ pausieren.');
      return data;
    },
    async deleteAgent(id) { need(); const { error } = await sb.from('search_agents').delete().eq('id', id); fail(error); },
    async setListingStatus(id, st) { const { error } = await sb.from('listings').update({ status: st }).eq('id', id); fail(error); },
    async setBlocked(id, b) { const { error } = await sb.from('profiles').update({ blocked: b }).eq('id', id); fail(error); },
    async saveSettings(s) {
      const { error } = await sb.from('settings').update({
        fee_rent: s.feeRent, fee_buy: s.feeBuy, approve: s.approve, free_unlock: s.freeUnlock,
        pass_day_price: s.passes.tag, pass_week_price: s.passes.woche, pass_month_price: s.passes.monat, pass_price: s.passes.woche,
      }).eq('id', 1);
      fail(error);
    },
  };
}
