/* Alle kostenlosen Rechner (DE) gegen unabhängig berechnete Werte: geschlossene Formeln bzw. eigene Simulation im Test.
   Geprüft: Sparplan, 4-%-Regel, Notgroschen, Freiheitstage, Schuldenfrei, Kreditkarte, Schneeball/Lawine, Abo als Aktie, Inflation, Währungen.
   Ein Rechner, der still falsch rechnet, soll hier rot werden (die Anzeige rundet auf ganze Euro/Zehntel). */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765';
const R = p => JSON.parse(fs.readFileSync(path.join(__dirname, '..', p), 'utf8'));
const de = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }), de1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// Anzeigeregel der Seiten: ab 1.000 € oder bei glatten Beträgen ganze Euro, sonst mit Cent
const de2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur0 = v => ((Math.abs(v) >= 1000 || Math.abs(v - Math.round(v)) < 0.005) ? de.format(Math.round(v)) : de2.format(v)).replace('-', '−') + '\u00a0€';
const eff = r => Math.pow(1 + r, 1 / 12) - 1;
const bad = [];
const norm = s => String(s).replace(/ | /g, ' ').replace(/\s+/g, ' ').trim();
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const run = async (slug, vals, read = ['big', 'bigsub', 'res'], marketFixture) => {
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    if (marketFixture) {
      const markets = new URL('/data/markets.json', BASE).href;
      await p.route(markets, route => route.fulfill({ json: { fx: marketFixture } }));
      await p.goto(BASE + '/rechner/' + slug + '/');
    } else {
      await p.goto(BASE + '/rechner/' + slug + '/'); await p.waitForTimeout(600);
    }
    await p.evaluate(v => { Object.keys(v).forEach(id => { const el = document.getElementById(id); if (!el) throw new Error('Feld fehlt: ' + id); el.value = v[id]; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); }, vals);
    if (marketFixture) {
      await p.waitForFunction(() => /\d/.test(document.getElementById('big')?.textContent || ''));
    } else {
      await p.waitForTimeout(500);
    }
    const out = {}; for (const id of read) out[id] = norm(await p.evaluate(id => (document.getElementById(id) || {}).innerText || '', id));
    if (errs.length) bad.push(slug + ': JS-Fehler ' + errs.join(' | ')); await p.close(); return out;
  };
  const has = (name, txt, want) => { if (!norm(txt).includes(norm(want))) bad.push(name + ': erwartet „' + want + '“ in „' + norm(txt).slice(0, 220) + '“'); };

  // 1) Sparplan: 200 €/Monat, 10 Jahre, 6 % p. a., Start 1.000 €. Einzahlung am Monatsende, Monatszins = (1+r)^(1/12)−1.
  { const i = eff(.06), n = 120, fv = 1000 * Math.pow(1 + i, n) + 200 * (Math.pow(1 + i, n) - 1) / i;
    const o = await run('sparplan-rechner', { rate: '200', years: '10', ret: '6', start: '1000' }); has('Sparplan Endwert', o.big, eur0(fv)); has('Sparplan eingezahlt', o.res, eur0(1000 + 200 * n)); }

  // 2) 4-%-Regel: Freiheitszahl = Jahresausgaben / 4 %; Zeit bis dahin mit gleichem Monatszins wie der Sparplan.
  { const goal = 2500 * 12 / .04, i = eff(.06); let v = 50000, m = 0; while (v < goal && m < 1200) { v = v * (1 + i) + 500; m++; }
    const o = await run('vier-prozent-regel-rechner', { spend: '2500', other: '0', swr: '4', have: '50000', save: '500', ret: '6' }); has('4-%-Regel Zahl', o.big, eur0(goal)); has('4-%-Regel Dauer', o.res, '(' + de1.format(m / 12) + ' J.)'); }

  // 3) Notgroschen: 2.000 € × 6 Monate, 3.000 € vorhanden, 400 €/Monat.
  { const o = await run('notgroschen-rechner', { cost: '2000', mon: '6', have: '3000', save: '400' }); has('Notgroschen Ziel', o.big, eur0(12000)); has('Notgroschen fehlt', o.res, eur0(9000)); has('Notgroschen reicht', o.res, de1.format(1.5) + ' Monate'); }

  // 4) Freiheitstage: (Vermögen − Schulden) / Ausgaben × 30.
  { const o = await run('freiheitstage-rechner', { assets: '50000', debts: '10000', spend: '2000', save: '500' }); has('Freiheitstage', o.big, '600 Tage'); has('Freiheitstage Monat', o.res, '+' + de1.format(7.5) + ' Tage'); }

  // 5) Schuldenfrei: 10.000 €, 8 %, 300 €/Monat. n = −ln(1 − i·D/p) / ln(1+i); Zinsen = n·p − D (letzte Rate kleiner, daher Simulation).
  { const i = .08 / 12; let d = 10000, m = 0, int = 0; while (d > .005) { const z = d * i; int += z; d = d + z - 300; m++; }
    const closed = Math.ceil(-Math.log(1 - i * 10000 / 300) / Math.log(1 + i)); if (closed !== m) bad.push('Testannahme Schuldenfrei: ' + closed + ' ≠ ' + m);
    const o = await run('schuldenfrei-rechner', { debt: '10000', rate: '8', pay: '300', extra: '0' }); has('Schuldenfrei Monate', o.bigsub, 'in ' + m + ' Monaten'); has('Schuldenfrei Zinsen', o.res, eur0(int)); }

  // 6) Kreditkarte: 5.000 €, 19,9 % p. a. (nominal), fester Betrag 300 €.
  { const i = .199 / 12; let d = 5000, m = 0, int = 0; while (d > .005) { const z = d * i; int += z; d += z; d -= Math.min(300, d); m++; }
    const o = await run('kreditkarten-rechner', { bal: '5000', apr: '19,9', minp: '2', minf: '25', fix: '300' }); has('Kreditkarte Monate', o.res, m + ' Monate'); has('Kreditkarte Zinsen', o.res, eur0(int)); }

  // 7) Schneeball/Lawine: zwei Schulden, eigene Simulation.
  { const sim = pick => { const d = [{ b: 5000, r: 20, m: 100 }, { b: 1000, r: 5, m: 50 }].map(x => ({ ...x })); let mo = 0, int = 0; while (d.some(x => x.b > .005) && mo < 1200) { mo++; let av = 500; d.forEach(x => { if (x.b > 0) { const z = x.b * x.r / 1200; x.b += z; int += z; } }); d.forEach(x => { if (x.b > 0) { const p = Math.min(x.m, x.b); x.b -= p; av -= p; } });
      d.filter(x => x.b > .005).sort(pick).forEach(x => { if (av <= 0) return; const p = Math.min(av, x.b); x.b -= p; av -= p; }); } return { mo, int }; };
    const a = sim((x, y) => y.r - x.r), s = sim((x, y) => x.b - y.b);
    const o = await run('schneeball-lawine-rechner', { b1: '5000', r1: '20', m1: '100', b2: '1000', r2: '5', m2: '50', b3: '', r3: '', m3: '', b4: '', r4: '', m4: '', budget: '500' });
    has('Lawine Monate', o.bigsub, 'in ' + a.mo + ' Monaten'); has('Lawine Zinsen', o.res, 'Lawine: Zinsen ' + eur0(a.int)); has('Schneeball Zinsen', o.res, 'Schneeball: Zinsen ' + eur0(s.int)); }

  // 8) Abo als Aktie: 15 €/Monat, 10 Jahre, 7 %.
  { const i = eff(.07), n = 120, fv = 15 * (Math.pow(1 + i, n) - 1) / i;
    const o = await run('abo-als-aktie', { what: 'Streaming', amt: '15', per: 'm', years: '10', ret: '7' }, ['res']); has('Abo angelegt', o.res, eur0(fv)); has('Abo ausgegeben', o.res, eur0(15 * n)); }

  // 9) Inflation: 100 € aus 2010 in Preisen von 2025 (Eurostat-Daten der Seite).
  { const ix = R('data/hicp_annual.json').DE.index, f = ix['2025'] / ix['2010'];
    const o = await run('inflationsrechner', { geo: 'DE', amt: '100', y0: '2010', y1: '2025' }); has('Inflation Kaufkraft', o.big, eur0(100 / f)); has('Inflation brauchst du', o.res, eur0(100 * f)); }

  // 10) Fester Kurs mit Nachkommastellen, damit tägliche Kursupdates den Test nicht verändern.
  // 100 × 1,0865 = 108,65 USD; 100 ÷ 1,0865 = 92,038… EUR (Anzeige: 92,04 EUR).
  { const fx = { rates: { EUR: 1, USD: 1.0865 } };
    for (const [slug, expected] of [['euro-in-dollar', '108,65 $'], ['dollar-in-euro', '92,04 €']]) {
      const { big } = await run(slug, { amt: '100' }, ['big'], fx);
      if (big !== expected) bad.push(slug + ': erwartet „' + expected + '“, angezeigt „' + big + '“');
    } }

  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('Rechner: 12 Rechner gegen unabhängige Werte geprüft (Sparplan, 4-%-Regel, Notgroschen, Freiheitstage, Schuldenfrei, Kreditkarte, Schneeball/Lawine, Abo, Inflation, Währung)');
})().catch(e => { console.error(e); process.exit(1); });
