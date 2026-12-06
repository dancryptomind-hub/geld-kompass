/* Plus-Teile mit allen sieben Beispielpersonen (Leon, Martin, Nora, Mara, Samir, George, Helga) gegen unabhängig aus den Rohdaten gerechnete Werte:
   - Stresstest: „Ausgaben in der Krise“ = Dauerbuchungen + schwankende Einzelausgaben des Monats + Immobilienkosten + Raten
   - Stresstest: „Einkommen normal“ = feste Einnahmen + Miete + erwartete Dividenden/12 (Kalender, in Euro umgerechnet) bzw. gebuchte Dividenden
   - Zukunft & Szenarien: Freiheitsziel = (Ausgaben − Miete) × 12 / 4 %, Schneeball-Startwerte (Ausgaben)
   - Cashflow-Kalender (George, Helga): passives Einkommen pro Jahr = Dividenden + Zinsen + Miete
   Läuft nur mit PLUS_BUNDLE (CI des privaten Repos), sonst übersprungen. */
const { chromium } = require('playwright'); const plusPreview = require('./plus-preview.js'); const fs = require('fs'), path = require('path');
const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765'; const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'app', 'index.html'), 'utf8'); const i0 = src.indexOf('var PROFILES={'); const P = JSON.parse(src.slice(i0 + 'var PROFILES='.length, src.indexOf('\n};', i0) + 2));
const VARY = JSON.parse('[' + src.match(/var VARY=\[([^\]]*)\]/)[1] + ']');
const DIVS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/dividends.json'), 'utf8')).d, FX = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/markets.json'), 'utf8')).fx.rates;
const now = new Date(), mo = now.getMonth() + 1, day = now.getDate(); const bad = [];
const num = (t, label) => { const i = t.indexOf(label); if (i < 0) return NaN; const m = t.slice(i + label.length, i + label.length + 60).match(/([\d.]+)\s*€/); return m ? +m[1].replace(/\./g, '') : NaN; };
function expect(k) {
  const v = P[k]; let fixed = 0, passiveFixed = 0, spend = 0, rent = 0, intItems = 0, reOut = 0, debt = 0;
  v.rec.forEach(r => { if (r[2] === 'income') { fixed += r[1]; if (r[3] === 'Zinsen & Dividenden') passiveFixed += r[1]; } else if (r[2] === 'expense') spend += r[1]; /* Sparpläne (invest) sind keine Ausgabe */ });
  v.vari.forEach((x, n) => { if (x[2] === 'expense') spend += Math.round(x[1] * VARY[(5 + n) % 6]); });
  v.items.forEach(it => { const o = it[2] || {}; if (o.re) { if (o.re.use === 'rent') { rent += o.re.rent; passiveFixed += o.re.rent; } reOut += (o.re.hg || 0) + (o.re.up || 0) + (o.re.ot || 0); } if (o.int) intItems += o.int; });
  v.debts.forEach(d => { debt += Math.min(d[4], d[2] * (1 + d[3] / 1200)); });
  spend += reOut + debt; fixed += rent;
  let expd = 0, divBooked = 0;
  v.hold.forEach(h => { const x = DIVS[h[0]]; if (x && x.dv > 0) { const a = h[1] * x.dv; expd += x.c && x.c !== 'EUR' ? a / FX[x.c] : a; } if (h[4] && h[4].m.includes(mo) && day >= 15) divBooked += h[4].a; });
  const pav = rent + intItems + expd / 12, income = fixed + Math.max(divBooked, pav - passiveFixed);
  const target = (spend - rent) * 12 / 0.04;
  return { spend, income, target, passiveYear: expd + intItems * 12 + rent * 12 };
}
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  if (!(await plusPreview(p))) { console.log('Personen-Test übersprungen (kein PLUS_BUNDLE)'); await b.close(); return; }
  const read = async (k, hash, id, re) => { await p.goto(BASE + '/app/?lang=de&q=' + k + Math.random().toString(36).slice(2, 6) + hash); let t = ''; for (let n = 0; n < 40; n++) { t = await p.evaluate(id => (document.getElementById(id) || {}).innerText || '', id); if (re.test(t)) break; await p.waitForTimeout(250); } return t; };
  for (const k of Object.keys(P)) {
    await p.goto(BASE + '/app/?lang=de'); await p.waitForTimeout(250); await p.goto(BASE + '/robots.txt');
    await p.evaluate(k => { localStorage.setItem('geldkompass.v3', JSON.stringify({ v: 4, chv: 2, mode: 'demo', profile: k, onboarded: 1, calc: {} })); localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); localStorage.setItem('geld-kompass-currency', 'EUR'); }, k);
    const e = expect(k);
    const st = await read(k, '#stress', 'stressOut', /Ausgaben in der Krise/); const out = num(st, 'Ausgaben in der Krise'), inc = num(st, 'Einkommen normal');
    if (!(Math.abs(out - e.spend) <= 1.5)) bad.push(k + ' Ausgaben: ' + out + ' statt ' + Math.round(e.spend));
    if (!(Math.abs(inc - e.income) <= 1.5)) bad.push(k + ' Einkommen: ' + inc + ' statt ' + Math.round(e.income));
    const fu = await read(k, '#future', 'p-future', /Ziel: /); const goal = num(fu, 'Ziel:');
    if (!(Math.abs(goal - e.target) <= 400)) bad.push(k + ' Freiheitsziel: ' + goal + ' statt ' + Math.round(e.target));
    if (!new RegExp('Ausgaben ' + Math.round(e.spend).toLocaleString('de-DE')).test(fu.replace(/ /g, ' ')) && !(Math.abs(num(fu, 'Ausgaben') - e.spend) <= 1.5)) bad.push(k + ' Schneeball-Startwert Ausgaben weicht ab');
    if (e.passiveYear > 0 && (k === 'viktor' || k === 'helga')) { const as = await read(k, '#assets', 'p-assets', /Passives Einkommen \/ Jahr/); const cf = num(as, 'Passives Einkommen / Jahr'); if (!(Math.abs(cf - e.passiveYear) <= 2)) bad.push(k + ' Cashflow-Kalender: ' + cf + ' statt ' + Math.round(e.passiveYear)); }
  }
  if (errs.length) bad.push('JS-Fehler: ' + errs.join(' | '));
  await b.close(); if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('Beispielpersonen: Stresstest, Szenarien, Schneeball und Cashflow-Kalender für alle 7 Personen gegen die Rohdaten gerechnet');
})().catch(e => { console.error(e); process.exit(1); });
