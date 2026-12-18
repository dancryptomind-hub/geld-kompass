import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PARTNER_POLICY,
  PARTNER_REFERRAL_UNLOCK,
  PARTNER_TERMS_URLS,
  PARTNER_TERMS_VERSION,
  PARTNER_TIERS,
  buildPartnerLedgerCsv,
  buildPartnerPayoutsCsv,
  calculateCommissionMinor,
  calculateRefundAdjustmentMinor,
  effectiveTierForPartnerDeal,
  escapeCsvCell,
  extractInvoiceNetMinor,
  isEligibleBillingMonth,
  isSelfReferral,
  normalizePartnerCode,
  partnerDemoLink,
  partnerTierProgress,
  partnerStageNumber,
  canReferWhiteLabel,
  WHITELABEL_MIN_TIER_INDEX,
  simulatePartnerEarnings,
  tierForCustomerRank,
  validatePartnerTiers,
} from '../whitelabel-partner-policy.mjs';

// 1) Staffelgrenzen exakt gemäß Spezifikation
assert.equal(validatePartnerTiers(PARTNER_TIERS), true);
const expected = [
  [1, 1000], [25, 1000],
  [26, 1200], [50, 1200],
  [51, 1500], [100, 1500],
  [101, 1800], [250, 1800],
  [251, 2000], [400, 2000],
];
for (const [rank, bps] of expected) {
  assert.equal(tierForCustomerRank(rank).rateBps, bps, `rank ${rank} should be ${bps} bps`);
}
assert.equal(partnerTierProgress(0).activeTier.rateBps, 1000);
assert.equal(partnerTierProgress(0).customersUntilNextTier, 26);
assert.equal(partnerTierProgress(26).activeTier.rateBps, 1200);
assert.equal(partnerTierProgress(26).customersUntilNextTier, 25);
assert.equal(partnerTierProgress(251).nextTier, null);

// 2) Exakte Berechnung in kleinsten Währungseinheiten ohne Umsatzsteuer
assert.deepEqual(extractInvoiceNetMinor({ status: 'paid', amount_paid: 3900, total_taxes: [{ amount: 623 }] }), {
  eligible: true, reason: null, grossMinor: 3900, taxMinor: 623, netMinor: 3277,
});
assert.equal(calculateCommissionMinor(3277, 1000), 328);
assert.equal(calculateCommissionMinor(6583, 1200), 790);
assert.equal(extractInvoiceNetMinor({ status: 'open', amount_paid: 0 }).eligible, false);

// 3) Teil- und Vollerstattung summiert exakt auf 0
const r1 = calculateRefundAdjustmentMinor({ originalGrossMinor: 7900, originalNetMinor: 6639, originalCommissionMinor: 664, alreadyRefundedGrossMinor: 0, refundDeltaGrossMinor: 3950, rateBps: 1000, alreadyAdjustedCommissionMinor: 0 });
const r2 = calculateRefundAdjustmentMinor({ originalGrossMinor: 7900, originalNetMinor: 6639, originalCommissionMinor: 664, alreadyRefundedGrossMinor: 3950, refundDeltaGrossMinor: 3950, rateBps: 1000, alreadyAdjustedCommissionMinor: r1.adjustmentMinor });
assert.equal(664 + r1.adjustmentMinor + r2.adjustmentMinor, 0);

// 4) 3-Monats-Grenze, Demo-Links, Selbstempfehlung
assert.equal(isEligibleBillingMonth(1), true);
assert.equal(isEligibleBillingMonth(3), true);
assert.equal(isEligibleBillingMonth(4), false);
assert.equal(normalizePartnerCode('Partner-Alpha_1'), 'partner-alpha_1');
assert.equal(normalizePartnerCode('a'), null);
assert.equal(partnerDemoLink('partner-alpha', 'de'), 'https://geld-kompass.com/einbinden/?ref=partner-alpha');
assert.equal(partnerDemoLink('partner-alpha', 'en'), 'https://geld-kompass.com/en/embed/?ref=partner-alpha');
assert.equal(isSelfReferral({ partnerEmail: 'a@firma.de', customerEmail: 'b@firma.de' }), true);
assert.equal(isSelfReferral({ partnerEmail: 'a@gmail.com', customerEmail: 'b@gmail.com' }), false);

