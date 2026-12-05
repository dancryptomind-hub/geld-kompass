/* Erwartete Dividenden aus dem Dividenden-Kalender stehen in der Währung des Wertpapiers (data/dividends.json, Feld c).
   100 Apple-Aktien × 0,9801 $ = 98,01 $ im Jahr; mit dem Kurs aus data/markets.json in Euro umgerechnet (≈ 91 €), nicht 98 €.
   Geprüft: Depot-Karte („ca. … / Jahr“) und, mit Plus-Code, der Dividenden- und Cashflow-Kalender. */
const { chromium } = require('playwright'); const plusPreview = require('./plus-preview.js'); const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765';
const fs = require('fs'), path = require('path');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'markets.json'), 'utf8')).fx.rates.USD;
const dv = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'dividends.json'), 'utf8')).d.AAPL;
const want = Math.round(100 * dv.dv / fx), wrong = Math.round(100 * dv.dv);
(async () => {
  const bad = []; if (dv.c !== 'USD') bad.push('Testannahme: AAPL-Dividende nicht in USD');
  if (want === wrong) bad.push('Testannahme: Kurs unterscheidet Euro und Dollar nicht');
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const plus = await plusPreview(p);
  await p.goto(BASE + '/app/?lang=de'); await p.waitForTimeout(400); await p.goto(BASE + '/robots.txt');
  await p.evaluate(() => { localStorage.setItem('geldkompass.v3', JSON.stringify({ v: 4, chv: 2, mode: 'own', onboarded: 1, calc: {}, own: { cur: 'EUR', entries: [], debts: [], items: [], hold: [{ id: 'h1', s: 'AAPL', qty: 100, buy: 150, price: 200 }], cache: {} } })); localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); localStorage.setItem('geld-kompass-currency', 'EUR'); });
  await p.goto(BASE + '/app/?lang=de&c=1#assets'); await p.waitForTimeout(3500);
  const card = await p.evaluate(() => (document.getElementById('depotTable') || {}).innerText || '');
  const m = card.match(/ca\.\s*([\d.]+)\s€\s*\/\s*Jahr/);
  if (!m || +m[1].replace(/\./g, '') !== want) bad.push('Depot-Karte: ' + (m ? m[0] : 'kein „ca. … / Jahr“') + ' statt ca. ' + want + ' € / Jahr');
  if (plus) {
    await p.goto(BASE + '/app/?lang=de&c=2#cashflowBox'); await p.waitForTimeout(3500);
    const cf = await p.evaluate(() => (document.getElementById('cashflowBox') || {}).innerText || '');
    const y = cf.match(/Passives Einkommen \/ Jahr\s*([\d.]+)\s€/);
    if (!y || +y[1].replace(/\./g, '') !== want) bad.push('Cashflow-Kalender: ' + (y ? y[0].replace(/\s+/g, ' ') : 'Jahreswert fehlt') + ' statt ' + want + ' €');
  }
  if (errs.length) bad.push('JS-Fehler: ' + errs.join(' | '));
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('Dividenden in Fremdwährung: ' + want + ' € statt ' + wrong + ' € (Depot-Karte' + (plus ? ' und Cashflow-Kalender' : '') + ')');
})().catch(e => { console.error(e); process.exit(1); });
