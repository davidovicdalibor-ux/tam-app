# TAM Immobilien – App für Android und iPhone

Die App ist die **Handy-Ansicht von tamteam.at als echte App**: gleiche Oberfläche, gleiche Funktionen
(Wischen, Traumimmobilien, Filter, Freischalten und Pässe, Inserieren mit Fotos, Nachrichten,
Traumwohnung-Alarm, Konto, Admin über #admin). Sie arbeitet mit derselben Datenbank (Supabase) wie die Website.
Wer sich in der App anmeldet, sieht dieselben Freischaltungen wie auf der Website und umgekehrt.

Technik: Capacitor (die Website-Dateien liegen in der App, dazu ein kleiner Teil für das Handy).
App-Kennung: `at.tamteam.app` · Name: TAM Immobilien

---

## 1. Einmalig in Supabase einstellen (ca. 5 Minuten)

1. **Anmeldung mit Google in der App erlauben**
   Supabase → Authentication → URL Configuration → *Redirect URLs* → **Add URL**:
   `at.tamteam.app://login` → Speichern.
2. **Konto löschen** (Pflicht für App Store und Google Play)
   Supabase → SQL Editor → Inhalt von `supabase/konto-loeschen.sql` einfügen → Run.
   Danach gibt es unter *Mein Konto* den Knopf **Konto löschen** (auch auf der Website, sobald das nächste Website-Update hochgeladen ist).
3. **Nach dem Bezahlen auf tamteam.at zurück** (erst wichtig, wenn Stripe läuft)
   Supabase → Edge Functions → Secrets → `SITE_URL` = `https://tamteam.at`

## 2. Android-Testversion aufs Handy

1. Die Datei `TAM-Android-Testversion.apk` aufs Android-Handy laden (z. B. per Mail oder Google Drive).
2. Antippen → „Installation aus unbekannten Quellen erlauben“ bestätigen → Installieren.
3. Die App heißt „TAM Immobilien“ und hat das blaue TAM-Symbol.

Eine iPhone-Testversion geht erst mit Apple-Entwicklerkonto (siehe 4.), dann über TestFlight.

## 3. Google Play Store

- **Google Play Console** anlegen: https://play.google.com/console – einmalig 25 US-$.
  Am besten als **Organisation** (TAM GmbH). Dafür braucht es eine kostenlose **D-U-N-S-Nummer** der Firma.
  (Bei einem Privatkonto verlangt Google vorher 14 Tage Test mit 12 Testern.)
- Im Store-Eintrag nötig: Kurzbeschreibung, Screenshots, Datenschutz-Link `https://tamteam.at/datenschutz.html`,
  Formular „Datensicherheit“, Link zum Konto-Löschen.
- Die fertige Store-Datei (AAB) wird mit einem eigenen Schlüssel signiert – das richte ich ein, sobald das Konto da ist.

## 4. Apple App Store (iPhone/iPad)

- **Apple Developer Program**: https://developer.apple.com/programs/ – 99 €/Jahr, als Organisation mit D-U-N-S-Nummer.
- Apple verlangt: Wer „Mit Google anmelden“ anbietet, muss auch **„Mit Apple anmelden“** anbieten.
  Das ist im Code schon vorbereitet; es muss nur in Supabase eingeschaltet werden (mit dem Apple-Konto).
- Gebaut wird die iPhone-App in der Cloud auf einem Mac (GitHub). Ein eigener Mac ist nicht nötig.

## 5. Wichtig vor der Store-Veröffentlichung: Bezahlen in der App

Apple und Google verlangen für **digitale Inhalte** (hier: Freischalten von Details/Kontakt, Pässe)
normalerweise ihre eigene In-App-Bezahlung (Gebühr meist 15 % für kleine Firmen).
In der EU gibt es Ausnahmen, mit denen man auf die eigene Bezahlseite (Stripe) verlinken darf, aber auch dort mit Gebühren.
Die App nutzt im Moment dieselbe Stripe-Bezahlung wie die Website (öffnet sich im Browser).
**Das muss vor dem Einreichen entschieden werden.** Die Testversion funktioniert so schon.

## 6. Updates

Ändert sich die Website, wird die App neu gebaut: Ordner `web/` ersetzen, dann baut GitHub automatisch
eine neue Version. Für die Stores muss jede neue Version neu hochgeladen werden (Versionsnummer +1).

## Dateien

- `web/` – Website (wie auf tamteam.at)
- `app-extra/config.js` – Einstellungen nur für die App (Live-Datenbank, Login-Arten)
- `app-extra/app-native.js` – Handy-Teil: Google-Login im Browser, Bezahlen, Zurück-Taste, externe Links
- `app-extra/app.css` – Platz für Notch/Statusleiste
- `scripts/build-www.mjs` – baut aus `web/` den App-Inhalt
- `android/`, `ios/` – die beiden Apps
- `assets/` – App-Symbol und Startbild (Quelle für alle Größen)
- `.github/workflows/app-bauen.yml` – automatisches Bauen in der Cloud

Produziert von ELEVEN Consulting.
