/* Steuer-Cockpit (Plus): Vorabpauschale nach § 18 InvStG und Teilfreistellung für ETF-Ausschüttungen.
   Feste Kurse (kein Netz): Vanguard All-World, 100 Anteile seit Vorjahren, Schlusskurs Dezember Vorjahr 120 €.
   - Kurs heute 130 €: Basisertrag 100 × 120 × Basiszins × 0,7 (Wertzuwachs 1.000 € ist größer), davon 70 % steuerpflichtig (Aktienfonds).
     Bei 3,20 % (2026): 268,80 € → 188 €.
   - Kurs heute 110 € (Verlustjahr): keine Vorabpauschale.
   - Ausschüttung 100 € aus diesem ETF: zählt mit 70 € (30 % Teilfreistellung). */
const { chromium } = require('playwright'); const plusPreview = require('./plus-preview.js'); const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765';
const fs = require('fs'), path = require('path');
const y = new Date().getFullYear(), td = new Date().toISOString().slice(0, 10);
const bzm = fs.readFileSync(path.join(__dirname, '..', 'app', 'index.html'), 'utf8').match(/var BASISZINS=(\{[^}]*\})/);
const BZ = bzm ? JSON.parse(bzm[1].replace(/(\d{4}):/g, '"$1":')) : {}; const bz = BZ[y] || BZ[2026];
const want = Math.round(100 * 120 * bz * 0.7 * 0.7);
(async () => {
  const b = await chromium.launch(); const bad = [];
  if (!(bz > 0)) bad.push('Basiszins nicht gefunden');
  const run = async (today, div) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    if (!(await plusPreview(p))) { await c.close(); return null; }
    await c.route(/finance\/chart\//, r => { const u = r.request().url(); const live = /range=5d/.test(u);
      const ts = [Date.UTC(y - 1, 11, 1) / 1000, Date.UTC(y, 0, 1) / 1000], cl = [120, today];
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ chart: { result: [{ meta: { currency: 'EUR', regularMarketPrice: today, gmtoffset: 0 }, timestamp: live ? [ts[1]] : ts, indicators: { quote: [{ close: live ? [today] : cl }] } }] } }) }); });
    await p.goto(BASE + '/app/?lang=de'); await p.waitForTimeout(400); await p.goto(BASE + '/robots.txt');
    await p.evaluate(a => { const h = { id: 'h1', s: 'VWCE.DE', qty: 100, buy: 100, tx: [{ d: '', k: 'in', q: 100, p: 100 }] }; if (a.div) h.tx.push({ d: a.td, k: 'div', a: 100 });
      localStorage.setItem('geldkompass.v3', JSON.stringify({ v: 4, chv: 2, mode: 'own', onboarded: 1, calc: { taxOpen: 1 }, own: { cur: 'EUR', entries: [], debts: [], items: [], hold: [h], cache: {}, tax: { residence: 'DE' } } }));
      localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); localStorage.setItem('geld-kompass-currency', 'EUR'); }, { td, div });
    await p.goto(BASE + '/app/?lang=de&t=' + today + '#assets');
    let t = '';
    for (let i = 0; i < 40; i++) { t = await p.evaluate(() => (document.getElementById('taxBox') || {}).innerText || ''); if (/Steuer-Cockpit/.test(t) && !/werden geladen/.test(t)) break; await p.waitForTimeout(250); }
    await c.close(); if (errs.length) bad.push('JS-Fehler: ' + errs.join(' | ')); return t;
  };
  const up = await run(130, false);
  if (up === null) { console.log('Steuer-Cockpit übersprungen (kein PLUS_BUNDLE)'); await b.close(); return; }
  const m = up.match(/Geschätzt steuerpflichtig:\s*([\d.]+)\s€/);
  if (!m || +m[1].replace(/\./g, '') !== want) bad.push('Kursplus-Jahr: ' + (m ? m[0] : 'keine Vorabpauschale') + ' statt ' + want + ' €');
  const down = await run(110, false);
  if (/Geschätzt steuerpflichtig/.test(down)) bad.push('Verlustjahr zeigt trotzdem eine Vorabpauschale: ' + (down.match(/Geschätzt steuerpflichtig:[^\n]*/) || [''])[0]);
  const dv = await run(110, true);
  const k = dv.match(/Kapitalerträge \d{4}\s*([\d.]+)\s€/);
  if (!k || +k[1].replace(/\./g, '') !== 70) bad.push('ETF-Ausschüttung 100 €: ' + (k ? k[0].replace(/\s+/g, ' ') : 'Kapitalerträge fehlen') + ' statt 70 € (30 % Teilfreistellung)');
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('Steuer-Cockpit: Vorabpauschale ' + want + ' € (Jahresanfang × ' + (bz * 100).toFixed(2) + ' % × 70 %, Teilfreistellung), Verlustjahr 0, ETF-Ausschüttung mit 70 %');
})().catch(e => { console.error(e); process.exit(1); });
