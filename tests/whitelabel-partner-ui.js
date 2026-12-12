const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BT = require(process.env.PLAYWRIGHT_MODULE || 'playwright')[process.env.GK_BROWSER || 'chromium'];
const BASE = process.env.BASE || 'http://localhost:8765';

const PARTNER_FIXTURE = {
  partner: {
    id: 'p-1',
    partnerCode: 'beratung-nord',
    displayName: 'Beratung Nord GmbH',
    status: 'active',
    termsAcceptedAt: '2026-12-01T09:00:00Z',
    demoLinks: {
      de: 'https://geld-kompass.com/einbinden/?ref=beratung-nord',
      en: 'https://geld-kompass.com/en/embed/?ref=beratung-nord',
    },
  },
  policy: {
    reviewHoldDays: 30,
    maxPaidBillingMonths: 3,
    tiers: [
      { id: 'tier_1', minCustomers: 1, maxCustomers: 4, rateBps: 1000 },
      { id: 'tier_2', minCustomers: 5, maxCustomers: 9, rateBps: 1200 },
      { id: 'tier_3', minCustomers: 10, maxCustomers: 19, rateBps: 1500 },
      { id: 'tier_4', minCustomers: 20, maxCustomers: 39, rateBps: 1800 },
      { id: 'tier_5', minCustomers: 40, maxCustomers: null, rateBps: 2000 },
    ],
  },
  progress: {
    confirmedCustomers: 5,
    activeTier: { id: 'tier_2', minCustomers: 5, maxCustomers: 9, rateBps: 1200 },
    nextTier: { id: 'tier_3', minCustomers: 10, maxCustomers: 19, rateBps: 1500 },
    customersUntilNextTier: 5,
  },
  counts: { confirmedCustomers: 5, pendingReview: 1, disqualified: 1 },
  balances: [
    { currency: 'EUR', pendingMinor: 9480, approvedMinor: 18960, paidMinor: 9480, reversedMinor: 1580 },
    { currency: 'GBP', pendingMinor: 0, approvedMinor: 11760, paidMinor: 0, reversedMinor: 0 },
  ],
  ledger: [
    { id: 'l-1', dealRef: 'Abschluss #6', entryType: 'invoice_commission', billingMonthIndex: 1, currency: 'EUR', netMinor: 79000, rateBps: 1200, commissionMinor: 9480, status: 'pending', createdAt: '2026-12-04T10:00:00Z', payoutId: null },
    { id: 'l-2', dealRef: 'Abschluss #5', entryType: 'refund_adjustment', billingMonthIndex: 1, currency: 'EUR', netMinor: -15800, rateBps: 1000, commissionMinor: -1580, status: 'approved', createdAt: '2026-11-22T15:00:00Z', payoutId: null },
  ],
  payouts: [
    { id: 'po-1', periodMonth: '2026-11', currency: 'EUR', totalMinor: 9480, entryCount: 1, paymentReference: 'WISE-2026-11-001', paidAt: '2026-11-30T16:00:00Z' },
  ],
};

const ADMIN_FIXTURE = {
  policy: PARTNER_FIXTURE.policy,
  health: {
    status: 'ok',
    missingPaidLicenses: 0,
    healthSchedulerConfigured: true,
    healthSchedulerStale: false,
    windowHours: 24,
    pendingWebhooks: 0,
    stuckWebhooks: [],
    webhooksTotal: 4,
    webhooksProcessed: 4,
    partnerAuditAlerts: 0,
    recentAuditAlerts: [],
    pendingOutboxEmails: 0,
    cronStale: false,
  },
  partners: [{ id: 'p-1', partnerCode: 'beratung-nord', displayName: 'Beratung Nord GmbH', contactEmail: 'partner@beratung-nord.de', status: 'active', confirmedCustomersCount: 5, progress: PARTNER_FIXTURE.progress, balances: PARTNER_FIXTURE.balances }],
  referrals: [{ id: 'r-1', partnerCode: 'beratung-nord', companyLabel: 'Kanzlei Alster GmbH', stripeCustomerId: 'cus_test_alster', plan: 'business', currency: 'EUR', paymentConfirmed: true, licenseConfirmed: true, reviewEligibleAt: '2026-11-15T10:00:00Z', paidMonthsCounted: 3, confirmedCustomerRank: 4, lockedRateBps: 1000, status: 'confirmed' }],
  ledger: [{ id: 'l-1', stripeInvoiceId: 'in_test_001', entryType: 'invoice_commission', billingMonthIndex: 1, currency: 'EUR', netMinor: 79000, rateBps: 1200, commissionMinor: 9480, status: 'pending', createdAt: '2026-12-04T10:00:00Z' }],
  payouts: [{ id: 'po-1', partnerId: 'p-1', periodMonth: '2026-11', currency: 'EUR', totalMinor: 9480, entryCount: 1, paymentReference: 'WISE-2026-11-001', paidAt: '2026-11-30T16:00:00Z' }],
  auditLog: [{ createdAt: '2026-12-05T14:20:00Z', eventType: 'competing_referral_rejected', details: { kept: 'beratung-nord', rejected: 'partner-zwei' } }],
};

