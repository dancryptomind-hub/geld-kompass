// Partner-Abrechnung im Konto: Stammdaten speichern, Abrechnungen sehen und als PDF laden; Admin erstellt, bezahlt und exportiert. DE/EN.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BT = require(process.env.PLAYWRIGHT_MODULE || 'playwright')[process.env.GK_BROWSER || 'chromium'];
const BASE = process.env.BASE || 'http://localhost:8765';
const jwt = (sub) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'x'].join('.');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const PARTNER = { partner: { id: 'p-1', partnerCode: 'beratung-nord', displayName: 'Beratung Nord', status: 'active', termsAcceptedAt: '2026-12-01T09:00:00Z', demoLinks: { de: 'https://geld-kompass.com/einbinden/?ref=beratung-nord', en: 'https://geld-kompass.com/en/embed/?ref=beratung-nord' } },
  policy: { reviewHoldDays: 30, maxPaidBillingMonths: 3, tiers: [{ id: 'tier_1', minCustomers: 1, maxCustomers: 25, rateBps: 1000 }] }, progress: { confirmedCustomers: 1, activeTier: { id: 'tier_1', minCustomers: 1, maxCustomers: 25, rateBps: 1000 }, nextTier: null, customersUntilNextTier: 0 },
  counts: { confirmedCustomers: 1, pendingReview: 0, disqualified: 0 }, balances: [], ledger: [], payouts: [], referrals: [] };
const ADMIN = { pilotEnabled: true, config: { pilotEnabled: true, reviewHoldDays: 30, maxPaidMonths: 3 }, overview: { partners: 0, confirmedCustomers: 0, pendingReviewReferrals: 0, pendingLedgerEntries: 0, approvedLedgerEntries: 0, auditEvents: 0, recentAuditAlerts: [], pendingOutboxEmails: 0, cronStale: false }, partners: [], referrals: [], ledger: [], payouts: [], auditLog: [] };
const STMT = { payout_route: 'connect', connect_ready: true, id: '11111111-1111-4111-8111-111111111111', statement_number: 'GK-P-2026-000001', period_month: '2026-12', currency: 'EUR', total_minor: 2810, entry_count: 4, status: 'issued', payout_status: 'open', is_test: false, legal_name: 'Max Müller', partner_code: 'beratung-nord' };
const PDF_B64 = Buffer.from('%PDF-1.4\n%fixture\n').toString('base64');

