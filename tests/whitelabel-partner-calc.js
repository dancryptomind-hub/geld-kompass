/* Verdienst-Rechner der Partner-Seite: Ergebnis muss exakt der Regel im Programm entsprechen (Staffel, Monats-/Jahresregel, echte Preise). */
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url'), path = require('node:path');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const P = await import(pathToFileURL(path.join(__dirname, '..', 'whitelabel-partner-policy.mjs')).href);
  const W = await import(pathToFileURL(path.join(__dirname, '..', 'whitelabel-policy.mjs')).href);
  const expected = (s) => {
    let rank = s.start, total = 0;
    for (const [id, interval, price] of [['pm', 'month', W.MARKETS.EUR[0]], ['py', 'year', W.ANNUAL_PRICES.EUR.professional], ['bm', 'month', W.MARKETS.EUR[1]], ['by', 'year', W.ANNUAL_PRICES.EUR.business]]) {
      for (let i = 0; i < s[id]; i++) { rank++; total += P.PARTNER_POLICY.maxPaidPayments[interval] * P.calculateCommissionMinor(P.commissionBasisMinor(price, interval), P.tierForCustomerRank(rank).rateBps); }
    }
    return total;
  };
  const b = await chromium.launch(); const bad = [];
  try {
    for (const [url, lang] of [['/partner/', 'de'], ['/en/partner/', 'en']]) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1100, height: 900 } }); const p = await c.newPage();
      const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(base + url, { waitUntil: 'load' }); await p.locator('#pcTotal').waitFor();
      const set = (id, v) => p.evaluate(([id, v]) => { const el = document.getElementById('pc-' + id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
      const read = async () => { const t = await p.locator('#pcTotal').innerText(); const n = t.split(':')[1].replace(/[^\d,.]/g, ''); return Math.round(Number(lang === 'de' ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '')) * 100); };
      for (const s of [{ start: 0, pm: 1, py: 0, bm: 0, by: 0 }, { start: 0, pm: 0, py: 1, bm: 0, by: 1 }, { start: 3, pm: 2, py: 2, bm: 1, by: 1 }, { start: 38, pm: 3, py: 0, bm: 2, by: 2 }, { start: 45, pm: 10, py: 10, bm: 10, by: 10 }, { start: 0, pm: 0, py: 0, bm: 0, by: 0 }]) {
        for (const k of Object.keys(s)) await set(k, s[k]);
        const got = await read();
        if (got !== expected(s)) bad.push(`${url} ${JSON.stringify(s)}: Seite ${got} ≠ Programm ${expected(s)}`);
      }
      const text = await p.locator('#partnerCalc').innerText();
      if (!/kein Einkommensversprechen|not a promise of income/.test(text)) bad.push(url + ': Hinweis „kein Einkommensversprechen“ fehlt');
      if (!/30/.test(text)) bad.push(url + ': 30-Tage-Prüfung nicht genannt');
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(url + ': Seite läuft über');
      await p.setViewportSize({ width: 360, height: 800 });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(url + ': mobil läuft die Seite über');
      if (errs.length) bad.push(url + ': JS-Fehler ' + errs);
      await c.close();
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('Partner-Rechner: 12 Eingabestände (DE/EN) stimmen exakt mit Staffel, Monats-/Jahresregel und echten Preisen überein.');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