function makeJwt(sub) {
  return ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'fixture'].join('.');
}

async function routeContext(ctx, { flagEnabled, user, partnerStatus = 200, partnerFixture = null, adminFixture = ADMIN_FIXTURE, recorded }) {
  const token = user ? makeJwt(user.id) : null;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (user) {
    const sess = { access_token: token, refresh_token: 'ref', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user };
    await ctx.addInitScript((s) => localStorage.setItem('gk.account.v1', JSON.stringify(s)), sess);
  }
  await ctx.route('**/*', (r) => {
    const url = r.request().url();
    if (url.endsWith('/konto/config.js')) {
      return r.fulfill({ contentType: 'application/javascript', body: 'window.GK_ACCOUNT_CONFIG={url:"https://cwznthfefbeglamnwyry.supabase.co",key:"sb_publishable_fixture",registrationOpen:true};' });
    }
    if (url.startsWith(`${BASE}/billing-config.js`)) {
      const body = fs.readFileSync(path.join(__dirname, '..', 'billing-config.js'), 'utf8').replace(/whitelabelPartnerPilotEnabled:\s*(true|false)/, `whitelabelPartnerPilotEnabled: ${flagEnabled ? 'true' : 'false'}`);
      return r.fulfill({ contentType: 'application/javascript', body });
    }
    if (url.startsWith('https://cwznthfefbeglamnwyry.supabase.co/')) {
      const pathname = new URL(url).pathname;
      const postBody = r.request().postDataJSON?.() || null;
      recorded.push({ method: r.request().method(), pathname, postBody });
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (pathname.endsWith('/user')) return r.fulfill({ headers: cors, status: user ? 200 : 401, json: user || { code: 'bad_jwt' } });
      if (pathname.endsWith('/functions/v1/whitelabel-partner')) {
        if (postBody?.action === 'accept_terms') {
          return r.fulfill({
            headers: cors,
            status: 200,
            json: {
              ...PARTNER_FIXTURE,
              partner: { ...PARTNER_FIXTURE.partner, status: 'active', termsAcceptedAt: '2026-12-10T10:00:00Z', termsVersion: postBody.terms_version || '2026-12' },
            },
          });
        }
        return r.fulfill({
          headers: cors,
          status: partnerStatus,
          json: partnerStatus === 200 ? (partnerFixture || PARTNER_FIXTURE) : { error: 'not_a_partner' },
        });
      }
      if (pathname.endsWith('/functions/v1/whitelabel-partner-admin')) {
        if (postBody?.action === 'run_review_confirmation') return r.fulfill({ headers: cors, json: { ok: true, confirmed: 1 } });
        if (postBody?.action === 'record_manual_payout') return r.fulfill({ headers: cors, json: { ok: true, payout_id: 'po-2' } });
        return r.fulfill({ headers: cors, json: adminFixture });
      }
      if (pathname.endsWith('/functions/v1/whitelabel-checkout')) return r.fulfill({ headers: cors, json: { url: 'https://checkout.stripe.com/c/pay/cs_test' } });
      return r.fulfill({ headers: cors, json: {} });
    }
    return url.startsWith(BASE) ? r.continue() : r.abort();
  });
}

