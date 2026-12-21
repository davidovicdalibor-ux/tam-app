// ============================================================
//  TAM Immobilien – Einstellungen für die HANDY-APP (Android/iOS)
//  Diese Datei ersetzt beim Bauen die config.js der Website.
// ============================================================
window.TAM_CONFIG = {
  modus: 'live',
  supabaseUrl: 'https://njwtmcdnnhxxhvyfujua.supabase.co',
  supabaseKey: 'sb_publishable_03xMAiYLcFCHgLe7ld2bzw_zvUDilwQ', // öffentlicher Schlüssel, darf in der App stehen

  // Für den App Store (iPhone) muss neben Google auch "Mit Apple anmelden" angeboten werden (Apple-Regel 4.8).
  // Sobald Apple-Login in Supabase eingerichtet ist: ['google', 'apple']
  anmeldung: ['google'],

  farbe: 'rita',
  signal: 'gelb',

  // Instagram-Konto für "Folge uns auf Instagram" ('' = ausblenden)
  instagram: 'tamteam2027',

  // Wohin Links aus E-Mails (Bestätigen, Passwort vergessen) führen
  siteUrl: 'https://tamteam.at/',
};
