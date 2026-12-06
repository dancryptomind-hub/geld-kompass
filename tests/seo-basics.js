/* SEO-Grundlagen für Google und KI-Suche, ohne Browser:
   - llms.txt: H1, Zusammenfassung, jeder Link zeigt auf eine vorhandene Seite
   - robots.txt erlaubt die öffentlichen Seiten und nennt die Sitemap
   - jede indexierbare Seite: ein <title>, Beschreibung, Canonical auf sich selbst, gültige Strukturdaten (JSON-LD)
   - Titel sind eindeutig (je Sprache), Beschreibungen der Steuer-Länderseiten höchstens 165 Zeichen
   - Startseite: Organization und WebSite in den Strukturdaten */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'); const bad = [];
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const pages = walk(ROOT).filter(f => f.endsWith('/index.html')).map(f => path.relative(ROOT, f));
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const dec = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

// llms.txt
const llms = read('llms.txt');
if (!/^# .+/m.test(llms) || !/^> .{60,}/m.test(llms)) bad.push('llms.txt: H1 oder Zusammenfassung fehlt');
const links = [...llms.matchAll(/\]\((https:\/\/geld-kompass\.com\/[^)]*)\)/g)].map(m => m[1]);
if (links.length < 40) bad.push('llms.txt: nur ' + links.length + ' Links');
links.forEach(u => { const rel = u.replace('https://geld-kompass.com/', ''); const f = rel ? path.join(ROOT, rel, 'index.html') : path.join(ROOT, 'index.html'); if (!fs.existsSync(f)) bad.push('llms.txt: Seite fehlt ' + u); });

// robots.txt
const robots = read('robots.txt');
if (!/^User-agent: \*/m.test(robots) || !/^Allow: \/\s*$/m.test(robots) || !/Sitemap: https:\/\/geld-kompass\.com\/sitemap\.xml/.test(robots)) bad.push('robots.txt: Allow oder Sitemap fehlt');
if (/^Disallow: \/\s*$/m.test(robots)) bad.push('robots.txt sperrt die ganze Seite');

// Seiten
const titles = {}; let checked = 0;
pages.forEach(f => {
  if (/^(konto|plus\/danke|go|en\/go|einbinden|tv|werbung|en\/advertising)\//.test(f)) return;
  const s = read(f); const rob = (s.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || ''; if (/noindex/.test(rob)) return; checked++;
  const t = (s.match(/<title>(.*?)<\/title>/s) || [])[1]; if (!t) { bad.push(f + ': kein title'); return; }
  const lang = f.startsWith('en/') ? 'en' : 'de'; (titles[lang + '|' + dec(t)] = titles[lang + '|' + dec(t)] || []).push(f);
  const d = (s.match(/<meta name="description" content="([^"]*)"/) || [])[1]; if (!d) bad.push(f + ': keine Beschreibung');
  const c = (s.match(/<link rel="canonical" href="([^"]*)"/) || [])[1]; const want = 'https://geld-kompass.com/' + f.replace(/index\.html$/, '');
  if (!c) bad.push(f + ': kein Canonical'); else if (c !== want) bad.push(f + ': Canonical ' + c + ' ≠ ' + want);
  [...s.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].forEach(m => { try { JSON.parse(m[1]); } catch (e) { bad.push(f + ': ungültiges JSON-LD'); } });
  if (/steuern-nach-wohnsitz\/[^/]+\/index\.html$|taxes-by-residence\/[^/]+\/index\.html$/.test(f) && d && dec(d).length > 165) bad.push(f + ': Beschreibung ' + dec(d).length + ' Zeichen');
});
Object.keys(titles).forEach(k => { if (titles[k].length > 1) bad.push('Doppelter Titel „' + k.split('|')[1].slice(0, 60) + '“: ' + titles[k].slice(0, 3).join(', ')); });
if (checked < 200) bad.push('nur ' + checked + ' Seiten geprüft');

// Startseite
const home = read('index.html'); const types = [...home.matchAll(/"@type": ?"([A-Za-z]+)"/g)].map(m => m[1]);
['Organization', 'WebSite'].forEach(t => { if (!types.includes(t)) bad.push('Startseite: ' + t + ' fehlt in den Strukturdaten'); });
if (bad.length) { console.error('FEHLER:\n' + bad.slice(0, process.env.ALL ? 1e9 : 40).join('\n') + (bad.length > 40 && !process.env.ALL ? '\n… und ' + (bad.length - 40) + ' weitere' : '')); process.exit(1); }
console.log('SEO: ' + checked + ' Seiten, llms.txt mit ' + links.length + ' Links, Canonical, Titel einmalig, Strukturdaten gültig');