async function setup(ctx, user, recorded) {
  const token = jwt(user.id);
  await ctx.addInitScript((s) => localStorage.setItem('gk.account.v1', JSON.stringify(s)), { access_token: token, refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user });
  await ctx.route('**/*', (r) => {
    const url = r.request().url();
    if (url.endsWith('/konto/config.js')) return r.fulfill({ contentType: 'application/javascript', body: 'window.GK_ACCOUNT_CONFIG={url:"https://cwznthfefbeglamnwyry.supabase.co",key:"sb_publishable_fixture",registrationOpen:true};' });
    if (url.startsWith(`${BASE}/billing-config.js`)) return r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, '..', 'billing-config.js'), 'utf8').replace(/whitelabelPartnerPilotEnabled:\s*(true|false)/, 'whitelabelPartnerPilotEnabled: true') });
    if (url.startsWith('https://cwznthfefbeglamnwyry.supabase.co/')) {
      const p = new URL(url).pathname, body = r.request().postDataJSON?.() || null; recorded.push({ p, body });
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (p.endsWith('/user')) return r.fulfill({ headers: cors, json: user });
      if (p.endsWith('/whitelabel-partner-billing')) {
        if (body?.action === 'list_links') return r.fulfill({ headers: cors, json: { whitelabel_allowed: false, base: { id: null, campaign: '', label: '', product: 'plus', link: 'https://geld-kompass.com/app/?ref=beratung-nord', link_en: 'https://geld-kompass.com/app/?lang=en&ref=beratung-nord', clicks_total: 9, clicks_30d: 4, customers: 1, commission_eur_minor: 390 },
          links: [{ id: '22222222-2222-4222-8222-222222222222', campaign: 'instagram', label: 'instagram', product: 'plus', link: 'https://geld-kompass.com/app/?ref=beratung-nord&c=instagram', link_en: 'https://geld-kompass.com/app/?lang=en&ref=beratung-nord&c=instagram', clicks_total: 30, clicks_30d: 12, customers: 2, commission_eur_minor: 780 }] } });
        if (body?.action === 'create_link') return r.fulfill({ headers: cors, status: body.campaign === 'neu' ? 200 : 400, json: body.campaign === 'neu' ? { ok: true } : { error: 'invalid_campaign' } });
        if (body?.action === 'archive_link') return r.fulfill({ headers: cors, json: { ok: true } });
        if (body?.action === 'connect_status') return r.fulfill({ headers: cors, json: { enabled: true, state: 'none' } });
        if (body?.action === 'connect_onboard') return r.fulfill({ headers: cors, json: { enabled: true, url: BASE + '/konto/?connect=return&lang=de' } });
        if (body?.action === 'get_profile') return r.fulfill({ headers: cors, json: { profile: { kind: 'private', legal_name: 'Max', company_name: null, street: 'Hauptstr 1', postal_code: '1', city: 'Berlin', country: process.env.TEST_COUNTRY || 'DE', tax_id: null, vat_registered: false, lang: 'de' }, min_payout_minor: 2500, payout_route: ['RU'].includes(process.env.TEST_COUNTRY) ? 'manual' : 'connect' } });
        if (body?.action === 'save_profile') return r.fulfill({ headers: cors, status: /^[A-Z]{2}$/.test(body.country) ? 200 : 400, json: /^[A-Z]{2}$/.test(body.country) ? { ok: true } : { error: 'invalid_country' } });
        if (body?.action === 'list_statements') return r.fulfill({ headers: cors, json: { statements: [{ ...STMT, payout_status: 'in_transit' }] } });
        if (body?.action === 'statement_pdf') return r.fulfill({ headers: cors, json: { filename: 'GK-P-2026-000001.pdf', pdf_base64: PDF_B64 } });
      }
      if (p.endsWith('/whitelabel-partner-admin')) {
        if (body?.action === 'list_statements') return r.fulfill({ headers: cors, json: { statements: [STMT] } });
        if (body?.action === 'issue_statements') return r.fulfill({ headers: cors, json: { ok: true, results: [{ partner_id: 'a', currency: 'EUR', status: 'issued' }, { partner_id: 'b', currency: 'EUR', status: 'below_minimum' }] } });
        if (body?.action === 'connect_balance') return r.fulfill({ headers: cors, json: { enabled: true, available: { eur: 1000 }, due: [{ currency: 'EUR', due_minor: 2810, have_minor: 1000, need_minor: 2810, missing_minor: 1810, covered: false }] } });
        if (body?.action === 'pay_statement_connect') return body.__short ? r.fulfill({ headers: cors, status: 422, json: { ok: false, error: 'insufficient_balance', currency: 'EUR', missing_minor: 1810 } }) : r.fulfill({ headers: cors, status: 422, json: { ok: false, error: 'insufficient_balance', currency: 'EUR', missing_minor: 1810 } });
        if (body?.action === 'mark_statement_paid') return r.fulfill({ headers: cors, json: { ok: true } });
        if (body?.action === 'export_statements') return r.fulfill({ headers: cors, json: { csv: '﻿Belegnummer\r\n', csv_filename: 'x.csv', summary_pdf_base64: PDF_B64, summary_filename: 'u.pdf', count: 1 } });
        return r.fulfill({ headers: cors, json: ADMIN });
      }
      if (p.endsWith('/whitelabel-partner')) return r.fulfill({ headers: cors, json: PARTNER });
      return r.fulfill({ headers: cors, json: {} });
    }
    return url.startsWith(BASE) ? r.continue() : r.abort();
  });
}

