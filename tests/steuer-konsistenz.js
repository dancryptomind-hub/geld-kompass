/* Steuern nach Wohnsitz: die Länderseiten (DE und EN) und die Übersichtstabellen zeigen genau das, was in data/tax-residence.json steht:
   Spitzensatz, Kapitalertragsatz, Hinweistext, Prüfdatum. Fängt Seiten ab, die nach einer Datenänderung nicht nachgezogen wurden. */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'); const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tax-residence.json'), 'utf8')); const bad = [];
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const idxDe = rd('rechner/steuern-nach-wohnsitz/index.html'), idxEn = rd('en/calculators/taxes-by-residence/index.html');
let n = 0;
Object.keys(D.countries).forEach(code => {
  const v = D.countries[code], sd = D.slugs[code], se = D.slugs_en[code]; if (!sd || !se) { bad.push(code + ': Slug fehlt'); return; }
  const pd = 'rechner/steuern-nach-wohnsitz/' + sd + '/index.html', pe = 'en/calculators/taxes-by-residence/' + se + '/index.html';
  if (!fs.existsSync(path.join(ROOT, pd)) || !fs.existsSync(path.join(ROOT, pe))) { bad.push(code + ': Seite fehlt'); return; }
  const d = rd(pd), e = rd(pe); n++;
  const chk = (name, page, txt) => { if (!page.includes(txt)) bad.push(code + ' ' + name + ': fehlt „' + txt.slice(0, 80) + '“'); };
  // Zahlenwerte stehen in <b class="gold">…</b>; Textwerte („Je nach Ertragsart“) werden anders ausgezeichnet und nur als Text gesucht
  const show = (v0) => /\d/.test(v0) ? '<b class="gold">' + v0 + '</b>' : v0;
  chk('DE Spitzensatz', d, show(v.incomeDisplay[0])); chk('DE Kapital', d, show(v.capitalDisplay[0]));
  chk('EN top rate', e, show(v.incomeDisplay[1])); chk('EN capital', e, show(v.capitalDisplay[1]));
  chk('DE Hinweis', d, v.note[0]); chk('EN note', e, v.note[1]);
  chk('DE Datum', d, '<b>' + v.checked + '</b>'); chk('EN date', e, '<b>' + v.checked + '</b>');
  v.sources.forEach(s => { chk('DE Quelle', d, s.url); chk('EN Quelle', e, s.url); });
  chk('DE Tabelle', idxDe, 'steuern-nach-wohnsitz/' + sd + '/">' + v.name[0] + '</a></td><td class="n">' + v.incomeDisplay[0] + '</td><td class="n">' + v.capitalDisplay[0] + '</td>');
  chk('EN table', idxEn, 'taxes-by-residence/' + se + '/">' + v.name[1].replace(/&/g, '&amp;') + '</a></td><td class="n">' + v.incomeDisplay[1] + '</td><td class="n">' + v.capitalDisplay[1] + '</td>');
});
if (n < 85) bad.push('nur ' + n + ' Länder geprüft');
if (bad.length) { console.error('FEHLER:\n' + bad.slice(0, 40).join('\n') + (bad.length > 40 ? '\n… und ' + (bad.length - 40) + ' weitere' : '')); process.exit(1); }
console.log('Steuerseiten: ' + n + ' Länder, Seiten und Tabellen stimmen mit den Daten überein');
