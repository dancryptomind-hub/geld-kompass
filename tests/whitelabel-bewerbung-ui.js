// Bewerbungsformular auf der Partner-Seite (DE/EN, Desktop und 390 px) und Admin-Ansicht „Bewerbungen“.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BT = require(process.env.PLAYWRIGHT_MODULE || 'playwright')[process.env.GK_BROWSER || 'chromium'];
const BASE = process.env.BASE || 'http://localhost:8765';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const jwt = (sub) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'x'].join('.');

(async () => {
  const b = await BT.launch();
  try {
    for (const lang of ['de', 'en']) for (const width of [1280, 390]) {
      const posted = []; let mode = 'ok';
      const c = await b.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
      await c.route('**/*', (r) => {
        const u = r.request().url();
        if (u.includes('/functions/v1/partner-apply')) { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); posted.push({ headers: r.request().headers(), body: r.request().postDataJSON() }); return mode === 'rate' ? r.fulfill({ status: 429, headers: cors, json: { error: 'rate_limited' } }) : r.fulfill({ headers: cors, json: { ok: true } }); }
        if (u.startsWith('https://cwznthfefbeglamnwyry.supabase.co/')) return r.fulfill({ headers: cors, json: {} });
        return u.startsWith(BASE) ? r.continue() : r.abort();
      });
      const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await p.addInitScript((l) => localStorage.setItem('geld-kompass-lang', l), lang);
      await p.goto(`${BASE}${lang === 'de' ? '/partner/' : '/en/partner/'}`);
      // beide Knöpfe führen zum Formular
      assert.equal(await p.locator('a[href="#apply"]').count(), 2);
      await p.locator('#apply').waitFor();
      // Landesliste gefüllt und lokalisiert
      assert.ok((await p.locator('#apCountry option').count()) > 60);
      assert.ok(/Deutschland|Germany/.test(await p.locator('#apCountry option[value=DE]').textContent()));
      // Honeypot nicht sichtbar, nicht fokussierbar
      const trap = await p.locator('#apTrap').boundingBox(); assert.ok(!trap || trap.x < -1000 || trap.width <= 1, 'Honeypot liegt außerhalb des sichtbaren Bereichs');
      assert.equal(await p.locator('#apTrap').getAttribute('tabindex'), '-1');
      // Leere Abgabe: Fehler, kein Netzwerkaufruf
      await p.waitForTimeout(100);
      await p.locator('#apSend').click();
      assert.ok((await p.locator('#apMsg').textContent()).length > 5, 'Fehlertext');
      assert.equal(posted.length, 0);
      // Pflicht Schritt für Schritt
      await p.locator('#apName').fill('Max Müller'); await p.locator('#apEmail').fill('max@example.com'); await p.locator('#apCountry').selectOption('DE');
      await p.locator('#apSend').click(); assert.ok(/Kanal|channel/.test(await p.locator('#apMsg').textContent()), 'Kanal fehlt');
      await p.locator('input[name=channels][value=instagram]').check(); await p.locator('input[name=channels][value=friends]').check();
      await p.locator('#apSend').click(); assert.ok(/Profil-Link|profile link/.test(await p.locator('#apMsg').textContent()), 'Profil oder Webseite fehlt');
      await p.locator('#apWebsite').fill('meinblog.de');
      await p.locator('#apSend').click(); assert.ok(/Datenschutz|privacy/.test(await p.locator('#apMsg').textContent()), 'Zustimmung fehlt');
      assert.equal(posted.length, 0, 'bis hier kein Versand');
      if (width === 390) assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'kein Seitenüberlauf');
      // Ratenbegrenzung: freundliche Meldung
      mode = 'rate'; await p.locator('#apConsent').check(); await p.locator('#apLang').selectOption('ru');
      await p.locator('#apSend').click(); await p.locator('#apMsg').filter({ hasText: /Zu viele|Too many/ }).waitFor();
      mode = 'ok'; await p.locator('#apSend').click(); await p.locator('#apOk').waitFor({ state: 'visible' });
      assert.equal(await p.locator('#apForm').isVisible(), false, 'Formular nach Erfolg weg');
      const last = posted[posted.length - 1].body;
      assert.deepEqual([last.name, last.country, last.lang, last.ui_lang, last.consent, last.homepage_url], ['Max Müller', 'DE', 'ru', lang, true, '']);
      assert.deepEqual(last.channels.sort(), ['friends', 'instagram']);
      assert.equal(last.website, 'meinblog.de'); assert.equal(last.social_links, ''); assert.ok(last.opened_at > 0);
      assert.ok(!('mailto' in last));
      if (process.env.SHOT_DIR && width === 390) { await p.locator('#apOk').scrollIntoViewIfNeeded(); }
      assert.deepEqual(errs, []);
      await c.close();
    }
    // Screenshots des leeren Formulars
    if (process.env.SHOT_DIR) for (const lang of ['de', 'en']) { const c = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' }); await c.route('**/*', (r) => r.request().url().startsWith(BASE) ? r.continue() : r.abort()); const p = await c.newPage(); await p.addInitScript((l) => localStorage.setItem('geld-kompass-lang', l), lang); await p.goto(`${BASE}${lang === 'de' ? '/partner/' : '/en/partner/'}`); await p.locator('#apply').screenshot({ path: path.join(process.env.SHOT_DIR, `bewerbung-${lang}.png`) }); await c.close(); }
    // Admin: Annehmen / Ablehnen
    {
      const rec = []; const u = { id: 'adm-1', email: 'dan@x.example', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { gk_admin: true }, user_metadata: {} };
      const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
      await c.addInitScript((s) => localStorage.setItem('gk.account.v1', JSON.stringify(s)), { access_token: jwt('adm-1'), refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user: u });
      const APPS = [{ id: '33333333-3333-4333-8333-333333333333', created_at: '2026-12-12T10:00:00Z', name: 'Max Müller', email: 'max@example.com', country: 'DE', lang: 'de', channels: ['instagram', 'friends'], social_links: 'https://instagram.com/max', website: null, pitch: 'Ich erzähle es Freunden.', status: 'new' }];
      await c.route('**/*', (r) => {
        const url = r.request().url();
        if (url.endsWith('/konto/config.js')) return r.fulfill({ contentType: 'application/javascript', body: 'window.GK_ACCOUNT_CONFIG={url:"https://cwznthfefbeglamnwyry.supabase.co",key:"sb_publishable_fixture",registrationOpen:true};' });
        if (url.startsWith(`${BASE}/billing-config.js`)) return r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, '..', 'billing-config.js'), 'utf8').replace(/whitelabelPartnerPilotEnabled:\s*(true|false)/, 'whitelabelPartnerPilotEnabled: true') });
        if (url.startsWith('https://cwznthfefbeglamnwyry.supabase.co/')) {
          const pth = new URL(url).pathname, body = r.request().postDataJSON?.() || null; rec.push({ pth, body });
          if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
          if (pth.endsWith('/user')) return r.fulfill({ headers: cors, json: u });
          if (pth.endsWith('/whitelabel-partner-admin')) {
            if (body?.action === 'list_applications') return r.fulfill({ headers: cors, json: { applications: APPS } });
            if (body?.action === 'decide_application') return r.fulfill({ headers: cors, json: { ok: true, status: body.decision === 'accept' ? 'needs_account' : 'rejected' } });
            return r.fulfill({ headers: cors, json: { pilotEnabled: true, config: { pilotEnabled: true, reviewHoldDays: 30, maxPaidMonths: 3 }, overview: { partners: 0, confirmedCustomers: 0, pendingReviewReferrals: 0, pendingLedgerEntries: 0, approvedLedgerEntries: 0, auditEvents: 0, recentAuditAlerts: [], pendingOutboxEmails: 0, cronStale: false }, partners: [], referrals: [], ledger: [], payouts: [], auditLog: [] } });
          }
          return r.fulfill({ headers: cors, json: {} });
        }
        return url.startsWith(BASE) ? r.continue() : r.abort();
      });
      const p = await c.newPage(); await p.goto(`${BASE}/konto/?lang=de`);
      await p.locator('#gkAdminApplications').waitFor({ state: 'visible' });
      const txt = await p.locator('#gkAdminApplications').textContent();
      assert.ok(/Max Müller/.test(txt) && /instagram\.com\/max/.test(txt) && /Instagram, Freunde/.test(txt) && /Ich erzähle es Freunden/.test(txt));
      await p.locator('#gkAdminApplications button', { hasText: 'Annehmen' }).click(); await p.locator('#gkAdminApplications .pilot-msg').filter({ hasText: /Konto/ }).waitFor();
      assert.deepEqual([rec.filter((r) => r.body?.action === 'decide_application').pop().body.decision], ['accept']);
      await p.locator('#gkAdminApplications button', { hasText: 'Ablehnen' }).click(); await p.locator('#gkAdminApplications .pilot-msg').filter({ hasText: 'Abgelehnt' }).waitFor();
      await c.close();
    }
    console.log('Bewerbungsformular: Pflichtfelder, Honeypot unsichtbar, Ratenbegrenzung, Erfolg, DE/EN, mobil ohne Überlauf; Admin-Bewerbungen annehmen/ablehnen.');
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