// 5) Feature-Flag (nach Go-Live-Freigabe aktiv) & SQL-Sicherheitsvertrag
const billingCfg = fs.readFileSync(new URL('../billing-config.js', import.meta.url), 'utf8');
assert.match(billingCfg, /whitelabelPartnerPilotEnabled:\s*true/, 'Feature-Flag muss nach Go-Live-Freigabe true sein');

const sql = fs.readFileSync(new URL('../supabase/migrations/20261208_whitelabel_partner_pilot.sql', import.meta.url), 'utf8');
for (const tbl of [
  'whitelabel_partner_config',
  'whitelabel_partners',
  'whitelabel_partner_referrals',
  'whitelabel_partner_payouts',
  'whitelabel_partner_ledger',
  'whitelabel_partner_audit_log',
]) {
  assert.ok(sql.includes(`alter table billing.${tbl} enable row level security`), `RLS fehlt für ${tbl}`);
  assert.ok(sql.includes(`revoke all on billing.${tbl} from public, anon, authenticated`), `REVOKE fehlt für ${tbl}`);
}
assert.ok(sql.includes('company_key text not null unique'), 'Eindeutige Firma-Empfehlung fehlt');
assert.ok(sql.includes('idempotency_key text not null unique'), 'Idempotenzschlüssel im Ledger fehlt');
assert.ok(sql.includes('referred_by_partner_id uuid references billing.whitelabel_partners'), 'Option-B-Spalte referred_by_partner_id fehlt');
assert.ok(sql.includes('billing.partner_effective_rate_bps'), 'SQL-Funktion partner_effective_rate_bps fehlt');
assert.ok(PARTNER_POLICY.reviewHoldDays === 30 && PARTNER_POLICY.maxPaidBillingMonths === 3);

// 6) Option B: 20-%-Freischaltung über qualifizierten geworbenen Partner (nur neue eigene Abschlüsse)
assert.equal(effectiveTierForPartnerDeal({ customerRank: 1, qualifiedRecruitedPartners: 0 }).rateBps, 1000);
assert.equal(effectiveTierForPartnerDeal({ customerRank: 1, qualifiedRecruitedPartners: 1 }).rateBps, 2000);
assert.equal(effectiveTierForPartnerDeal({ customerRank: 1, qualifiedRecruitedPartners: 1 }).unlockedByPartnerReferral, true);
assert.equal(effectiveTierForPartnerDeal({ customerRank: 1, qualifiedRecruitedPartners: 1, unlockPolicy: { ...PARTNER_REFERRAL_UNLOCK, enabled: false } }).rateBps, 1000);
const progB = partnerTierProgress(2, PARTNER_TIERS, { qualifiedRecruitedPartners: 1, recruitedPartnersTotal: 1 });
assert.equal(progB.activeTier.rateBps, 2000);
assert.equal(progB.partnerUnlock.unlocked, true);
assert.equal(progB.nextTier, null);

// 7) 12-Monats-Provisionsrechner (3-Monats-Deckel, nicht-rückwirkende Staffel & Option-B-Vergleich)
const simStd = simulatePartnerEarnings({ startConfirmedCount: 0, newCustomersPerMonth: 2, netMonthlyMinor: 10000, months: 12, partnerLevelUnlocked: false });
assert.equal(simStd.schedule.length, 12);
// Neue Wachstumsleiter: 24 Kunden in 12 Monaten bleiben alle bei 10 %. Monat 4: Monat-1-Kohorte läuft nach 3 Monaten aus!
assert.equal(simStd.schedule[0].monthlyCommissionMinor, 2000);
assert.equal(simStd.schedule[1].monthlyCommissionMinor, 4000);
assert.equal(simStd.schedule[2].monthlyCommissionMinor, 6000);
assert.equal(simStd.schedule[3].activePayingCustomers, 6);
assert.equal(simStd.schedule[3].monthlyCommissionMinor, 6000); // Kohorten 2, 3, 4 je 2 @ 10 %
const simEdge = simulatePartnerEarnings({ startConfirmedCount: 24, newCustomersPerMonth: 2, netMonthlyMinor: 10000, months: 1, partnerLevelUnlocked: false });
assert.equal(simEdge.schedule[0].monthlyCommissionMinor, 2200); // Kunde #25 @ 10 % + Kunde #26 @ 12 %, nie rückwirkend
const simOptB = simulatePartnerEarnings({ startConfirmedCount: 0, newCustomersPerMonth: 2, netMonthlyMinor: 10000, months: 12, partnerLevelUnlocked: true });
assert.equal(simOptB.schedule[0].monthlyCommissionMinor, 4000); // 2 @ 20 %
assert.equal(simOptB.schedule[2].monthlyCommissionMinor, 12000); // 6 @ 20 %
assert.equal(simOptB.finalRateBps, 2000);

