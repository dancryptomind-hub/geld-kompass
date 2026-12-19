/* White-Label per Wise: keine Zahlung ohne Bestellung.
   Bestellung anlegen, Betrag + Referenz zeigen, erst dann Link zu Wise. Agency nur auf Anfrage. */
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url'), nodePath = require('node:path');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const { catalog } = await import(pathToFileURL(nodePath.join(__dirname, '..', 'whitelabel-policy.mjs')).href);
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };
  const reference = 'GK-WISE-WLB-0000AAAA', payUrl = 'https://wise.com/pay/r/TEST';

  async function open(path, now, signedIn) {
    const c = await b.newContext({ serviceWorkers: 'block' });
    const p = await c.newPage();
    p.errs = []; p.orders = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.setFixedTime(new Date(now));
    await p.route('**/assets/supabase-*.js', r => r.fulfill({ contentType: 'text/javascript',
      body: `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:${signedIn ? "{access_token:'test'}" : 'null'}}})}})};` }));
    await p.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (r.request().url().includes('whitelabel-offer')) return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(catalog(Date.parse(now))) });
      if (r.request().url().includes('wise-checkout')) {
        p.orders.push(JSON.parse(r.request().postData()));
        return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ mode: 'payment_link', url: payUrl, reference, amount_eur: 2388 }) });
      }
      return r.fulfill({ status: 404, headers: cors, body: '{}' });
    });
    await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(500);
    return p;
  }

  // Dan, 19.12.2026: Wise ist auf den White-Label-Seiten ausgeblendet (whitelabelWiseEnabled: false). Karte und Krypto bleiben.
  for (const path of ['/einbinden/', '/en/embed/']) {
    const p = await open(path, '2026-12-24T12:00:00Z', true);
    check(!(await p.content()).includes('wise.com/pay/'), path + ': fester Wise-Link auf der Seite');
    check((await p.locator('[data-wise]:visible').count()) === 0, path + ': Wise-Knopf sichtbar');
    check(!/Mit Wise zahlen|Pay with Wise/.test(await p.locator('body').innerText()), path + ': Wise-Text sichtbar');
    check((await p.locator('a[href^="mailto:"][data-wl-inquiry="agency"]').count()) === 1, path + ': Agency-Anfrage fehlt');
    check(p.orders.length === 0, path + ': Wise-Bestellung ohne Knopf');
    check(p.errs.length === 0, path + ': JS-Fehler ' + p.errs);
  }

  await b.close();
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label Wise UI: Wise hidden on both pages, agency inquiry kept (DE/EN).');
};
if (require.main === module) module.exports().catch(e => { console.error(e); process.exit(1); });
