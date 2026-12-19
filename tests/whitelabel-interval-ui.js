/* Laufzeit-Auswahl Monat/Jahr (Dan, 11.12.2026): Professional 79,95 €/Monat oder 899,95 €/Jahr, Business 199,95 €/Monat oder 2.199,95 €/Jahr.
   Jahreslizenz nur in EUR, nie mit der Aktion, Kauf sendet die gewählte Laufzeit, Lizenz zeigt Laufzeit und Datum. */
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url'), nodePath = require('node:path');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const { catalog } = await import(pathToFileURL(nodePath.join(__dirname, '..', 'whitelabel-policy.mjs')).href);
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };
  const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_laufzeit';

  async function open(path, now, license) {
    const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 1100, height: 1000 } }); // Euro-Region (seit 19.12.2026 Währung nach Region)
    const p = await c.newPage();
    p.calls = []; p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.setFixedTime(new Date(now));
    await p.route('**/assets/supabase-*.js', r => r.fulfill({ contentType: 'text/javascript',
      body: `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:${license ? "{access_token:'t'}" : 'null'}}})}})};` }));
    await p.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const req = r.request(), url = req.url();
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (url.includes('whitelabel-offer')) return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(catalog(Date.parse(now))) });
      if (url.includes('whitelabel-checkout')) { p.calls.push(JSON.parse(req.postData() || '{}')); return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ url: checkoutUrl }) }); }
      if (url.includes('whitelabel-license')) return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ license: license, domains: [] }) });
      return r.fulfill({ contentType: 'application/json', headers: cors, body: '{}' });
    });
    await p.route(checkoutUrl, r => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe Kasse (Test)</h1>' }));
    await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(600);
    return p;
  }
  const price = (p, plan) => p.locator(`[data-wl-price="${plan}"]`).innerText().then(t => t.replace(/\s+/g, ' ').trim());
  const digits = t => t.replace(/[^0-9]/g, '');

  try {
    for (const [path, de] of [['/einbinden/', true], ['/en/embed/', false]]) {
      const p = await open(path, '2026-12-10T12:00:00Z');
      check(digits(await price(p, 'professional')) === '79' && digits(await price(p, 'business')) === '199', path + ': Monatspreise 79/199 fehlen');
      check((await p.locator('[data-wl-interval="month"]').getAttribute('aria-pressed')) === 'true', path + ': Monat nicht vorgewählt');
      await p.locator('[data-wl-interval="year"]').click();
      check(digits(await price(p, 'professional')) === '89995', path + ': Professional Jahr nicht 899,95 (' + await price(p, 'professional') + ')');
      check(digits(await price(p, 'business')) === '219995', path + ': Business Jahr nicht 2.199,95 (' + await price(p, 'business') + ')');
      check(digits(await price(p, 'agency')) === '399', path + ': Agency bleibt ab 399');
      const subs = await p.locator('.eb-subprice[data-sub-month]').allInnerTexts();
      check(subs.length === 2 && subs.every(t => de ? /pro Jahr/.test(t) : /per year/.test(t)), path + ': Untertitel nicht auf Jahr umgestellt ' + subs);
      const notes = (await p.locator('.eb-year-note').allInnerTexts()).join(' | ');
      check(/49/.test(notes) && /189/.test(notes), path + ': Ersparnis 49 / 189 fehlt (' + notes + ')');
      check((await p.locator('a[data-wl-inquiry="agency"]').count()) === 1, path + ': Agency bleibt nur Anfrage');
      await p.locator('[data-wl-interval="month"]').click();
      check(digits(await price(p, 'professional')) === '79' && (await p.locator('.eb-year-note').count()) === 0, path + ': Zurück auf Monat fehlgeschlagen');
      // Fremdwährung: Jahreslizenz gesperrt, Monatspreis bleibt.
      await p.selectOption('#wlCurrency', 'GBP');
      check(await p.locator('[data-wl-interval="year"]').isEnabled(), path + ': Jahr in GBP muss wählbar sein (Länderpreise an)');
      check(/79/.test(await price(p, 'professional')), path + ': GBP-Monatspreis fehlt');
      await p.selectOption('#wlCurrency', 'EUR');
      check(await p.locator('[data-wl-interval="year"]').isEnabled(), path + ': Jahr in EUR wieder wählbar erwartet');
      check(p.errs.length === 0, path + ': JS-Fehler ' + p.errs);
      await p.context().close();

      // Kauf sendet die gewählte Laufzeit.
      for (const [wanted, plan] of [['year', 'business'], ['month', 'professional'], ['year', 'professional']]) {
        const q = await open(path, '2026-12-10T12:00:00Z');
        await q.locator(`[data-wl-interval="${wanted}"]`).click();
        await q.locator(`[data-wl-inquiry="${plan}"]`).click();
        await q.waitForURL(checkoutUrl, { timeout: 5000 }).catch(() => {});
        check(q.calls.length === 1 && q.calls[0].interval === wanted && q.calls[0].plan === plan && q.calls[0].currency === 'EUR', path + ': Kauf sendet falsche Laufzeit ' + JSON.stringify(q.calls));
        await q.context().close();
      }

      // Weihnachtsaktion: gilt für den Monat, nie für das Jahr.
      const x = await open(path, '2026-12-25T12:00:00Z');
      check(/39/.test(await price(x, 'professional')) && !(await x.locator('#wlOffer').isHidden()), path + ': Aktion im Monat fehlt');
      await x.locator('[data-wl-interval="year"]').click();
      check(digits(await price(x, 'professional')) === '89995' && await x.locator('#wlOffer').isHidden() && (await x.locator('.eb-sale').count()) === 0, path + ': Aktion darf nicht auf der Jahreslizenz stehen');
      await x.locator('[data-wl-interval="month"]').click();
      check(/39/.test(await price(x, 'professional')) && !(await x.locator('#wlOffer').isHidden()), path + ': Aktion nach Rückwechsel auf Monat fehlt');
      await x.context().close();

      // Lizenzanzeige mit Laufzeit und Datum.
      const lic = { plan: 'professional', status: 'active', provider: 'stripe', interval: 'year', domainLimit: 3, currentPeriodEnd: '2027-12-11T10:00:00.000Z', cancelAtPeriodEnd: false };
      const l = await open(path + '?wl_checkout=success&session_id=cs_test_laufzeit', '2026-12-11T12:00:00Z', lic);
      await l.locator('#wlLicenseTerm').waitFor({ timeout: 10000 });
      const term = await l.locator('#wlLicenseTerm').innerText();
      check((de ? /Jahreslizenz/.test(term) && /11\. Dezember 2027/.test(term) && /verlängert/.test(term) : /Annual licence/.test(term) && /11 December 2027/.test(term) && /renews/.test(term)), path + ': Laufzeit/Datum falsch ' + term);
      await l.context().close();
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label term UI: monthly/annual prices, EUR-only annual, no offer on annual, purchase sends term, licence shows term and date (DE/EN).');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
