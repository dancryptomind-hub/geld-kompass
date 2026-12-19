/* Verdienst-Rechner der Partner-Seite (ein Regler, eine Auswahl): Ergebnis muss exakt der Regel im Programm entsprechen
   (Staffel, Monats-/Jahresregel, echte Preise); Sperre für White-Label bis Stufe 3; mobil ohne Überlauf. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url'), path = require('node:path');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const P = await import(pathToFileURL(path.join(__dirname, '..', 'whitelabel-partner-policy.mjs')).href);
  const W = await import(pathToFileURL(path.join(__dirname, '..', 'whitelabel-policy.mjs')).href);
  // Unabhängige Nachrechnung: Kunde k, Rang k, gleichmäßig über 12 Monate, Zahlungsregeln aus dem Programm.
  const expected = ({ n, mix, yearly, wlShare }) => {
    let total = 0, wlIdx = 0; const y = yearly / 100, w = wlShare / 100;
    for (let k = 1; k <= n; k++) {
      const rate = P.tierForCustomerRank(k).rateBps;
      const isYear = Math.floor(k * y) > Math.floor((k - 1) * y);
      let price;
      if (mix === 'wl' && k >= 51 && Math.floor((k - 50) * w) > Math.floor((k - 51) * w)) {
        wlIdx++; const biz = Math.floor(wlIdx * 0.2) > Math.floor((wlIdx - 1) * 0.2);
        price = biz ? (isYear ? W.ANNUAL_PRICES.EUR.business : W.MARKETS.EUR[1]) : (isYear ? W.ANNUAL_PRICES.EUR.professional : W.MARKETS.EUR[0]);
      } else price = isYear ? P.PLUS_PRICES_EUR.year : P.PLUS_PRICES_EUR.month;
      const payments = isYear ? P.PARTNER_POLICY.maxPaidPayments.year : P.PARTNER_POLICY.maxPaidPayments.month;
      total += payments * P.calculateCommissionMinor(P.commissionBasisMinor(price, isYear ? 'year' : 'month'), rate);
    }
    return total;
  };
  const b = await chromium.launch(); const bad = [];
  try {
    for (const [url, lang] of [['/partner/', 'de'], ['/en/partner/', 'en']]) {
      for (const width of [1100, 390]) {
        const c = await b.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } }); const p = await c.newPage();
        const errs = []; p.on('pageerror', e => errs.push(e.message));
        await p.goto(base + url, { waitUntil: 'load' }); await p.locator('#pcTotal').waitFor();
        const tag = `${url} ${width}px`;
        // Ehrlichkeit: die Stufe ist sichtbar benannt (Standard 100 Kunden = Stufe 3, 15 %) und nennt, dass die ersten Kunden weniger zählen
        { const st = await p.locator('#pcStageNote').textContent(); assert.ok(/(Stufe 3 \(15 %\)|tier 3 \(15%\))/.test(st), 'Stufe sichtbar: ' + st); assert.ok(/10 %|10%/.test(st) && /(ab 251|from 251)/.test(st), 'Staffel genannt'); }
        const total = async () => Number(await p.locator('#pcTotal').getAttribute('data-minor'));
        const setN = async v => { await p.locator('#pcNnum').fill(String(v)); };
        const setMix = async m => { await p.locator(`[data-mix=${m}]`).click(); };
        // Sperre: unter 51 Kunden ist White-Label gesperrt, Hinweis sichtbar
        await setN(30);
        if (!(await p.locator('[data-mix=wl]').isDisabled())) bad.push(tag + ': White-Label bei 30 Kunden nicht gesperrt');
        if (!(await p.locator('#pcLock').isVisible())) bad.push(tag + ': Sperr-Hinweis fehlt');
        if ((await total()) !== expected({ n: 30, mix: 'app', yearly: 30, wlShare: 20 })) bad.push(tag + ': 30 Kunden falsch');
        await setN(50); if (!(await p.locator('[data-mix=wl]').isDisabled())) bad.push(tag + ': bei 50 Kunden noch gesperrt erwartet');
        await setN(51); if (await p.locator('[data-mix=wl]').isDisabled()) bad.push(tag + ': bei 51 Kunden muss White-Label frei sein');
        for (const s of [{ n: 0, mix: 'app' }, { n: 10, mix: 'app' }, { n: 100, mix: 'app' }, { n: 120, mix: 'wl' }, { n: 300, mix: 'wl' }, { n: 300, mix: 'app' }]) {
          await setN(s.n); if (s.mix === 'wl') await setMix('wl'); else await setMix('app');
          const got = await total(), want = expected({ ...s, yearly: 30, wlShare: 20 });
          if (got !== want) bad.push(`${tag} ${JSON.stringify(s)}: Seite ${got} ≠ Programm ${want}`);
        }
        // Annahmen ändern
        await setN(200); await setMix('wl');
        await p.locator('summary').first().click(); await p.locator('#pcYearly').fill('0'); await p.locator('#pcWlShare').fill('50');
        const got2 = await total(), want2 = expected({ n: 200, mix: 'wl', yearly: 0, wlShare: 50 });
        if (got2 !== want2) bad.push(`${tag} geänderte Annahmen: Seite ${got2} ≠ Programm ${want2}`);
        // Wachstumsleiter: aktuelle Stufe hervorgehoben (200 Kunden = Stufe 4), noch X Kunden bis Stufe 5
        const cur = await p.locator('.eb-pc-step.cur').getAttribute('data-tier');
        if (cur !== '4') bad.push(tag + ': aktuelle Stufe bei 200 Kunden ist ' + cur);
        if (!/51/.test(await p.locator('.eb-pc-step[data-tier="5"] small').innerText())) bad.push(tag + ': „noch 51 Kunden bis Stufe 5“ fehlt');
        const text = await p.locator('#partnerCalc').innerText();
        if (!/kein Einkommensversprechen|not a promise of income/.test(text)) bad.push(tag + ': Hinweis fehlt');
        if (!/30/.test(text) || !/Umsatzsteuer|VAT/.test(text)) bad.push(tag + ': 30 Tage / Netto ohne USt. nicht genannt');
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(tag + ': Seite läuft über');
        // Eingabe per Regler (Tastatur) und Chips
        await p.locator('#pcN').focus(); await p.keyboard.press('Home'); await p.keyboard.press('ArrowRight');
        if ((await p.locator('#pcNnum').inputValue()) !== '1') bad.push(tag + ': Regler per Tastatur geht nicht');
        await p.locator('.eb-pc-chip', { hasText: '100' }).first().click();
        if ((await p.locator('#pcNnum').inputValue()) !== '100') bad.push(tag + ': Schnellwahl 100 geht nicht');
        if (errs.length) bad.push(tag + ': JS-Fehler ' + errs);
        await c.close();
      }
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('Partner-Rechner: ein Regler + Mischung + Annahmen (DE/EN, Desktop und 390 px) stimmen exakt mit Staffel, Zahlungsregeln, Preisen und der Sperre bis Stufe 3 überein.');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