// 8) Teilnahmebedingungen (/partner-bedingungen/), pg_cron-Migration & OWASP-sicherer CSV-Export
assert.equal(PARTNER_TERMS_VERSION, '2026-12-j');
assert.equal(PARTNER_TERMS_URLS.de, '/partner-bedingungen/');
assert.equal(PARTNER_TERMS_URLS.en, '/partner-bedingungen/?lang=en');
const termsHtml = fs.readFileSync(new URL('../partner-bedingungen/index.html', import.meta.url), 'utf8');
assert.ok(termsHtml.includes('data-l="de"') && termsHtml.includes('data-l="en"'), 'DE/EN-Fassungen fehlen in /partner-bedingungen/');
assert.ok(termsHtml.includes('Option B') && termsHtml.includes('30 Tagen') && termsHtml.includes('30-day review'), 'Kernregeln fehlen in /partner-bedingungen/');
assert.ok(!/\p{Extended_Pictographic}/u.test(termsHtml.replace(/©/g, '')), 'Keine Emojis in /partner-bedingungen/');

const cronSql = fs.readFileSync(new URL('../supabase/migrations/20261210_whitelabel_partner_cron.sql', import.meta.url), 'utf8');
assert.ok(cronSql.includes('billing.run_scheduled_partner_review_confirmation()'), 'Cron-Wrapper-Funktion fehlt');
assert.ok(cronSql.includes('confirm_due_partner_referrals(now(), false)'), 'Cron muss streng auf Live-Daten (false) begrenzt sein');
assert.ok(cronSql.includes('revoke all on function billing.run_scheduled_partner_review_confirmation() from public, anon, authenticated'), 'REVOKE fehlt auf Cron-Funktion');
assert.ok(cronSql.includes("'whitelabel_partner_daily_review'") && cronSql.includes("'15 3 * * *'"), 'pg_cron Zeitplan fehlt');

assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
assert.equal(escapeCsvCell('+1+1'), "'+1+1");
assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
assert.equal(escapeCsvCell('A, "B"'), '"A, ""B"""');
assert.equal(escapeCsvCell('-15.80', { numeric: true }), '-15.80');

const samplePartners = [{ id: 'p-1', partnerCode: 'beratung-nord', displayName: '=Formula GmbH', contactEmail: 'p@nord.de' }];
const sampleLedger = [
  { partnerId: 'p-1', createdAt: '2026-12-04T10:00:00Z', entryType: 'invoice_commission', billingMonthIndex: 1, stripeInvoiceId: 'in_1', currency: 'EUR', netMinor: 7900, rateBps: 1000, commissionMinor: 790, status: 'approved', payoutId: null, note: 'Monat 1/3' },
  { partnerId: 'p-1', createdAt: '2026-11-20T10:00:00Z', entryType: 'refund_adjustment', billingMonthIndex: 1, stripeInvoiceId: 'in_0', currency: 'GBP', netMinor: -7900, rateBps: 1000, commissionMinor: -790, status: 'approved', payoutId: null, note: 'Erstattung' },
];
const ledgerCsvDec = buildPartnerLedgerCsv({ ledger: sampleLedger, partners: samplePartners, periodMonth: '2026-12', currency: 'EUR' });
assert.ok(ledgerCsvDec.startsWith('\uFEFFdate_utc,'), 'UTF-8 BOM und Header fehlen');
assert.ok(ledgerCsvDec.includes("'=Formula GmbH"), 'CSV-Formelschutz für Firmenname fehlt');
assert.ok(ledgerCsvDec.includes(',79.00,7900,10.00,7.90,790,'), 'Exakte Beträge fehlen im Ledger-CSV');
assert.ok(!ledgerCsvDec.includes('in_0'), 'Monats-/Währungsfilter hat Nov/GBP nicht ausgefiltert');