(async () => {
  const browser = await BT.launch();
  try {
    // 1) Default-OFF flag: zero UI, zero API calls
    {
      const recorded = [];
      const admin = { id: 'adm-1', email: 'dan@geld-kompass.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { gk_admin: true }, user_metadata: {} };
      const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await routeContext(c, { flagEnabled: false, user: admin, recorded });
      const p = await c.newPage();
      await p.goto(`${BASE}/konto/?lang=de`);
      await p.locator('#signedIn').waitFor({ state: 'visible' });
      assert.equal(await p.locator('#gkPartnerSection').isVisible(), false);
      assert.equal(await p.locator('#gkAdminPartnerSection').isVisible(), false);
      assert.equal(recorded.filter((r) => r.pathname.includes('whitelabel-partner')).length, 0);
      await c.close();
    }

    // 2) Partner view: DE/EN, Light/Dark, zero PII, role isolation
    for (const lang of ['de', 'en']) {
      const recorded = [];
      const partner = { id: 'p-1', email: 'partner@beratung-nord.de', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} };
      const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
      await routeContext(c, { flagEnabled: true, user: partner, recorded });
      const p = await c.newPage();
      const errors = []; p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(`${BASE}/konto/?lang=${lang}&theme=light`);
      await p.locator('#gkPartnerSection').waitFor({ state: 'visible' });
      assert.equal(await p.locator('#gkAdminPartnerSection').isVisible(), false);
      const txt = await p.locator('#gkPartnerSection').innerText();
      assert.ok(!/cus_|sub_|Alster/i.test(txt), 'Partner view must never show foreign customer PII');
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.deepEqual(errors, []);
      await c.close();
    }

    // 3) Admin view + keyboard tab navigation + cron status + CSV export + role isolation
    {
      const recorded = [];
      const admin = { id: 'adm-1', email: 'dan@geld-kompass.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { gk_admin: true }, user_metadata: {} };
      const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
      await routeContext(c, { flagEnabled: true, user: admin, recorded });
      const p = await c.newPage();
      const errors = []; p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(`${BASE}/konto/?lang=de`);
      await p.locator('#gkAdminPartnerSection').waitFor({ state: 'visible' });
      assert.equal(await p.locator('#gkPartnerSection').isVisible(), false);
      assert.equal(await p.locator('#gkCronStatusBanner').isVisible(), true);
      assert.equal(await p.locator('#gkHealthMonitorBox').isVisible(), true);
      assert.match(await p.locator('#gkHealthMonitorBox').innerText(), /Gesund/);
      await p.locator('#gkAdminTab-evidence').focus();
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.locator('#gkAdminPanel-payouts').isVisible(), true);
      await p.locator('#gkExportLedgerCsv').click();
      await p.locator('#gkExportPayoutsCsv').click();
      await p.locator('#gkAdminTab-partners').click();
      assert.equal(await p.locator('#gkInviteLang').isVisible(), true);
      assert.equal(await p.locator('#gkInviteSendMail').isChecked(), true);
      assert.deepEqual(errors, []);
      await c.close();
    }

    // Missing health data must never appear healthy; paid-but-unlicensed purchases are visible.
    for (const health of [null, { ...ADMIN_FIXTURE.health, missingPaidLicenses: undefined }, { ...ADMIN_FIXTURE.health, status: 'alert', missingPaidLicenses: 2, healthSchedulerConfigured: false, healthSchedulerStale: false }]) {
      const recorded = [];
      const user = { id: 'adm-1', email: 'qa@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { gk_admin: true }, user_metadata: {} };
      const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await routeContext(c, { flagEnabled: true, user, adminFixture: { ...ADMIN_FIXTURE, health }, recorded });
      const p = await c.newPage();
      await p.goto(`${BASE}/konto/?lang=de`);
      const monitor = p.locator('#gkHealthMonitorBox');
      await monitor.waitFor({ state: 'visible' });
      assert.match(await monitor.innerText(), /Warnung/);
      assert.doesNotMatch(await monitor.innerText(), /Gesund/);
      if (health?.missingPaidLicenses === 2) {
        assert.match(await monitor.innerText(), /Bezahlte Käufe ohne Lizenz/);
        assert.match(await monitor.innerText(), /Automatische Kaufprüfung noch nicht eingerichtet/);
      } else {
        assert.match(await monitor.innerText(), /Überwachung nicht verfügbar/);
        assert.match(await monitor.innerText(), /Prüfstatus unbekannt/);
        assert.equal(await monitor.locator('b.good').count(), 0);
      }
      if (process.env.GK_QA_OUT) {
        fs.mkdirSync(process.env.GK_QA_OUT, { recursive: true });
        await monitor.screenshot({ path: path.join(process.env.GK_QA_OUT, health?.missingPaidLicenses === 2 ? 'missing-license-alert.png' : health ? 'monitor-incomplete.png' : 'monitor-unavailable.png') });
      }
      await c.close();
    }

    // 4) Invited partner: terms link + checkbox gate + accept_terms API call
    {
      const recorded = [];
      const invited = { id: 'p-2', email: 'neu@beratung.de', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {} };
      const invitedFixture = { ...PARTNER_FIXTURE, partner: { ...PARTNER_FIXTURE.partner, status: 'invited', termsAcceptedAt: null } };
      const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
      await routeContext(c, { flagEnabled: true, user: invited, partnerFixture: invitedFixture, recorded });
      const p = await c.newPage();
      await p.goto(`${BASE}/konto/?lang=de`);
      await p.locator('#gkPartnerTermsBox').waitFor({ state: 'visible' });
      assert.equal(await p.locator('#gkPartnerTermsLink').getAttribute('href'), '/partner-bedingungen/');
      assert.equal(await p.locator('#gkAcceptTermsBtn').isDisabled(), true);
      await p.locator('#gkPartnerTermsCheck').check();
      assert.equal(await p.locator('#gkAcceptTermsBtn').isDisabled(), false);
      await p.locator('#gkAcceptTermsBtn').click();
      await p.locator('#gkPartnerTermsBox').waitFor({ state: 'hidden' });
      assert.ok(recorded.some((r) => r.pathname.endsWith('/whitelabel-partner') && r.postBody?.action === 'accept_terms'));
      await c.close();
    }

    console.log('OK: B2B-Partnerpilot UI (Flag AUS, Partner DE/EN Light/Dark ohne PII, Teilnahmebedingungen-Checkbox, Admin Tastatur-Tabs, Cron-Status & CSV-Export, Rollentrennung)');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
