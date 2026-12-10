import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PARTNER_POLICY,
  PARTNER_REFERRAL_UNLOCK,
  PARTNER_TIERS,
  calculateCommissionMinor,
  calculateRefundAdjustmentMinor,
  effectiveTierForPartnerDeal,
  extractInvoiceNetMinor,
  isEligibleBillingMonth,
  isSelfReferral,
  normalizePartnerCode,
  partnerDemoLink,
  partnerTierProgress,
  simulatePartnerEarnings,
  tierForCustomerRank,
  validatePartnerTiers,
} from '../whitelabel-partner-policy.mjs';

// 1) Staffelgrenzen exakt gemäß Spezifikation
assert.equal(validatePartnerTiers(PARTNER_TIERS), true);
const expected = [
  [1, 1000], [4, 1000],
  [5, 1200], [9, 1200],
  [10, 1500], [19, 1500],
  [20, 1800], [39, 1800],
  [40, 2000], [100, 2000],
];
for (const [rank, bps] of expected) {
  assert.equal(tierForCustomerRank(rank).rateBps, bps, `rank ${rank} should be ${bps} bps`);
}
assert.equal(partnerTierProgress(0).activeTier.rateBps, 1000);
assert.equal(partnerTierProgress(0).customersUntilNextTier, 5);
assert.equal(partnerTierProgress(4).activeTier.rateBps, 1200);
assert.equal(partnerTierProgress(4).customersUntilNextTier, 6);
assert.equal(partnerTierProgress(40).nextTier, null);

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
// Monat 1: 2 Kunden @ 10 % = 2.000 Cent; Monat 2: 4 Kunden @ 10 % = 4.000 Cent; Monat 3: 4@10% + 2@12% = 6.400 Cent; Monat 4: Monat-1-Kohorte läuft nach 3 Monaten aus!
assert.equal(simStd.schedule[0].monthlyCommissionMinor, 2000);
assert.equal(simStd.schedule[1].monthlyCommissionMinor, 4000);
assert.equal(simStd.schedule[2].monthlyCommissionMinor, 6400);
assert.equal(simStd.schedule[3].activePayingCustomers, 6);
assert.equal(simStd.schedule[3].monthlyCommissionMinor, 6800); // Kohorte 2 (2@10%=2000) + Kohorte 3 (2@12%=2400) + Kohorte 4 (2@12%=2400)
const simOptB = simulatePartnerEarnings({ startConfirmedCount: 0, newCustomersPerMonth: 2, netMonthlyMinor: 10000, months: 12, partnerLevelUnlocked: true });
assert.equal(simOptB.schedule[0].monthlyCommissionMinor, 4000); // 2 @ 20 %
assert.equal(simOptB.schedule[2].monthlyCommissionMinor, 12000); // 6 @ 20 %
assert.equal(simOptB.finalRateBps, 2000);

console.log('OK: B2B-Partnerpilot Policy, Staffelgrenzen, Option-B-Freischaltung, 12-Monats-Simulator, Cent-Rechnung, Feature-Flag (live) und SQL-RLS geprüft');
