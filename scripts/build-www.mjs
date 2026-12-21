// Baut den Ordner www/ für die App aus der Website (../tam-plattform/web oder Pfad als 1. Argument).
// - kopiert alle Website-Dateien
// - ersetzt config.js durch app-extra/config.js (Live-Daten)
// - hängt app-native.js und app.css in jede HTML-Seite ein
import { cpSync, rmSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(process.argv[2] || process.env.TAM_WEB || join(root, 'web'));
const out = join(root, 'www');
if (!existsSync(join(src, 'index.html'))) { console.error('Website nicht gefunden in ' + src); process.exit(1); }

if (resolve(src) === out) { console.error('Quelle und Ziel dürfen nicht gleich sein'); process.exit(1); }
rmSync(out, { recursive: true, force: true });
const skip = new Set(['robots.txt', 'sitemap.xml', 'llms.txt', '.htaccess']);
cpSync(src, out, { recursive: true, dereference: true });
for (const f of skip) rmSync(join(out, f), { force: true }); // nur für Suchmaschinen, in der App unnötig
for (const f of ['config.js', 'app-native.js', 'app.css']) cpSync(join(root, 'app-extra', f), join(out, f));

const head = '<link rel="stylesheet" href="app.css"><script src="app-native.js"></script>';
for (const f of readdirSync(out).filter((n) => n.endsWith('.html'))) {
  let h = readFileSync(join(out, f), 'utf8');
  h = h.replace('</head>', head + '</head>');
  writeFileSync(join(out, f), h);
}
console.log('www/ gebaut aus ' + src);
