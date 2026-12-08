/* White-Label-Kauf ohne Konto: Kasse öffnet ohne Anmeldung (mit Hash eines Kaufgeheimnisses), danach führt die Seite deutlich zu Konto anlegen / Anmelden.
   Nach der Anmeldung übergibt die Seite Session-Nummer UND Geheimnis zur Zuordnung; die Session-Nummer allein wird nie geschickt. */
const crypto = require('crypto');
const { chromium } = require('playwright');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };
  const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_gast';

  async function open(path, signedIn, store, statusBody) {
    const c = await b.newContext({ serviceWorkers: 'block' });
    if (store) await c.addInitScript(st => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); } }, store);
    const p = await c.newPage();
    p.calls = []; p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await p.route('**/assets/supabase-*.js', r => r.fulfill({ contentType: 'text/javascript',
      body: `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:${signedIn ? "{access_token:'t'}" : 'null'}}})}})};` }));
    await p.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const req = r.request(), url = req.url();
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (url.includes('billing-status')) { p.statusCalls = (p.statusCalls || 0) + 1; return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(statusBody || {}) }); }
      if (url.includes('whitelabel-checkout')) {
        p.calls.push({ auth: req.headers()['authorization'] || null, body: JSON.parse(req.postData() || '{}') });
        return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify({ url: checkoutUrl }) });
      }
      if (url.includes('whitelabel-license')) { const body = JSON.parse(req.postData() || '{}'); p.lic = (p.lic || []).concat([{ method: req.method(), body }]);
        return r.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(body.action === 'claim' ? { claimed: 1, license: { plan: 'professional', status: 'active' } } : { license: null, domains: [] }) }); }
      return r.fulfill({ contentType: 'application/json', headers: cors, body: '{}' });
    });
    await p.route(checkoutUrl, r => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe Kasse (Test)</h1>' }));
    await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
    await p.waitForTimeout(500);
    return p;
  }

  try {
    for (const [path, lang] of [['/einbinden/', 'de'], ['/en/embed/', 'en']]) {
      const guest = await open(path + '?gk_campaign=uk_white_label_outreach&noise=do_not_send%40example.com', false);
      const before = await guest.context().storageState();
      await guest.locator('[data-wl-inquiry="professional"]').click();
      await guest.waitForURL(checkoutUrl, { timeout: 5000 }).catch(() => {});
      check(guest.url() === checkoutUrl, path + ': Gast kommt nicht zur Kasse (' + guest.url() + ')');
      check(guest.calls.length === 1 && guest.calls[0].auth === null && guest.calls[0].body.plan === 'professional', path + ': Kasse ohne Anmeldung falsch aufgerufen ' + JSON.stringify(guest.calls));
      check(JSON.stringify(guest.calls[0]?.body.attribution) === JSON.stringify({ source: 'email', campaign: 'uk_white_label_outreach' }), path + ': Checkout-Attribution nicht auf feste Werte begrenzt');
      check(!JSON.stringify(guest.calls).includes('do_not_send'), path + ': beliebige Parameter wurden uebertragen');
      const st = await guest.context().storageState(); const org = (st.origins || []).find(o => o.origin === new URL(base).origin) || { localStorage: [] };
      const previousLocal = (before.origins.find(o => o.origin === new URL(base).origin) || { localStorage: [] }).localStorage;
      check(JSON.stringify(org.localStorage.filter(x => x.name !== 'gk-wl-secret')) === JSON.stringify(previousLocal.filter(x => x.name !== 'gk-wl-secret')), path + ': Unerwartete lokale Tracking-Daten gespeichert');
      const sec = (org.localStorage.find(x => x.name === 'gk-wl-secret') || {}).value || null;
      const hash = guest.calls[0] && guest.calls[0].body.claim_hash;
      check(/^[a-f0-9]{64}$/.test(sec || '') && hash === crypto.createHash('sha256').update(sec || '').digest('hex'), path + ': Kaufgeheimnis fehlt oder Hash passt nicht');

      const SID = 'cs_live_' + 'b'.repeat(40);
      const back = await open(path + '?wl_checkout=success&session_id=' + SID, false);
      const link = back.locator(`#wlGuestNext a[href="/konto/?lang=${lang}&action=signup&next=whitelabel"]`);
      check((await link.count()) === 1, path + ': Link zur Konto-Erstellung nach Zahlung fehlt');
      check((await back.locator(`#wlGuestNext a[href="/konto/?lang=${lang}&next=whitelabel"]`).count()) === 1, path + ': Anmelden-Link nach Zahlung fehlt');
      const text = (await back.locator('#wlGuestNext').textContent().catch(() => '')) || '';
      check(/E-Mail|email/i.test(text) && (await back.locator('#wlGuestNext').isVisible()), path + ': Hinweis auf E-Mail-Adresse fehlt oder Kasten unsichtbar');
      check((await back.evaluate(() => localStorage.getItem('gk-wl-claim'))) === SID, path + ': Kaufbeleg nicht gemerkt');
      check(back.statusCalls === 1, path + ': Kassenstatus wurde nicht abgefragt');
      check(!/Zahlung erhalten|Payment received/.test(text), path + ': ohne bestätigten Status darf nicht „Zahlung erhalten“ stehen');

      // Nicht bezahlt (Kasse noch offen): kein Erfolgskasten, kein gemerkter Kaufbeleg, klarer Hinweis
      const SID2 = 'cs_live_' + 'd'.repeat(40);
      const unpaid = await open(path + '?wl_checkout=success&session_id=' + SID2, false, null, { kind: 'plus', status: 'open' });
      check((await unpaid.locator('#wlGuestNext').count()) === 0, path + ': unbezahlte Kasse zeigt Erfolgskasten');
      check((await unpaid.evaluate(() => localStorage.getItem('gk-wl-claim'))) === null, path + ': unbezahlte Kasse als Kaufbeleg gemerkt');
      const ut = (await unpaid.locator('#wlCheckoutStatus').textContent().catch(() => '')) || '';
      check(/nicht abgeschlossen|not been completed/.test(ut), path + ': Hinweis auf offene Zahlung fehlt (' + ut + ')');

      // Bezahlt: „Zahlung erhalten“
      const paid = await open(path + '?wl_checkout=success&session_id=' + SID, false, null, { kind: 'plus', status: 'processing' });
      const pt = (await paid.locator('#wlGuestNext').textContent().catch(() => '')) || '';
      check(/Zahlung erhalten|Payment received/.test(pt), path + ': bezahlte Kasse zeigt nicht „Zahlung erhalten“');
      await unpaid.context().close(); await paid.context().close();

      const claimer = await open(path, true, { 'gk-wl-claim': SID, 'gk-wl-secret': 'c'.repeat(64) });
      const cl = (claimer.lic || []).find(x => x.body.action === 'claim');
      check(cl && cl.method === 'POST' && cl.body.session_id === SID && cl.body.secret === 'c'.repeat(64), path + ': Zuordnung ohne Nachweis aufgerufen ' + JSON.stringify(claimer.lic));
      check(!(await claimer.evaluate(() => localStorage.getItem('gk-wl-claim') || localStorage.getItem('gk-wl-secret'))), path + ': Nachweis nach Zuordnung nicht gelöscht');
      const lonely = await open(path, true, { 'gk-wl-claim': SID });
      check(!(lonely.lic || []).some(x => x.body.action === 'claim'), path + ': Session-Nummer ohne Geheimnis darf nicht gesendet werden');
      check(back.errs.length === 0, path + ': JS-Fehler ' + back.errs);

      const wise = await open(path, false);
      await wise.locator('[data-wise="business"]').click();
      await wise.waitForURL('**/konto/**', { timeout: 5000 }).catch(() => {});
      check(wise.url().includes('/konto/') && wise.calls.length === 0, path + ': Wise ohne Konto muss zur Anmeldung führen');

      const signed = await open(path, true);
      await signed.locator('[data-wl-inquiry="professional"]').click();
      await signed.waitForURL(checkoutUrl, { timeout: 5000 }).catch(() => {});
      check(signed.calls.length === 1 && signed.calls[0].auth === 'Bearer t' && !signed.calls[0].body.claim_hash, path + ': angemeldeter Kauf ohne Konto-Token oder mit unnötigem Kaufgeheimnis');
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label guest checkout: pay without account, then create account (DE/EN).');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