(async () => {
  const b = await BT.launch();
  try {
    for (const lang of ['de', 'en']) {
      // Partner
      {
        const rec = []; const u = { id: 'p-1', email: 'p@x.example', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} };
        const c = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block', acceptDownloads: true }); await setup(c, u, rec); const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
        await p.goto(`${BASE}/konto/?lang=${lang}`); await p.locator('#gkPartnerBilling').waitFor({ state: 'visible' });
        await p.locator('#gkPartnerLinks').waitFor({ state: 'visible' });
        assert.ok(await p.locator('#gkPartnerLinks td', { hasText: /instagram/ }).count(), 'Kampagne sichtbar');
        assert.ok(/12 \(30/.test(await p.locator('#gkPartnerLinks tbody tr').nth(1).textContent()), 'Klicks 30 Tage');
        assert.equal(await p.locator('#gkLinkProduct option').count(), 1, 'White-Label-Auswahl erst ab Stufe 3');
        await p.locator('#gkLinkName').fill('bad name!'); await p.locator('#gkLinkAdd').click();
        await p.locator('#gkPartnerLinks .pilot-msg').filter({ hasText: /\S{4}/ }).waitFor();
        assert.ok(/Buchstaben|letters/.test(await p.locator('#gkPartnerLinks .pilot-msg').textContent()), 'Fehlertext Kampagne');
        await p.locator('#gkLinkName').fill('neu'); await p.locator('#gkLinkAdd').click();
        await p.locator('#gkPartnerLinks .pilot-msg').filter({ hasText: /angelegt|created/ }).waitFor();
        assert.equal(rec.filter((r) => r.body?.action === 'create_link').pop().body.campaign, 'neu');
        assert.ok(await p.locator('#gkConnectGo').count(), 'Auszahlungskonto einrichten sichtbar');
        assert.equal(await p.locator('#gkProfKind').inputValue(), 'private');
        assert.equal(await p.locator('#gkProfVat').isVisible(), false, 'Umsatzsteuer nur bei Firma');
        await p.locator('#gkProfKind').selectOption('company'); assert.equal(await p.locator('#gkProfVat').isVisible(), true);
        await p.locator('#gkProfName').fill('Max Müller'); await p.locator('#gkProfCompany').fill('ACME Ltd'); await p.locator('#gkProfStreet').fill('Hauptstraße 1'); await p.locator('#gkProfZip').fill('10115'); await p.locator('#gkProfCity').fill('Berlin'); await p.locator('#gkProfCountry').fill('D');
        await p.locator('#gkProfSave').click(); await p.locator('#gkPartnerBilling > .pilot-msg').filter({ hasText: /\S/ }).waitFor();
        assert.ok(/2 Buchstaben|2-letter/.test(await p.locator('#gkPartnerBilling > .pilot-msg').textContent()), 'Fehlertext für falschen Ländercode');
        await p.locator('#gkProfCountry').fill('DE'); await p.locator('#gkProfSave').click();
        await p.locator('#gkPartnerBilling > .pilot-msg').filter({ hasText: /Gespeichert|Saved/ }).waitFor();
        const saved = rec.filter((r) => r.body?.action === 'save_profile').pop().body;
        assert.deepEqual([saved.kind, saved.company_name, saved.country], ['company', 'ACME Ltd', 'DE']);
        assert.ok(await p.locator('#gkPartnerBilling td', { hasText: 'GK-P-2026-000001' }).count(), 'Abrechnung sichtbar');
        assert.ok(/unterwegs|on its way/.test(await p.locator('#gkPartnerBilling .pilot-pill').first().textContent()), 'Auszahlungsstatus sichtbar');
        if (process.env.SHOT_DIR) await p.locator('#gkPartnerBilling').screenshot({ path: path.join(process.env.SHOT_DIR, `abrechnung-partner-${lang}.png`) });
        const dl = p.waitForEvent('download'); await p.locator('#gkPartnerBilling button', { hasText: 'PDF' }).click(); const d = await dl; assert.equal(d.suggestedFilename(), 'GK-P-2026-000001.pdf');
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'kein Seitenüberlauf');
        assert.deepEqual(errs, []); await c.close();
      }
      // Admin
      {
        const rec = []; const u = { id: 'adm-1', email: 'dan@x.example', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { gk_admin: true }, user_metadata: {} };
        const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', acceptDownloads: true }); await setup(c, u, rec); const p = await c.newPage();
        await p.goto(`${BASE}/konto/?lang=${lang}`); await p.locator('#gkAdminBilling').waitFor({ state: 'visible' });
        await p.locator('#gkStmtMonth').fill('2026-12');
        await p.locator('#gkStmtIssue').click(); await p.locator('#gkAdminBilling .pilot-msg').filter({ hasText: /1 / }).waitFor();
        assert.equal(rec.filter((r) => r.body?.action === 'issue_statements').pop().body.period_month, '2026-12');
        assert.ok(/fehlen|missing/.test(await p.locator('#gkConnectBalance').textContent()) && /nicht möglich|not possible/.test(await p.locator('#gkConnectBalance').textContent()), 'Hinweis: EUR nicht aufladbar');
        await p.locator('#gkAdminBilling button', { hasText: /Per Stripe auszahlen|Pay via Stripe/ }).click(); await p.locator('#gkAdminBilling .pilot-msg').filter({ hasText: /EUR.*nicht möglich|EUR is not possible/ }).waitFor();
        assert.equal(rec.filter((r) => r.body?.action === 'pay_statement_connect').pop().body.statement_id, STMT.id);
        const before = rec.filter((r) => r.body?.action === 'mark_statement_paid').length;
        await p.locator('#gkAdminBilling button', { hasText: /Bezahlt|Mark paid/ }).click();
        assert.equal(rec.filter((r) => r.body?.action === 'mark_statement_paid').length, before, 'ohne Referenz kein Aufruf');
        await p.locator(`#gkStmtRef-${STMT.id}`).fill('WISE-1'); await p.locator('#gkAdminBilling button', { hasText: /Bezahlt|Mark paid/ }).click();
        await p.waitForTimeout(150);
        assert.equal(rec.filter((r) => r.body?.action === 'mark_statement_paid').pop().body.payment_reference, 'WISE-1');
        const d1 = p.waitForEvent('download'); await p.locator('#gkStmtExport').click(); assert.equal((await d1).suggestedFilename().length > 0, true); await c.close();
      }
    }
    // Rückkehr von Stripe (?connect=return): Status wird frisch von Stripe gelesen und im Partnerbereich als eingerichtet gezeigt
    {
      const rec = []; const u = { id: 'p-1', email: 'p@x.example', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} };
      const c = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' }); await setup(c, u, rec);
      await c.route('**/functions/v1/whitelabel-partner-billing', (r) => { const body = r.request().postDataJSON?.() || {}; if (body.action === 'connect_status') { rec.push({ body }); return r.fulfill({ headers: cors, json: { enabled: true, state: body.refresh === true ? 'ready' : 'onboarding' } }); } return r.fallback(); });
      const p = await c.newPage(); await p.goto(`${BASE}/konto/?lang=de&connect=return`);
      await p.locator('#gkConnectBox').filter({ hasText: /eingerichtet/ }).waitFor();
      assert.equal(rec.filter((r) => r.body?.action === 'connect_status').pop().body.refresh, true, 'Rückkehr liest frisch von Stripe');
      assert.equal(await p.locator('#gkConnectGo').count(), 0, 'kein Einrichten-Knopf mehr');
      await c.close();
    }
    // Land ohne Stripe-Auszahlung (RU): keine Einrichtung, ehrlicher Hinweis ohne Zusage; Schweiz: Währungshinweis
    for (const [country, re, goCount] of [['RU', /nicht zugesagt|not guaranteed/, 0], ['CH', /CHF/, 1], ['DE', /EUR, GBP oder USD|EUR, GBP or USD/, 1]]) {
      process.env.TEST_COUNTRY = country;
      const rec = []; const u = { id: 'p-1', email: 'p@x.example', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} };
      const c = await b.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' }); await setup(c, u, rec); const p = await c.newPage();
      await p.goto(`${BASE}/konto/?lang=de`); await p.locator('#gkPayoutRoute').waitFor({ state: 'visible' });
      assert.ok(re.test(await p.locator('#gkPayoutRoute').textContent()), country + ' Hinweis');
      await p.waitForTimeout(200);
      assert.equal(await p.locator('#gkConnectGo').count(), goCount, country + ' Einrichten-Knopf');
      await c.close();
    }
    delete process.env.TEST_COUNTRY;
    // Klick-Zähler und Kampagne: Erstkontakt zählt einmal je Sitzung, die erste Empfehlung bleibt.
    {
      const calls = []; const c = await b.newContext({ serviceWorkers: 'block' });
      await c.route('**/*', (r) => { const u = r.request().url(); if (u.includes('/functions/v1/partner-click')) { calls.push(r.request().postDataJSON()); return r.fulfill({ headers: cors, json: { ok: true } }); } if (u.startsWith('https://cwznthfefbeglamnwyry.supabase.co/')) return r.fulfill({ headers: cors, json: {} }); return u.startsWith(BASE) ? r.continue() : r.abort(); });
      const p = await c.newPage();
      await p.goto(`${BASE}/einbinden/?ref=beratung-nord&c=Instagram`); await p.waitForTimeout(400);
      assert.deepEqual(calls, [{ ref: 'beratung-nord', c: 'instagram' }]);
      assert.deepEqual(await p.evaluate(() => [localStorage.getItem('gk-wl-partner-ref'), localStorage.getItem('gk-wl-partner-campaign')]), ['beratung-nord', 'instagram']);
      await p.goto(`${BASE}/einbinden/?ref=beratung-nord&c=Instagram`); await p.waitForTimeout(300);
      assert.equal(calls.length, 1, 'derselbe Link in derselben Sitzung zählt nicht doppelt');
      await p.goto(`${BASE}/einbinden/?ref=anderer-partner&c=blog`); await p.waitForTimeout(300);
      assert.deepEqual(await p.evaluate(() => [localStorage.getItem('gk-wl-partner-ref'), localStorage.getItem('gk-wl-partner-campaign')]), ['beratung-nord', 'instagram'], 'erste Empfehlung bleibt');
      await p.goto(`${BASE}/einbinden/?ref=%3Cscript%3E&c=x`); await p.waitForTimeout(300);
      assert.equal(calls.length, 2, 'ungültiger Code wird nicht gezählt, nur der zweite Partner');
      await c.close();
    }
    console.log('Partner-Abrechnung UI: Stammdaten (privat/Firma, Fehlertext), Abrechnungsliste mit Status und PDF, Admin erstellen/bezahlen/exportieren (DE/EN, mobil).');
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