const samplePayouts = [
  { partnerId: 'p-1', periodMonth: '2026-12', paidAt: '2026-12-30T10:00:00Z', currency: 'EUR', entryCount: 2, totalMinor: 1580, paymentReference: 'WISE-2026-12-001', note: 'Dezember' },
];
const payoutCsv = buildPartnerPayoutsCsv({ payouts: samplePayouts, partners: samplePartners, periodMonth: '2026-12', currency: 'EUR' });
assert.ok(payoutCsv.startsWith('\uFEFFperiod_month,') && payoutCsv.includes('WISE-2026-12-001') && payoutCsv.includes(',15.80,1580,'));

// 9) Webhook- & Partner-Audit-Monitoring SQL-Sicherheitsvertrag
const monSql = fs.readFileSync(new URL('../supabase/migrations/20261211_billing_health_monitoring.sql', import.meta.url), 'utf8');
assert.ok(monSql.includes('billing.get_billing_health_summary(p_hours integer default 24)'), 'Health-Summary-Funktion fehlt');
assert.ok(monSql.includes('revoke all on function billing.get_billing_health_summary(integer) from public, anon, authenticated'), 'REVOKE fehlt auf Health-Summary');
assert.ok(monSql.includes('billing.webhook_events') && monSql.includes('billing.whitelabel_partner_audit_log'), 'Webhook-/Audit-Quellen fehlen im Monitoring');

console.log('OK: B2B-Partnerpilot Policy, Staffelgrenzen, Option-B-Freischaltung, 12-Monats-Simulator, Teilnahmebedingungen, pg_cron, Monitoring, CSV-Export, Cent-Rechnung, Feature-Flag (live) und SQL-RLS geprüft');

// 9) Stufe 3 = White-Label freigeschaltet (Dan, 12.12.2026): ab 51 bestätigten Kunden oder durch Admin-Freischaltung
assert.equal(partnerStageNumber(0), 1); assert.equal(partnerStageNumber(25), 1); assert.equal(partnerStageNumber(26), 2);
assert.equal(partnerStageNumber(50), 2); assert.equal(partnerStageNumber(51), 3); assert.equal(partnerStageNumber(250), 4); assert.equal(partnerStageNumber(251), 5);
assert.equal(canReferWhiteLabel({ confirmedCustomersCount: 50 }), false);
assert.equal(canReferWhiteLabel({ confirmedCustomersCount: 51 }), true);
assert.equal(canReferWhiteLabel({ confirmedCustomersCount: 3, adminUnlocked: true }), true);
assert.equal(canReferWhiteLabel({}), false);
assert.deepEqual([...PARTNER_POLICY.allowedPlans], ['plus', 'professional', 'business']);
assert.equal(WHITELABEL_MIN_TIER_INDEX, 3);
console.log('OK: Stufe 3 schaltet White-Label frei; Admin-Freischaltung ersetzt die Stufe.');

// Kampagnen-Links
{
  const { normalizeCampaign, partnerCampaignLink } = await import('../whitelabel-partner-policy.mjs');
  assert.equal(normalizeCampaign(' Instagram '), 'instagram');
  for (const bad of ['', '-x', 'a b', 'a'.repeat(33), '<s>', null, undefined, 'ä']) assert.equal(normalizeCampaign(bad), null, String(bad));
  assert.equal(partnerCampaignLink('beratung-nord', 'plus', 'insta'), 'https://geld-kompass.com/app/?ref=beratung-nord&c=insta');
  assert.equal(partnerCampaignLink('beratung-nord', 'plus', null, 'en'), 'https://geld-kompass.com/app/?lang=en&ref=beratung-nord');
  assert.equal(partnerCampaignLink('beratung-nord', 'whitelabel', 'blog', 'en'), 'https://geld-kompass.com/en/embed/?ref=beratung-nord&c=blog');
  assert.throws(() => partnerCampaignLink('beratung-nord', 'plus', 'bad name'), /invalid_campaign/);
  assert.throws(() => partnerCampaignLink('<x>', 'plus', 'a'), /invalid_partner_code/);
  console.log('Kampagnen-Links: Namen geprüft, Links für App und White-Label, DE/EN.');
}

