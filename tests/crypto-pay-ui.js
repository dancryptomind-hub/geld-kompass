/* Krypto-Zahlung: ein Knopf, dann Münze, bei Stablecoins das Netz, dann Betrag + Adresse + QR, nach Eingang Download.
   Ohne Schalter cryptoEnabled bleibt der Knopf unsichtbar. Server-Antworten sind nachgestellt. */
const { chromium } = require('playwright');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

  async function open(path, { enabled = true, width = 390, status = 'paid' } = {}) {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } });
    const p = await c.newPage();
    p.errs = []; p.orders = []; p.polls = 0; p.warm = 0;
    p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.install({ time: new Date('2026-12-03T12:00:00Z') });
    await c.route('**/billing-config.js*', async r => {
      const res = await r.fetch(); let body = await res.text();
      body = enabled ? body.replace('cryptoEnabled: false', 'cryptoEnabled: true') : body.replace('cryptoEnabled: true', 'cryptoEnabled: false');
      return r.fulfill({ response: res, body });
    });
    await c.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, url = r.request().url();
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (url.includes('crypto-checkout') && r.request().method() === 'GET') { p.warm++; return r.fulfill({ status: 405, contentType: 'application/json', headers: cors, body: '{"error":"method_not_allowed"}' }); }
      if (url.includes('crypto-checkout')) {
        const o = JSON.parse(r.request().postData()); p.orders.push(o);
        return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ reference: 'GK-CR-00112233445566AA', asset: o.asset, network: o.network, network_label: o.network === 'solana' ? 'Solana' : 'Bitcoin', address: 'DjRpCTHHsUXw9YjSN6cWJyvVYCUweANibguDWnmmixgH', amount: '10.8171', amount_eur: 9.99, expires_at: '2026-12-03T13:00:00Z', uri: 'x', qr_svg: svg }) });
      }
      if (url.includes('crypto-status')) { p.polls++; return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ status, item: 'workbook', download: status === 'paid' ? 'https://example.invalid/a.pdf' : undefined }) }); }
      return r.fulfill({ contentType: 'application/json', headers: cors, body: '{}' });
    });
    await c.route(u => !u.href.startsWith(base) && !u.href.includes('supabase.co'), r => r.abort());
    await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(400);
    return p;
  }

  try {
    const off = await open('/arbeitsbuch/', { enabled: false });
    check(!(await off.locator('[data-crypto-item]').isVisible()), 'Knopf sichtbar, obwohl Krypto aus ist');

    for (const [path, de] of [['/arbeitsbuch/', true], ['/en/workbook/', false]]) {
      const p = await open(path);
      const btn = p.locator('[data-crypto-item="workbook"]');
      check(await btn.isVisible(), path + ': Krypto-Knopf fehlt');
      await btn.click();
      const dlg = p.locator('dialog.gkc');
      check(await dlg.isVisible(), path + ': Fenster öffnet nicht');
      check((await dlg.locator('.gkc-opt').count()) === 3, path + ': genau drei Münzen erwartet (BTC, USDT, USDC)');
      // Server wird beim Öffnen vorgewärmt (sonst dauert die erste Bestellung gut eine Sekunde länger).
      check(p.warm >= 1, path + ': Server beim Öffnen nicht vorgewärmt');
      // Auf der Münz-Liste steht die ungefähre Gebühr für Bitcoin.
      const btcFee = await dlg.locator('.gkc-opt', { hasText: 'Bitcoin' }).locator('small').innerText();
      check(de ? /€/.test(btcFee) && !/\$/.test(btcFee) : /\$/.test(btcFee) && !/€/.test(btcFee), path + ': Bitcoin-Gebühr in falscher Währung: ' + btcFee);
      // Ohne E-Mail geht es nicht weiter.
      await dlg.locator('.gkc-opt', { hasText: 'USDT' }).click();
      check((await dlg.locator('.gkc-opt').count()) === 3 && p.orders.length === 0, path + ': ohne E-Mail weitergegangen');
      // Der Grund muss sichtbar dastehen, sonst wirkt der Knopf kaputt (auch bei "a@b": da zeigt der Browser selbst nichts).
      const why = dlg.locator('[role=alert]');
      check(await why.isVisible() && (de ? /E-Mail-Adresse ein/ : /enter your email/).test(await why.innerText()), path + ': leere E-Mail ohne sichtbaren Hinweis');
      await dlg.locator('input[type=email]').fill('kunde@example');
      await dlg.locator('.gkc-opt', { hasText: 'Bitcoin' }).click();
      check(await why.isVisible() && (de ? /unvollständig/ : /incomplete/).test(await why.innerText()) && p.orders.length === 0, path + ': unvollständige E-Mail ohne sichtbaren Hinweis');
      await dlg.locator('input[type=email]').fill('kunde@example.com');
      check(!(await why.isVisible()), path + ': Hinweis bleibt nach Korrektur stehen');
      await dlg.locator('.gkc-opt', { hasText: 'USDT' }).click();
      const nets = (await dlg.locator('.gkc-opt b').allInnerTexts()).join('|');
      check(nets === 'Solana|BNB Chain|Optimism|Ethereum', path + ': USDT-Netze falsch: ' + nets);
      const smalls = await dlg.locator('.gkc-opt small').allInnerTexts();
      check(smalls.length === 4 && smalls.every(t => de ? /€/.test(t) && !/\$/.test(t) : /\$/.test(t) && !/€/.test(t)), path + ': jedes Netz braucht eine Gebühr (DE Euro, EN US-Dollar): ' + smalls.join(' | '));
      check(!smalls.some(t => /low network fee|niedrige Netzgebühr|higher network fee|höhere Netzgebühr/.test(t)), path + ': alte Gebühr-Worte ohne Betrag');
      await dlg.locator('.gkc-back').click();
      await dlg.locator('.gkc-opt', { hasText: 'USDC' }).click();
      check((await dlg.locator('.gkc-opt b').allInnerTexts()).join('|') === 'Solana|Base|BNB Chain|Optimism|Ethereum', path + ': USDC-Netze falsch');
      await dlg.locator('.gkc-opt', { hasText: 'Solana' }).click();
      await p.waitForTimeout(300);
      const o = p.orders[0] || {};
      check(o.item === 'workbook' && o.asset === 'USDC' && o.network === 'solana' && o.email === 'kunde@example.com' && o.lang === (de ? 'de' : 'en'), path + ': Bestellung falsch ' + JSON.stringify(o));
      const text = await dlg.innerText();
      check(text.includes('10.8171') && text.includes('DjRpCTHHsUXw9YjSN6cWJyvVYCUweANibguDWnmmixgH') && text.includes('GK-CR-00112233445566AA'), path + ': Betrag/Adresse/Bestellnummer fehlen');
      check(await dlg.locator('img.gkc-qr').isVisible(), path + ': QR-Code fehlt');
      check(/Solana/.test(text) && (de ? /genau diesen Betrag/.test(text) : /exactly this amount/.test(text)), path + ': Netz-/Betragshinweis fehlt');
      const over = await p.evaluate(() => { const d = document.querySelector('dialog.gkc'); return d.scrollWidth > d.clientWidth + 1 || d.getBoundingClientRect().right > innerWidth; });
      check(!over, path + ': Fenster breiter als der Bildschirm');
      await p.clock.runFor(16000); await p.waitForTimeout(300);
      check(p.polls >= 1 && await dlg.locator('a.btn', { hasText: de ? 'herunterladen' : 'Download' }).isVisible(), path + ': nach Eingang kein Download');
      check(p.errs.length === 0, path + ': JS-Fehler ' + p.errs[0]);
    }

    // Plus/Max: Laufzeit wählen (1, 5, 10 Jahre) mit den Preisen aus der Schulung; einmal Euro, einmal Dollar.
    for (const [lang, want, pick, wantItem] of [
      ['de', ['1 Jahr · 99 €', '5 Jahre · 299 €', '10 Jahre · 499 €'], '5 Jahre', 'max_5y'],
      ['en', ['1 year · $109', '5 years · $329', '10 years · $549'], '10 years', 'max_10y']]) {
      const p = await open(lang === 'de' ? '/arbeitsbuch/' : '/en/workbook/');
      await p.evaluate(l => {
        window.GK_currency = () => (l === 'en' ? 'usd' : 'eur'); // Währung kommt seit 19.12.2026 aus der Region, hier fest vorgegeben
        const de = l === 'de', P = de ? { max_yearly: 99, max_5y: 299, max_10y: 499 } : { max_yearly: 109, max_5y: 329, max_10y: 549 };
        const lab = de ? ['1 Jahr', '5 Jahre', '10 Jahre'] : ['1 year', '5 years', '10 years'];
        const d = ['max_yearly', 'max_5y', 'max_10y'].map((item, i) => ({ item, label: lab[i], title: 'Geld-Kompass Max · ' + lab[i], eur: de ? P[item] : '', usd: de ? '' : P[item] }));
        window.GK_cryptoPay({ item: 'max_yearly' }, { lang: l, token: 't', title: 'Geld-Kompass Max', durations: d });
      }, lang);
      const dlg = p.locator('dialog.gkc');
      const got = (await dlg.locator('.gkc-opt b').allInnerTexts()).map(t => t.trim());
      check(JSON.stringify(got) === JSON.stringify(want), lang + ': Laufzeiten/Preise falsch: ' + got.join(' | '));
      await dlg.locator('.gkc-opt', { hasText: pick }).click();
      const sub = await dlg.locator('.gkc-sub').first().innerText();
      check(sub.includes(want.find(w => w.startsWith(pick.split(' ')[0] + ' '))), lang + ': gewählte Laufzeit/Preis fehlt im Münz-Schritt: ' + sub);
      await dlg.locator('.gkc-opt', { hasText: 'Bitcoin' }).click();
      await p.waitForTimeout(300);
      const o = p.orders[0] || {};
      check(o.item === wantItem && o.asset === 'BTC' && (lang === 'en' ? o.currency === 'usd' : !o.currency), lang + ': Bestellung falsch ' + JSON.stringify(o));
      check(p.errs.length === 0, lang + ': JS-Fehler ' + p.errs[0]);
    }

    const btc = await open('/arbeitsbuch/');
    await btc.locator('[data-crypto-item]').click();
    await btc.locator('dialog.gkc input[type=email]').fill('kunde@example.com');
    await btc.locator('dialog.gkc .gkc-opt', { hasText: 'Bitcoin' }).click();
    await btc.waitForTimeout(300);
    check(btc.orders[0]?.asset === 'BTC' && btc.orders[0]?.network === 'bitcoin', 'BTC: Bestellung ohne Netzwahl falsch ' + JSON.stringify(btc.orders));

    for (const path of ['/einbinden/', '/en/embed/']) {
      const p = await open(path, { width: 320 });
      check((await p.locator('[data-crypto-plan]:visible').count()) === 2, path + ': je Paket ein Krypto-Knopf erwartet');
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ': Seite zu breit');
      await p.locator('[data-crypto-plan="business"]').click();
      await p.locator('dialog.gkc .gkc-opt', { hasText: 'USDT' }).click();
      await p.locator('dialog.gkc .gkc-opt', { hasText: 'BNB' }).click();
      await p.waitForTimeout(300);
      const o = p.orders[0] || {};
      check(o.plan === 'business' && o.interval === 'year' && o.asset === 'USDT' && o.network === 'bsc' && !o.email, path + ': White-Label-Bestellung falsch ' + JSON.stringify(o));
      check(p.errs.length === 0, path + ': JS-Fehler ' + p.errs[0]);
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('Crypto pay: one button, coin then network, amount/address/QR, download after payment (DE/EN, workbook + white-label).');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
