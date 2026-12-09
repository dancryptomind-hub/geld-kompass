/* Monatsbericht: echte Monatszahlen bei Dividenden und Kursgewinn/-verlust des Depots je Monat.
   Der Test liefert die Seiten selbst aus dem Ordner aus und gibt feste Monatskurse vor (kein Netz nötig),
   damit jede Zahl von Hand nachrechenbar ist:
   - Allianz: 8 Stück seit September, 2 Stück am 20. des Vormonats zu 455 gekauft; Kurse Vorvormonat 420, Vormonat 450, heute 470.
   - Apple (USD): 5 Stück ohne Kaufdatum; 200 $ → 220 $ bei 1,10 $/€ → 181,82 € → 200,00 €.
   - Vanguard All-World: heute erfasst mit altem Einstandskurs 60 €; Kurs 140 → heute 142. Darf keinen Scheingewinn erzeugen.
   Erwartet im Vormonat: Kursgewinn 10×450 − 8×420 − 2×455 + 5×(200−181,82) = 230 + 90,91 = 320,91 €.
   Im laufenden Monat: Allianz 10×(470−450)=200, Apple 5×(230/1,1−200)=45,45, Vanguard 0 → 245,45 €.
   Dividende 46 € im Vormonat: steht genau einmal in den Einnahmen (3.046 €) und in der Dividenden-Liste.
   Im laufenden Monat wird KEIN Dividenden-Durchschnitt in die Einnahmen gemischt (3.000 €). */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), BASE = 'http://localhost:8765';