// Auszahlungswährungen und -länder
{
  const { PAYOUT_CURRENCIES, CONNECT_COUNTRIES, payoutRoute } = await import('../whitelabel-partner-policy.mjs');
  assert.deepEqual([...PAYOUT_CURRENCIES], ['EUR', 'GBP', 'USD']);
  const sql = fs.readFileSync('supabase/migrations/20261217_partner_payout_currencies.sql', 'utf8');
  assert.ok(sql.includes("array['EUR','GBP','USD']"), 'Datenbank-Standard = Programm-Liste');
  for (const c of ['US', 'CA', 'GB', 'CH', 'DE', 'AT', 'FR', 'NO', 'LI', 'IS']) assert.equal(payoutRoute(c), 'connect', c);
  for (const c of ['RU', 'AU', 'JP', 'SG', 'AE', 'TH', 'MX', 'HK', 'NZ', 'GI', '', null, undefined, 'XX']) assert.equal(payoutRoute(c), 'manual', String(c));
  assert.equal(payoutRoute(' de '), 'connect');
  assert.equal(new Set(CONNECT_COUNTRIES).size, CONNECT_COUNTRIES.length, 'keine Doppelten');
  assert.equal(CONNECT_COUNTRIES.length, 34, 'US, CA, GB, CH + 27 EU + IS, LI, NO');
  console.log('Auszahlung: nur EUR/GBP/USD, Stripe-Länder US/CA/GB/CH/EWR, sonst manuell auf Anfrage.');
}

// Einmalpakete (Plus 5/10 Jahre)
{
  const { oneTimeNetMinor, isOneTimeItem, isEligiblePayment, commissionBasisMinor, calculateCommissionMinor, PARTNER_POLICY } = await import('../whitelabel-partner-policy.mjs');
  assert.deepEqual(['plus_5y', 'plus_10y', 'max_5y', 'max_10y', 'workbook', 'report'].map(isOneTimeItem), [true, true, true, true, true, true]);
  for (const x of ['plus_yearly', 'max_yearly', 'plus_monthly', 'whitelabel_pro', '', null]) assert.equal(isOneTimeItem(x), false, String(x));
  assert.equal(PARTNER_POLICY.maxPaidPayments.once, 1);
  assert.equal(isEligiblePayment({ interval: 'once', paymentNumber: 1 }), true);
  assert.equal(isEligiblePayment({ interval: 'once', paymentNumber: 2 }), false, 'ein Einmalpaket zählt nur einmal');
  assert.equal(isEligiblePayment({ interval: 'once', paymentNumber: 2, lifetime: true }), true, 'Schalter lebenslang bleibt Sache des Admins');
  assert.equal(commissionBasisMinor(12272, 'once'), 12272, 'ganzer Netto-Betrag');
  const r = oneTimeNetMinor({ amountMinor: 14900, taxMinor: 2379, feeMinor: 249 });
  assert.deepEqual([r.grossMinor, r.taxMinor, r.feeMinor, r.netMinor, r.eligible], [14900, 2379, 249, 12272, true]);
  assert.equal(calculateCommissionMinor(r.netMinor, 1500), 1841, '15 % von 122,72 € = 18,41 € (Beispiel aus dem Bericht)');
  assert.equal(calculateCommissionMinor(oneTimeNetMinor({ amountMinor: 24900, taxMinor: 3976, feeMinor: 399 }).netMinor, 1500), 3079, '249 € → 30,79 €');
  // absichtlich kaputt: Gebühr größer als der Rest, negative und fehlende Werte
  assert.equal(oneTimeNetMinor({ amountMinor: 1000, taxMinor: 200, feeMinor: 5000 }).eligible, false);
  assert.equal(oneTimeNetMinor({ amountMinor: 1000, taxMinor: -50, feeMinor: -9 }).netMinor, 1000);
  assert.equal(oneTimeNetMinor({}).eligible, false);
  assert.equal(oneTimeNetMinor({ amountMinor: 0 }).reason, 'zero_amount_paid');
  console.log('Einmalpakete: Netto nach USt und Gebühr, einmalig, Beispiele 18,41 € und 30,79 € stimmen.');
}
