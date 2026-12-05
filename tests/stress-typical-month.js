/* Stresstest (Plus) rechnet mit einem typischen Monat, nicht mit dem halben laufenden Monat.
   Daten wie aus dem Kontoauszug: in den 3 abgeschlossenen Vormonaten je Gehalt 3.000 €, Miete 1.000 €, Karte 500 € (alles Einzelbuchungen).
   Im laufenden Monat erst eine Kartenzahlung von 100 € (Gehalt kommt erst am 25.).
   Erwartet: Einkommen normal 3.000 €, Ausgaben 1.500 €; Jobverlust mit 60 % Ersatz = 1.800 € trägt die Ausgaben.
   Vorher rechnete der Stresstest mit 0 € Einkommen und 100 € Ausgaben (laufender Monat). */
const { chromium } = require('playwright'); const plusPreview = require('./plus-preview.js'); const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765';
const pad = n => String(n).padStart(2, '0');
const now = new Date(), ym = k => { const d = new Date(now.getFullYear(), now.getMonth() + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const eur = s => { const m = String(s).match(/([+−-]?)\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?)\s*€/); return m ? (m[1] === '−' || m[1] === '-' ? -1 : 1) * +m[2].replace(/\./g, '').replace(',', '.') : NaN; };
const near = (v, want) => Number.isFinite(v) && Math.abs(v - want) <= 0.51;
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const bad = [];
  if (!(await plusPreview(p))) { console.log('Stresstest übersprungen (kein PLUS_BUNDLE)'); await b.close(); return; }
  await p.goto(BASE + '/app/?lang=de'); await p.waitForTimeout(400); await p.goto(BASE + '/robots.txt');
  await p.evaluate(a => {
    const es = []; let n = 0; const add = (date, amount, type, cat, title) => es.push({ id: 'e' + (n++), title, amount, type, cat, freq: 'once', date, imp: 1 });
    a.full.forEach(m => { add(m + '-25', 3000, 'income', 'Gehalt', 'Firma GmbH'); add(m + '-01', 1000, 'expense', 'Wohnen', 'Vermieter'); add(m + '-10', 500, 'expense', 'Lebensmittel', 'REWE'); });
    add(a.cur + '-02', 100, 'expense', 'Lebensmittel', 'REWE');
    const S = { v: 4, chv: 2, mode: 'own', onboarded: 1, calc: {}, own: { cur: 'EUR', entries: es, debts: [], hold: [], items: [{ id: 'i1', name: 'Tagesgeld', value: 12000, cls: 'Tagesgeld / Notgroschen' }], cache: {} } };
    localStorage.setItem('geldkompass.v3', JSON.stringify(S)); localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); localStorage.setItem('geld-kompass-currency', 'EUR');
  }, { full: [ym(-3), ym(-2), ym(-1)], cur: ym(0) });
  await p.goto(BASE + '/app/?lang=de&s=1#stress');
  let t = '';
  for (let i = 0; i < 40; i++) { t = await p.evaluate(() => (document.getElementById('stressOut') || {}).innerText || ''); if (/Geld rein, Geld raus/.test(t)) break; await p.waitForTimeout(250); }
  const after = label => { const L = t.split('\n'); const i = L.findIndex(x => x.trim() === label); return i < 0 ? '' : L.slice(i + 1, i + 3).join(' '); };
  if (!near(eur(after('Einkommen normal')), 3000)) bad.push('Einkommen normal: ' + after('Einkommen normal') + ' statt 3.000 €');
  if (!near(eur(after('Ausgaben in der Krise')), 1500)) bad.push('Ausgaben in der Krise: ' + after('Ausgaben in der Krise') + ' statt 1.500 €');
  if (!near(eur(after('Einkommen in der Krise')), 1800)) bad.push('Einkommen in der Krise: ' + after('Einkommen in der Krise') + ' statt 1.800 € (60 % von 3.000)');
  // Grafik zeigt den Endstand: 12.000 € Tagesgeld + 24 Monate × 300 € Überschuss (1.800 − 1.500) = 19.200 €
  if (!/Deine Reserve in der Krise\s*19\.200\s€/.test(t)) bad.push('Reserve-Endstand nicht 19.200 €: ' + (t.match(/Deine Reserve in der Krise[^\n]*\n[^\n]*/) || [''])[0]);
  if (!/typischen Monat/.test(t)) bad.push('Hinweis auf den typischen Monat fehlt');
  const q = await p.evaluate(() => { const x = document.querySelector('#stressOut [data-stq="sec"].on'); return x ? x.getAttribute('data-sta') : ''; });
  if (q !== 'norm') bad.push('Einkommensart: "' + q + '" statt "norm" (Gehalt vorhanden, kein Ruhestand)');
  // Zukunft & Szenarien nutzen denselben typischen Monat: Ausgaben 1.500 €, Freiheitsziel 1.500 × 12 / 4 % = 450.000 €
  await p.goto(BASE + '/app/?lang=de&s=2#future');
  let f = '';
  for (let i = 0; i < 40; i++) { f = await p.evaluate(() => (document.getElementById('p-future') || {}).innerText || ''); if (/Startwerte aus deinen Daten/.test(f) && /Ziel: /.test(f)) break; await p.waitForTimeout(250); }
  if (!/Startwerte aus deinen Daten:[^\n]*Ausgaben 1\.500\s€/.test(f)) bad.push('Schneeball-Startwerte: ' + (f.match(/Startwerte aus deinen Daten:[^\n]*/) || ['fehlt'])[0]);
  if (!/Ziel: 450\.000\s€/.test(f)) bad.push('Szenarien-Ziel: ' + (f.match(/Ziel: [^\n]*/) || ['fehlt'])[0]);
  if (errs.length) bad.push('JS-Fehler: ' + errs.join(' | '));
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('Stresstest, Schneeball und Szenarien: typischer Monat aus 3 vollen Monaten statt angebrochenem laufendem Monat');
})().catch(e => { console.error(e); process.exit(1); });
