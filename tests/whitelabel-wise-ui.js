/* Wise-Preise sind von den White-Label-Seiten verschwunden (Dan, 11.12.2026): keine Wise-Knöpfe, keine Wise-Beträge, kein Wise-Text.
   Krypto-Knöpfe bleiben unverändert. Das Wise-Backend bleibt bestehen und wird hier nicht berührt. */
const { chromium } = require('playwright');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };
  try {
    for (const path of ['/einbinden/', '/en/embed/']) {
      const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin' });
      const p = await c.newPage();
      p.errs = [];
      p.on('pageerror', e => p.errs.push(e.message));
      // Auch bei eingeschalteter Wise-Option dürfen die Seiten nichts anzeigen.
      await p.route('**/billing-config.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'window.GK_BILLING={enabled:true,whitelabelCheckoutEnabled:true,whitelabelWiseEnabled:true,whitelabelPartnerPilotEnabled:false,cryptoEnabled:true};' }));
      await p.route('https://cwznthfefbeglamnwyry.supabase.co/**', r => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
      await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
      await p.waitForTimeout(600);
      const html = await p.content();
      const text = await p.locator('body').innerText();
      check(!/wise/i.test(text.replace(/otherwise/gi, '')), path + ': das Wort Wise steht noch auf der Seite');
      check((await p.locator('[data-wise]').count()) === 0, path + ': Wise-Knöpfe sind noch im Quelltext');
      check(!html.includes('wise.com'), path + ': Wise-Link im Quelltext');
      check(!/für 12 Monate|for 12 months/.test(text), path + ': 12-Monats-Preis steht noch da');
      check((await p.locator('[data-crypto-plan]').count()) === 2, path + ': Krypto-Knöpfe unverändert erwartet');
      check((await p.locator('a[data-wl-inquiry="agency"]').count()) === 1, path + ': Agency-Anfrage fehlt');
      check(p.errs.length === 0, path + ': JS-Fehler ' + p.errs);
      await c.close();
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label pages: no Wise buttons or prices (DE/EN), crypto buttons unchanged.');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