const pad = n => String(n).padStart(2, '0');
const now = new Date(), ym = k => { const d = new Date(now.getFullYear(), now.getMonth() + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const M0 = ym(0), M1 = ym(-1), M2 = ym(-2), M3 = ym(-3), today = now.toISOString().slice(0, 10);
const SERIES = { 'ALV.DE': { cur: 'EUR', m: { [M3]: 400, [M2]: 420, [M1]: 450, [M0]: 470 } }, 'AAPL': { cur: 'USD', m: { [M2]: 200, [M1]: 220, [M0]: 230 } },
  'VWCE.DE': { cur: 'EUR', m: { [M1]: 140, [M0]: 142 } }, 'EURUSD=X': { cur: 'USD', m: { [M3]: 1.1, [M2]: 1.1, [M1]: 1.1, [M0]: 1.1 } } };
const ts = m => Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1) / 1000;
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const near = (v, want) => Number.isFinite(v) && Math.abs(v - want) <= 0.51; // Anzeige rundet auf ganze Euro
const eur = s => { const m = String(s).match(/([+−-]?)\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?)\s*€/); return m ? (m[1] === '−' || m[1] === '-' ? -1 : 1) * +m[2].replace(/\./g, '').replace(',', '.') : NaN; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.origin === BASE && u.pathname === '/konto/config.js') return r.fulfill({ contentType: 'application/javascript', body: 'window.GK_ACCOUNT_CONFIG={previewOpen:true};' }); // Plus-Vorschau offen
    if (u.origin === BASE) { let f = path.join(ROOT, decodeURIComponent(u.pathname)); if (f.endsWith('/')) f += 'index.html'; if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); return r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); }
    const y = r.request().url().match(/finance\/chart\/([^?]+)\?range=([^&]+)/);
    if (y) { const s = decodeURIComponent(y[1]), x = SERIES[s]; if (!x) return r.fulfill({ status: 404, body: '{}' }); const ks = Object.keys(x.m).sort();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ chart: { result: [{ meta: { currency: x.cur, regularMarketPrice: x.m[ks[ks.length - 1]], gmtoffset: 0 }, timestamp: ks.map(ts), indicators: { quote: [{ close: ks.map(k => x.m[k]) }] } }] } }) }); }
    if (/api\.frankfurter\.app/.test(u.host)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rates: { EUR: 1 / 1.1 } }) });
    return r.abort();
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const bad = [];
  // Testdaten nur schreiben, während die App NICHT läuft (sonst speichert sie ihren älteren Stand darüber).
  await p.goto(BASE + '/app/?lang=de'); await p.waitForTimeout(500); await p.goto(BASE + '/robots.txt');
  await p.evaluate(a => {
    const S = { v: 4, chv: 2, mode: 'own', onboarded: 1, calc: { mr: a.M1 }, own: { entries: [{ id: 'g', title: 'Gehalt', amount: 3000, type: 'income', cat: 'Gehalt', freq: 'monthly', date: a.M3 + '-01' }, { id: 'm', title: 'Miete', amount: 1000, type: 'expense', cat: 'Wohnen', freq: 'monthly', date: a.M3 + '-01' }], debts: [], items: [],
      hold: [{ id: 'h1', s: 'ALV.DE', qty: 10, buy: 410, tx: [{ d: a.M3 + '-10', k: 'in', q: 8, p: 400 }, { d: a.M1 + '-20', k: 'in', q: 2, p: 455 }, { d: a.M1 + '-15', k: 'div', a: 46 }] },
        { id: 'h2', s: 'AAPL', qty: 5, buy: 150 },
        { id: 'h3', s: 'VWCE.DE', qty: 100, buy: 60, tx: [{ d: a.today, k: 'in', q: 100, p: 60 }] }], cache: {}, cur: 'EUR' } };
    localStorage.setItem('geldkompass.v3', JSON.stringify(S)); localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); localStorage.setItem('geld-kompass-currency', 'EUR');
  }, { M1, M3, today });
  const report = p.locator('#mrCard');
  const picker = report.locator('[data-mrpick]');
  const readMonth = async (month, phase) => {
    const monthName = new Date(month + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    try {
      // The picker can update before the report. Read one browser snapshot only
      // after the actual depot result has rendered for the requested month.
      const result = await p.waitForFunction(({ month, heading }) => {
        const card = document.getElementById('mrCard');
        const depot = card?.querySelector('.mrdep > h3');
        const title = depot?.firstChild?.textContent?.trim();
        if (card?.querySelector('[data-mrpick]')?.value !== month ||
            title !== heading || /werden geladen/.test(card.innerText)) return false;
        return card.innerText;
      }, { month, heading: 'Depot im ' + monthName }, { timeout: 10_000 });
      const snapshot = await result.jsonValue();
      await result.dispose();
      return snapshot;
    } catch (e) {
      const state = await report.evaluate(card => ({
        selected: card.querySelector('[data-mrpick]')?.value,
        headings: [...card.querySelectorAll('.mrdiv > h3')].map(h => h.innerText),
        loading: /werden geladen/.test(card.innerText),
      })).catch(() => null);
      throw new Error(phase + ': Depotbericht für ' + month + ' nicht bereit; Zustand: ' + JSON.stringify(state), { cause: e });
    }
  };
  await p.goto(BASE + '/app/?lang=de&r=1#overview');
  let t = await readMonth(M1, 'Vormonat');
  const line = (txt, label) => { const l = txt.split('\n').find(x => x.startsWith(label) || x.includes(label)); return l || ''; };
  const after = (txt, label) => { const i = txt.split('\n').findIndex(x => x.trim() === label); return i < 0 ? '' : txt.split('\n').slice(i + 1, i + 3).join(' '); };
  // Vormonat
  const g1 = eur(after(t, 'Kursgewinn/-verlust'));
  if (!near(g1, 320.91)) bad.push('Vormonat Kursgewinn ' + g1 + ' statt 320,91');
  if (!near(eur(after(t, 'Neu angelegt (Käufe)')), 910)) bad.push('Vormonat Käufe falsch: ' + after(t, 'Neu angelegt (Käufe)'));
  if (!near(eur(after(t, 'Einnahmen')), 3046)) bad.push('Vormonat Einnahmen ' + after(t, 'Einnahmen') + ' statt 3.046 (Gehalt + Dividende einmal)');
  const dl = after(t, line(t, 'Dividenden & Zinsen im').trim());
  if (!near(eur(dl), 46)) bad.push('Dividenden-Liste Vormonat: ' + dl);
  if (/erwartet/.test(t)) bad.push('Vormonat zeigt Kalender-Schätzung statt nur echter Zahlungen');
  if (!/Allianz/.test(line(t, 'Stärkste Positionen') + t.split('Stärkste Positionen')[1]?.slice(0, 80))) bad.push('Stärkste Position fehlt');
  if (!/durch Kursbewegungen/.test(t)) bad.push('Kopfzeile erwähnt die Depot-Entwicklung nicht');
  // laufender Monat
  await picker.selectOption(M0, { timeout: 10_000 }); t = await readMonth(M0, 'Laufender Monat');
  const g0 = eur(after(t, 'Kursgewinn/-verlust'));
  if (!near(g0, 245.45)) bad.push('Laufender Monat Kursgewinn ' + g0 + ' statt 245,45 (Vanguard darf keinen Scheingewinn bringen)');
  if (!near(eur(after(t, 'Einnahmen')), 3000)) bad.push('Laufender Monat Einnahmen ' + after(t, 'Einnahmen') + ' statt 3.000 (kein Dividenden-Durchschnitt beimischen)');
  // Geldjahr: Depot-Folie = Summe der Monate (Okt 160 + Nov 320,91 + Dez 245,45 = 726,36; Apple ohne Vormonatskurs zählt fest), Dividenden 46 €
  if (M0.slice(0, 4) === M2.slice(0, 4)) {
    await p.click('#gyCard [data-gyopen]'); await p.waitForTimeout(300);
    const gy = await p.evaluate(() => { const x = document.querySelector('#gyBox .gy2b'); return x ? x.innerText : ''; });
    const yr = 726.36; // Sep-Kauf bringt keinen Kursgewinn; gilt, solange Okt–Dez im selben Jahr liegen
    if (!near(eur(gy), yr)) bad.push('Geldjahr Depot: ' + gy.replace(/\n/g, ' | ') + ' statt +' + yr);
    if (!/46\s€/.test(gy)) bad.push('Geldjahr nennt die 46 € Dividenden nicht: ' + gy.replace(/\n/g, ' | '));
    await p.click('#gyBox [data-gyx]');
  }
  // Gegenprobe: ein Kurssturz erscheint als Verlust (Allianz 400 → 380, 10 Stück seit dem Vor-Vorvormonat → −200)
  SERIES['ALV.DE'].m[M2] = 380;
  await p.goto(BASE + '/robots.txt');
  await p.evaluate(a => { const S = JSON.parse(localStorage.getItem('geldkompass.v3')); S.own.hold = [{ id: 'h1', s: 'ALV.DE', qty: 10, tx: [{ d: a.M3 + '-10', k: 'in', q: 10, p: 400 }] }]; S.calc.mr = a.M2; localStorage.setItem('geldkompass.v3', JSON.stringify(S)); }, { M2, M3 });
  await p.goto(BASE + '/app/?lang=de&r=2#overview'); t = await readMonth(M2, 'Gegenprobe Kurssturz');
  if (!near(eur(after(t, 'Kursgewinn/-verlust')), -200)) bad.push('Kurssturz ' + M2 + ': ' + after(t, 'Kursgewinn/-verlust') + ' statt −200');
  if (!/verloren/.test(t)) bad.push('Kopfzeile nennt den Verlust nicht');
  if (errs.length) bad.push('JS-Fehler: ' + errs.join(' | '));
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('Monatsbericht: Dividenden genau einmal, keine Schätzung in Ist-Monaten, Kursgewinn je Monat (Käufe, Fremdwährung, neu erfasster Bestand) und im Geldjahr richtig');
})().catch(e => { console.error(e); process.exit(1); });
