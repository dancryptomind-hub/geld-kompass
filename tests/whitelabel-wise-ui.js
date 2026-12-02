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

  for (const path of ['/einbinden/', '/en/embed/']) {
    const offer = await open(path, '2026-12-01T12:00:00Z', true);
    check(!(await offer.content()).includes('wise.com/pay/'), path + ': fester Wise-Link auf der Seite');
    check(await offer.locator('[data-wise="offer"]').isVisible(), path + ': Aktionsknopf fehlt');
    check(!(await offer.locator('[data-wise="professional"]').isVisible()), path + ': regulaerer Professional-Knopf waehrend Aktion sichtbar');
    check((await offer.locator('#ebWise a[href^="mailto:"][href*="Agency"]').count()) === 1, path + ': Agency-Anfrage fehlt');
    check((await offer.locator('[data-wise="agency"]').count()) === 0, path + ': Agency-Zahlknopf noch da');
    await offer.locator('[data-wise="business"]').click();
    await offer.waitForTimeout(500);
    check(offer.orders.length === 1 && offer.orders[0].plan === 'business' && offer.orders[0].interval === 'year', path + ': Bestellung falsch ' + JSON.stringify(offer.orders));
    check(offer.url().includes(path), path + ': sofort weitergeleitet statt Referenz zu zeigen');
    const panel = offer.locator('#wlWiseOrder');
    check(await panel.isVisible().catch(() => false), path + ': Bestellanzeige fehlt');
    const text = (await panel.textContent().catch(() => '')) || '';
    check(text.includes(reference) && /2[.,]?388/.test(text), path + ': Referenz oder Betrag fehlt');
    check((await panel.locator(`a[href="${payUrl}"]`).count().catch(() => 0)) === 1, path + ': Link zu Wise fehlt');
    check(offer.errs.length === 0, path + ': JS-Fehler ' + offer.errs);

    const regular = await open(path, '2026-12-10T12:00:00Z', true);
    check(await regular.locator('[data-wise="professional"]').isVisible(), path + ': Professional ausserhalb der Aktion fehlt');
    check(!(await regular.locator('[data-wise="offer"]').isVisible()), path + ': Aktionsknopf ausserhalb der Aktion sichtbar');

    const guest = await open(path, '2026-12-10T12:00:00Z', false);
    await guest.locator('[data-wise="professional"]').click();
    await guest.waitForURL('**/konto/**', { timeout: 5000 }).catch(() => {});
    check(guest.url().includes('next=whitelabel') && guest.orders.length === 0, path + ': Gast nicht zur Anmeldung geleitet');
  }

  await b.close();
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label Wise UI: order before payment, reference shown, offer and agency paths correct (DE/EN).');
};
if (require.main === module) module.exports().catch(e => { console.error(e); process.exit(1); });
