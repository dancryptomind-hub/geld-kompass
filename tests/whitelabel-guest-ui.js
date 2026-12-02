/* White-Label-Kauf ohne Konto: Kasse öffnet ohne Anmeldung, danach führt die Seite zur Konto-Erstellung. */
const { chromium } = require('playwright');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };
  const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_gast';

  async function open(path, signedIn) {
    const c = await b.newContext({ serviceWorkers: 'block' });
    const p = await c.newPage();
    p.calls = []; p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await p.route('**/assets/supabase-*.js', r => r.fulfill({ contentType: 'text/javascript',
      body: `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:${signedIn ? "{access_token:'t'}" : 'null'}}})}})};` }));
    await p.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const req = r.request(), url = req.url();
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (url.includes('whitelabel-checkout')) {
        p.calls.push({ auth: req.headers()['authorization'] || null, body: JSON.parse(req.postData() || '{}') });
        return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ url: checkoutUrl }) });
      }
      return r.fulfill({ contentType: 'application/json', headers: cors, body: url.includes('whitelabel-license') ? JSON.stringify({ license: null, domains: [] }) : '{}' });
    });
    await p.route(checkoutUrl, r => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe Kasse (Test)</h1>' }));
    await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(500);
    return p;
  }

  try {
    for (const [path, lang] of [['/einbinden/', 'de'], ['/en/embed/', 'en']]) {
      const guest = await open(path, false);
      await guest.locator('[data-wl-inquiry="professional"]').click();
      await guest.waitForURL(checkoutUrl, { timeout: 5000 }).catch(() => {});
      check(guest.url() === checkoutUrl, path + ': Gast kommt nicht zur Kasse (' + guest.url() + ')');
      check(guest.calls.length === 1 && guest.calls[0].auth === null && guest.calls[0].body.plan === 'professional', path + ': Kasse ohne Anmeldung falsch aufgerufen ' + JSON.stringify(guest.calls));

      const back = await open(path + '?wl_checkout=success', false);
      const link = back.locator(`a[href="/konto/?lang=${lang}&action=signup&next=whitelabel"]`);
      check((await link.count()) === 1, path + ': Link zur Konto-Erstellung nach Zahlung fehlt');
      const text = (await back.locator('#wlCheckoutStatus').textContent().catch(() => '')) || '';
      check(/E-Mail|email/i.test(text), path + ': Hinweis auf E-Mail-Adresse fehlt');
      check(back.errs.length === 0, path + ': JS-Fehler ' + back.errs);

      const wise = await open(path, false);
      await wise.locator('[data-wise="business"]').click();
      await wise.waitForURL('**/konto/**', { timeout: 5000 }).catch(() => {});
      check(wise.url().includes('/konto/') && wise.calls.length === 0, path + ': Wise ohne Konto muss zur Anmeldung führen');

      const signed = await open(path, true);
      await signed.locator('[data-wl-inquiry="professional"]').click();
      await signed.waitForURL(checkoutUrl, { timeout: 5000 }).catch(() => {});
      check(signed.calls.length === 1 && signed.calls[0].auth === 'Bearer t', path + ': angemeldeter Kauf ohne Konto-Token');
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label guest checkout: pay without account, then create account (DE/EN).');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
