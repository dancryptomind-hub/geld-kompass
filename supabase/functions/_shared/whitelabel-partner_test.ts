// Automatisierte Stripe-Sandbox- und Domänentests für den B2B-White-Label-Partnerpiloten.
// Deckt ab: signierte Stripe-Webhooks (HMAC-SHA256), Feature-Flag-Schutz, Gast & Bestandskonto in EUR/GBP,
// Doppelereignis-Idempotenz, getrennte Zahlungs-/Lizenzbestätigung, Staffelgrenzen 1–40 (nie rückwirkend),
// 3-Monats-Deckel, Teil-/Vollerstattung & Chargeback, fehlende/konkurrierende Empfehlung,
// Selbstempfehlung (inkl. nach Gast-Claim), Bestandskunde, Testkauf-Sperre, manuelle Auszahlung & Datenschutz.
import { assertEquals, assertExists } from "jsr:@std/assert@1";
import Stripe from "npm:stripe@23.1.0";
import {
  PARTNER_REFERRAL_UNLOCK,
  PARTNER_TIERS,
  calculateCommissionMinor,
  effectiveTierForPartnerDeal,
  partnerTierProgress,
} from "../../../whitelabel-partner-policy.mjs";
import {
  PartnerPilotEngine,
  buildPartnerPortalPayload,
  isPartnerPilotEnabled,
  type LedgerEntryRecord,
  type PartnerRecord,
  type PartnerStore,
  type PayoutRecord,
  type ReferralRecord,
} from "./whitelabel-partner.ts";
import { oneTimeNetMinor } from "../../../whitelabel-partner-policy.mjs";
import { bookWisePartnerPayment, bookWisePartnerRefund, wisePartnerParams, type WisePaymentRow } from "./wise-partner.ts";
import { bookCryptoPartnerPayment, cryptoPartnerParams, cryptoPartnerProduct, type CryptoPaymentRow } from "./crypto-partner.ts";

class InMemoryPartnerStore implements PartnerStore {
  partners = new Map<string, PartnerRecord>();
  referrals = new Map<string, ReferralRecord>();
  ledger: LedgerEntryRecord[] = [];
  payouts: PayoutRecord[] = [];
  audit: Array<Record<string, unknown>> = [];
  existingWhiteLabel = new Set<string>();
  private seq = 1;

  addPartner(p: PartnerRecord) {
    this.partners.set(p.id, { ...p });
  }

  async getTiers() {
    return PARTNER_TIERS;
  }
  async getPartnerReferralUnlockConfig() {
    return PARTNER_REFERRAL_UNLOCK;
  }
  async countRecruitedPartnerProgress(partnerId: string, minConfirmedCustomers: number) {
    const children = [...this.partners.values()].filter((p) => p.referredByPartnerId === partnerId && p.status !== "revoked");
    const qualified = children.filter((p) => p.status === "active" && p.confirmedCustomersCount >= minConfirmedCustomers);
    return { total: children.length, qualified: qualified.length };
  }
  async findPartnerByCode(code: string) {
    return [...this.partners.values()].find((p) => p.partnerCode === code) || null;
  }
  async findPartnerById(id: string) {
    return this.partners.get(id) || null;
  }
  async hasExistingWhiteLabelHistory(params: {
    stripeCustomerId?: string | null;
    userId?: string | null;
    email?: string | null;
    excludeSubscriptionId?: string | null;
  }) {
    if (params.stripeCustomerId && this.existingWhiteLabel.has("cus:" + params.stripeCustomerId)) return true;
    if (params.userId && this.existingWhiteLabel.has("uid:" + params.userId)) return true;
    if (params.email && this.existingWhiteLabel.has("mail:" + params.email.trim().toLowerCase())) return true;
    return false;
  }
  async findReferralBySubscription(subscriptionId: string) {
    return [...this.referrals.values()].find((r) => r.stripeSubscriptionId === subscriptionId) || null;
  }
  async findReferralByCompanyKey(companyKey: string) {
    return [...this.referrals.values()].find((r) => r.companyKey === companyKey) || null;
  }
  async findReferralByStripeCustomer(stripeCustomerId: string) {
    return [...this.referrals.values()].find((r) => r.stripeCustomerId === stripeCustomerId) || null;
  }
  async createReferral(input: Omit<ReferralRecord, "id" | "createdAt">) {
    if ([...this.referrals.values()].some((r) => r.companyKey === input.companyKey)) {
      throw new Error("duplicate company_key");
    }
    const rec: ReferralRecord = { ...input, id: "ref_" + this.seq++, createdAt: new Date().toISOString() };
    this.referrals.set(rec.id, rec);
    return rec;
  }
  async updateReferral(id: string, patch: Partial<ReferralRecord>) {
    const cur = this.referrals.get(id);
    if (!cur) throw new Error("referral_not_found");
    const next = { ...cur, ...patch };
    this.referrals.set(id, next);
    return next;
  }
  async findLedgerByIdempotencyKey(key: string) {
    return this.ledger.find((e) => e.idempotencyKey === key) || null;
  }
  async findInvoiceCommissionEntry(stripeInvoiceId: string) {
    return this.ledger.find((e) => e.stripeInvoiceId === stripeInvoiceId && e.entryType === "invoice_commission") || null;
  }
  async findLedgerEntriesByReferral(referralId: string) {
    return this.ledger.filter((e) => e.referralId === referralId);
  }
  async findAdjustmentsForSourceEntry(sourceEntryId: string) {
    return this.ledger.filter((e) => e.sourceEntryId === sourceEntryId);
  }
  async insertLedgerEntry(input: Omit<LedgerEntryRecord, "id" | "createdAt">) {
    if (this.ledger.some((e) => e.idempotencyKey === input.idempotencyKey)) {
      throw new Error("duplicate idempotency_key");
    }
    if (
      input.entryType === "invoice_commission" &&
      this.ledger.some((e) =>
        e.entryType === "invoice_commission" && e.referralId === input.referralId &&
        (e.billingInterval || "month") === (input.billingInterval || "month") && e.billingMonthIndex === input.billingMonthIndex)
    ) {
      throw new Error("duplicate payment_number");
    }
    const rec: LedgerEntryRecord = { ...input, id: "led_" + this.seq++, createdAt: new Date().toISOString() };
    this.ledger.push(rec);
    return rec;
  }
  async updateLedgerEntry(id: string, patch: Partial<LedgerEntryRecord>) {
    const e = this.ledger.find((x) => x.id === id);
    if (e) Object.assign(e, patch);
  }
  async confirmDueReferrals(nowIso: string, includeTest: boolean) {
    const nowMs = Date.parse(nowIso);
    const due = [...this.referrals.values()]
      .filter(
        (r) =>
          r.status === "pending_review" &&
          r.paymentConfirmed &&
          r.licenseConfirmed &&
          r.reviewEligibleAt &&
          Date.parse(r.reviewEligibleAt) <= nowMs &&
          (includeTest || !r.isTest),
      )
      .sort((a, b) => Date.parse(a.firstPaidAt || a.createdAt) - Date.parse(b.firstPaidAt || b.createdAt));

    let count = 0;
    for (const r of due) {
      const p = this.partners.get(r.partnerId)!;
      const counts = r.countsForTier !== false;
      if (counts) p.confirmedCustomersCount += 1;
      const rank = counts ? p.confirmedCustomersCount : Math.max(1, p.confirmedCustomersCount);
      const recruited = await this.countRecruitedPartnerProgress(p.id, PARTNER_REFERRAL_UNLOCK.recruitedPartnerMinConfirmedCustomers);
      const lockedRateBps = effectiveTierForPartnerDeal({
        customerRank: rank,
        qualifiedRecruitedPartners: recruited.qualified,
        tiers: PARTNER_TIERS,
        unlockPolicy: PARTNER_REFERRAL_UNLOCK,
      }).rateBps;
      r.status = "confirmed";
      r.confirmedCustomerRank = counts ? rank : null;
      r.lockedRateBps = lockedRateBps;
      r.confirmedAt = nowIso;
      for (const e of this.ledger) {
        if (e.referralId === r.id && e.status === "pending") {
          e.rateBps = lockedRateBps;
          e.commissionMinor =
            e.entryType === "invoice_commission"
              ? calculateCommissionMinor(e.netMinor, lockedRateBps)
              : -calculateCommissionMinor(Math.abs(e.netMinor), lockedRateBps);
          e.status = "approved";
          e.approvedAt = nowIso;
        }
      }
      count += 1;
    }
    return count;
  }
  async recordManualPayout(input: {
    partnerId: string;
    periodMonth: string;
    currency: string;
    paymentReference: string;
    note?: string | null;
    recordedBy: string;
    includeTest: boolean;
  }) {
    const eligible = this.ledger.filter(
      (e) =>
        e.partnerId === input.partnerId &&
        e.currency === input.currency &&
        e.status === "approved" &&
        !e.payoutId &&
        (input.includeTest || !e.isTest),
    );
    const totalMinor = eligible.reduce((s, e) => s + e.commissionMinor, 0);
    if (eligible.length === 0 || totalMinor <= 0) throw new Error("no_approved_balance_to_payout");
    const po: PayoutRecord = {
      id: "po_" + this.seq++,
      partnerId: input.partnerId,
      periodMonth: input.periodMonth,
      currency: input.currency,
      totalMinor,
      entryCount: eligible.length,
      status: "paid",
      paymentReference: input.paymentReference,
      note: input.note || null,
      recordedBy: input.recordedBy,
      isTest: input.includeTest,
      paidAt: new Date().toISOString(),
    };
    this.payouts.push(po);
    for (const e of eligible) {
      e.status = "paid";
      e.payoutId = po.id;
      e.paidAt = po.paidAt;
    }
    return po;
  }
  async logAudit(entry: Record<string, unknown>) {
    this.audit.push(entry);
  }
}

function setup() {
  const store = new InMemoryPartnerStore();
  store.addPartner({
    id: "partner-1",
    userId: "user-partner-1",
    partnerCode: "partner-alpha",
    displayName: "Alpha Beratung GmbH",
    contactEmail: "partner@alpha-beratung.de",
    stripeCustomerId: "cus_partner_alpha",
    status: "active",
    confirmedCustomersCount: 0,
    whitelabelUnlocked: true,
    termsAcceptedAt: "2026-12-01T10:00:00Z",
  });
  store.addPartner({
    id: "partner-2",
    userId: "user-partner-2",
    partnerCode: "partner-beta",
    displayName: "Beta Advisory Ltd",
    contactEmail: "hello@beta-advisory.co.uk",
    stripeCustomerId: "cus_partner_beta",
    status: "active",
    confirmedCustomersCount: 0,
    whitelabelUnlocked: true,
    termsAcceptedAt: "2026-12-01T10:00:00Z",
  });
  return { store, engine: new PartnerPilotEngine(store, true) };
}

Deno.test("Feature-Flag ist standardmäßig deaktiviert", () => {
  const prev = Deno.env.get("WHITELABEL_PARTNER_PILOT_ENABLED");
  try {
    Deno.env.delete("WHITELABEL_PARTNER_PILOT_ENABLED");
    assertEquals(isPartnerPilotEnabled(), false);
  } finally {
    if (prev !== undefined) Deno.env.set("WHITELABEL_PARTNER_PILOT_ENABLED", prev);
  }
});

Deno.test("Signierter Stripe-Sandbox-Webhook (HMAC-SHA256) wird verifiziert und manipulierte Signatur abgewiesen", async () => {
  const stripe = new Stripe("sk_test_sandbox_fixture", { apiVersion: "2026-10-28.endive" as Stripe.LatestApiVersion });
  const cryptoProvider = Stripe.createSubtleCryptoProvider();
  const secret = "whsec_sandbox_test_secret_123456";
  const payload = JSON.stringify({
    id: "evt_sandbox_sig_1",
    object: "event",
    type: "invoice.paid",
    livemode: false,
    data: { object: { id: "in_sandbox_1", status: "paid", currency: "eur", amount_paid: 3900 } },
  });
  const sig = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret, cryptoProvider });
  const verified = await stripe.webhooks.constructEventAsync(payload, sig, secret, undefined, cryptoProvider);
  assertEquals(verified.id, "evt_sandbox_sig_1");
  assertEquals(verified.livemode, false);

  let rejected = false;
  try {
    await stripe.webhooks.constructEventAsync(payload + " ", sig, secret, undefined, cryptoProvider);
  } catch {
    rejected = true;
  }
  assertEquals(rejected, true);
});

Deno.test("Stripe-Sandbox: Gastkauf EUR (spätere Kontoerstellung) + Bestandskonto GBP, getrennte Bestätigung & Doppelereignis", async () => {
  const { store, engine } = setup();
  const day0 = "2026-12-01T10:00:00.000Z";
  const day31 = "2027-01-01T10:00:00.000Z";

  // 1) Gastkauf EUR: Erst Lizenzbestätigung (checkout.session.completed) -> noch KEINE Provisionsbuchung!
  const licRes = await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_guest_eur_1",
    stripeCustomerId: "cus_guest_eur_1",
    licenseId: "lic_eur_1",
    licenseActive: true,
    checkoutSessionId: "cs_test_guest_eur_1",
    customerUserId: null, // Gastkauf ohne Konto!
    customerEmail: "finance@muster-gmbh.de",
    companyTaxId: "DE123456789",
    companyLabel: "Muster GmbH",
    plan: "professional",
    currency: "EUR",
    livemode: false,
    stripeEventId: "evt_cs_guest_eur_1",
    nowIso: day0,
  });
  assertEquals(licRes.confirmed, true);
  assertEquals(store.ledger.length, 0);
  const refBeforePay = await store.findReferralBySubscription("sub_guest_eur_1");
  assertEquals(refBeforePay?.licenseConfirmed, true);
  assertEquals(refBeforePay?.paymentConfirmed, false);

  // 2) Zahlungsbestätigung (invoice.paid) mit Aktionspreis 39,00 € inkl. 19 % USt. (6,23 €) -> Netto 32,77 € -> 10 % = 3,28 €
  const inv1 = await engine.recordInvoicePaid({
    stripeEventId: "evt_inv_eur_1",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_guest_eur_1",
    stripeCustomerId: "cus_guest_eur_1",
    customerEmail: "finance@muster-gmbh.de",
    companyTaxId: "DE123456789",
    plan: "professional",
    invoice: { id: "in_eur_m1", status: "paid", currency: "eur", amount_paid: 3900, total_taxes: [{ amount: 623 }], charge: "ch_eur_m1" },
    paidAtIso: day0,
  });
  assertEquals(inv1.booked, true);
  assertEquals(inv1.entry?.netMinor, 3277);
  assertEquals(inv1.entry?.commissionMinor, 328);
  assertEquals(inv1.entry?.status, "pending");

  // 3) Doppelereignis / Wiederholung derselben Rechnung -> exakt 1 Buchung!
  const dup = await engine.recordInvoicePaid({
    stripeEventId: "evt_inv_eur_1_replay",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_guest_eur_1",
    stripeCustomerId: "cus_guest_eur_1",
    customerEmail: "finance@muster-gmbh.de",
    companyTaxId: "DE123456789",
    plan: "professional",
    invoice: { id: "in_eur_m1", status: "paid", currency: "eur", amount_paid: 3900, total_taxes: [{ amount: 623 }], charge: "ch_eur_m1" },
    paidAtIso: day0,
  });
  assertEquals(dup.booked, false);
  assertEquals(dup.duplicate, true);
  assertEquals(store.ledger.length, 1);

  // 4) Spätere Kontoerstellung durch Gast (Claim) -> customerUserId wird verknüpft, Empfehlung bleibt erhalten!
  const claimRes = await engine.linkClaimedAccount({
    stripeSubscriptionId: "sub_guest_eur_1",
    userId: "user-muster-buyer",
    email: "finance@muster-gmbh.de",
  });
  assertEquals(claimRes, { linked: true, disqualifiedSelfReferral: false });
  assertEquals((await store.findReferralBySubscription("sub_guest_eur_1"))?.customerUserId, "user-muster-buyer");

  // 5) Bestandskonto in GBP (£79,00 inkl. 20 % UK VAT = £13,17 -> Netto £65,83 -> 10 % = £6,58)
  await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_acct_gbp_1",
    stripeCustomerId: "cus_acct_gbp_1",
    licenseId: "lic_gbp_1",
    licenseActive: true,
    customerUserId: "user-uk-buyer",
    customerEmail: "cfo@thames-fin.co.uk",
    companyLabel: "Thames Fin Ltd",
    plan: "professional",
    currency: "GBP",
    livemode: false,
    stripeEventId: "evt_cs_gbp_1",
    nowIso: day0,
  });
  const invGbp = await engine.recordInvoicePaid({
    stripeEventId: "evt_inv_gbp_1",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_acct_gbp_1",
    stripeCustomerId: "cus_acct_gbp_1",
    customerUserId: "user-uk-buyer",
    customerEmail: "cfo@thames-fin.co.uk",
    plan: "professional",
    invoice: { id: "in_gbp_m1", status: "paid", currency: "gbp", amount_paid: 7900, tax: 1317, charge: "ch_gbp_m1" },
    paidAtIso: day0,
  });
  assertEquals(invGbp.booked, true);
  assertEquals(invGbp.entry?.netMinor, 6583);
  assertEquals(invGbp.entry?.commissionMinor, 658);

  // 6) Nach 30 Tagen Prüffrist bestätigen -> beide Neukunden freigegeben, getrennt nach EUR & GBP
  assertEquals(await engine.confirmDue("2026-12-20T10:00:00.000Z"), 0); // Tag 19: noch nicht fällig
  assertEquals(await engine.confirmDue(day31), 2); // Tag 31: beide bestätigt!

  // 7) Datenschutz im Partner-Payload: keinerlei fremde Kundendaten (keine E-Mail, kein Firmenname, keine Stripe-IDs)
  const payload = buildPartnerPortalPayload({
    partner: (await store.findPartnerById("partner-1"))!,
    tiers: PARTNER_TIERS,
    referrals: [...store.referrals.values()],
    entries: store.ledger,
    payouts: store.payouts,
  });
  const serialized = JSON.stringify(payload);
  assertEquals(serialized.includes("muster-gmbh.de"), false);
  assertEquals(serialized.includes("Muster GmbH"), false);
  assertEquals(serialized.includes("thames-fin.co.uk"), false);
  assertEquals(serialized.includes("cus_guest_eur_1"), false);
  assertEquals(serialized.includes("sub_guest_eur_1"), false);
  assertEquals(payload.balances.map((b) => [b.currency, b.approvedMinor]), [["EUR", 328], ["GBP", 658]]);

  // 8) Manuelle monatliche Auszahlung NUR in EUR -> GBP bleibt unberührt!
  const payoutEur = await store.recordManualPayout({
    partnerId: "partner-1",
    periodMonth: "2027-01",
    currency: "EUR",
    paymentReference: "WISE-2027-01-ALPHA-EUR",
    recordedBy: "admin-user-1",
    includeTest: true,
  });
  assertEquals(payoutEur.totalMinor, 328);
  const afterPayout = buildPartnerPortalPayload({
    partner: (await store.findPartnerById("partner-1"))!,
    tiers: PARTNER_TIERS,
    referrals: [...store.referrals.values()],
    entries: store.ledger,
    payouts: store.payouts,
  });
  assertEquals(afterPayout.balances, [
    { currency: "EUR", pendingMinor: 0, approvedMinor: 0, paidMinor: 328 },
    { currency: "GBP", pendingMinor: 0, approvedMinor: 658, paidMinor: 0 },
  ]);
});

Deno.test("Staffelgrenzen 1–251 (10/12/15/18/20 %) ohne Rückwirkung & Ablauf nach dem 3. bezahlten Monat", async () => {
  const { store, engine } = setup();
  const baseMs = Date.parse("2026-01-01T00:00:00.000Z");

  // 255 eindeutige Kunden nacheinander bestätigen
  for (let i = 1; i <= 255; i++) {
    const t0 = new Date(baseMs + i * 86400_000).toISOString();
    const t31 = new Date(baseMs + (i + 31) * 86400_000).toISOString();
    const subId = `sub_tier_${i}`;
    const cusId = `cus_tier_${i}`;
    await engine.confirmLicenseActivation({
      partnerCodeRaw: "partner-alpha",
      stripeSubscriptionId: subId,
      stripeCustomerId: cusId,
      licenseId: `lic_${i}`,
      licenseActive: true,
      customerEmail: `billing${i}@firma${i}.example`,
      plan: "professional",
      currency: "EUR",
      livemode: false,
      stripeEventId: `evt_lic_${i}`,
      nowIso: t0,
    });
    await engine.recordInvoicePaid({
      stripeEventId: `evt_inv_${i}_m1`,
      livemode: false,
      partnerCodeRaw: "partner-alpha",
      stripeSubscriptionId: subId,
      stripeCustomerId: cusId,
      customerEmail: `billing${i}@firma${i}.example`,
      plan: "professional",
      invoice: { id: `in_${i}_m1`, status: "paid", currency: "eur", amount_paid: 10000, tax: 0 },
      paidAtIso: t0,
    });
    assertEquals(await engine.confirmDue(t31), 1);
  }

  // Exakte Staffelgrenzen prüfen: 1–25 -> 10 %, 26–50 -> 12 %, 51–100 -> 15 %, 101–250 -> 18 %, ab 251 -> 20 %
  const rateOf = async (i: number) => (await store.findReferralBySubscription(`sub_tier_${i}`))?.lockedRateBps;
  assertEquals(await rateOf(1), 1000);
  assertEquals(await rateOf(25), 1000);
  assertEquals(await rateOf(26), 1200);
  assertEquals(await rateOf(50), 1200);
  assertEquals(await rateOf(51), 1500);
  assertEquals(await rateOf(100), 1500);
  assertEquals(await rateOf(101), 1800);
  assertEquals(await rateOf(250), 1800);
  assertEquals(await rateOf(251), 2000);

  // Nie rückwirkend: Monat 2 & Monat 3 von Firma #1 laufen weiterhin mit 10 % (nicht 20 %!), Monat 4 wird geblockt!
  const m2 = await engine.recordInvoicePaid({
    stripeEventId: "evt_1_m2",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_tier_1",
    stripeCustomerId: "cus_tier_1",
    plan: "professional",
    invoice: { id: "in_1_m2", status: "paid", currency: "eur", amount_paid: 10000, tax: 0 },
  });
  assertEquals(m2.booked, true);
  assertEquals(m2.entry?.rateBps, 1000);
  assertEquals(m2.entry?.commissionMinor, 1000);
  assertEquals(m2.entry?.billingMonthIndex, 2);

  const m3 = await engine.recordInvoicePaid({
    stripeEventId: "evt_1_m3",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_tier_1",
    stripeCustomerId: "cus_tier_1",
    plan: "professional",
    invoice: { id: "in_1_m3", status: "paid", currency: "eur", amount_paid: 10000, tax: 0 },
  });
  assertEquals(m3.booked, true);
  assertEquals(m3.entry?.rateBps, 1000);
  assertEquals(m3.entry?.billingMonthIndex, 3);

  // 4. Abrechnungsmonat -> 0 € (Monatsgrenze erreicht)
  const m4 = await engine.recordInvoicePaid({
    stripeEventId: "evt_1_m4",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_tier_1",
    stripeCustomerId: "cus_tier_1",
    plan: "professional",
    invoice: { id: "in_1_m4", status: "paid", currency: "eur", amount_paid: 10000, tax: 0 },
  });
  assertEquals(m4.booked, false);
  assertEquals(m4.reason, "billing_month_cap_reached");

  assertEquals(partnerTierProgress(251).nextTier, null);
});

Deno.test("Teilerstattung, Vollerstattung in Prüffrist & Chargeback nach Bestätigung mit exakten Korrekturbuchungen", async () => {
  const { store, engine } = setup();
  const day0 = "2026-10-01T10:00:00.000Z";
  const day31 = "2026-11-01T10:00:00.000Z";

  // Fall A: Vollerstattung während der 30-Tage-Prüffrist -> Disqualifikation, kein Neukunden-Rang!
  await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_ref_early",
    stripeCustomerId: "cus_ref_early",
    licenseId: "lic_early",
    licenseActive: true,
    customerEmail: "buyer@early-refund.de",
    plan: "professional",
    currency: "EUR",
    livemode: false,
    stripeEventId: "evt_early_lic",
    nowIso: day0,
  });
  await engine.recordInvoicePaid({
    stripeEventId: "evt_early_inv",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_ref_early",
    stripeCustomerId: "cus_ref_early",
    customerEmail: "buyer@early-refund.de",
    plan: "professional",
    invoice: { id: "in_early", status: "paid", currency: "eur", amount_paid: 7900, tax: 1261, charge: "ch_early" },
    paidAtIso: day0,
  });
  const earlyAdj = await engine.recordRefundOrChargeback({
    stripeEventId: "evt_early_refund",
    livemode: false,
    kind: "refund",
    stripeInvoiceId: "in_early",
    stripeChargeId: "ch_early",
    stripeRefundId: "re_early_full",
    refundDeltaGrossMinor: 7900,
  });
  assertEquals(earlyAdj.adjusted, true);
  assertEquals(earlyAdj.entry?.commissionMinor, -664);
  assertEquals((await store.findReferralBySubscription("sub_ref_early"))?.status, "disqualified_refund");
  assertEquals(await engine.confirmDue(day31), 0); // Zählt NICHT als bestätigter Neukunde!

  // Fall B: Bestätigter Kunde -> Monat 2 Teilerstattung (50 %) + Rest-Erstattung (50 %) -> Summe exakt 0 Cent!
  await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_partial",
    stripeCustomerId: "cus_partial",
    licenseId: "lic_partial",
    licenseActive: true,
    customerEmail: "cfo@partial-corp.de",
    plan: "business",
    currency: "EUR",
    livemode: false,
    stripeEventId: "evt_part_lic",
    nowIso: day0,
  });
  await engine.recordInvoicePaid({
    stripeEventId: "evt_part_m1",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_partial",
    stripeCustomerId: "cus_partial",
    customerEmail: "cfo@partial-corp.de",
    plan: "business",
    invoice: { id: "in_part_m1", status: "paid", currency: "eur", amount_paid: 19900, tax: 3177, charge: "ch_part_m1" },
    paidAtIso: day0,
  });
  assertEquals(await engine.confirmDue(day31), 1);

  const m2 = await engine.recordInvoicePaid({
    stripeEventId: "evt_part_m2",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_partial",
    stripeCustomerId: "cus_partial",
    plan: "business",
    invoice: { id: "in_part_m2", status: "paid", currency: "eur", amount_paid: 19900, tax: 3177, charge: "ch_part_m2" },
    paidAtIso: day31,
  });
  assertEquals(m2.entry?.netMinor, 16723);
  assertEquals(m2.entry?.commissionMinor, 1672);

  // 50 % Teilerstattung (9950 Cent)
  const part1 = await engine.recordRefundOrChargeback({
    stripeEventId: "evt_part_r1",
    livemode: false,
    kind: "refund",
    stripeInvoiceId: "in_part_m2",
    stripeChargeId: "ch_part_m2",
    stripeRefundId: "re_part_1",
    refundDeltaGrossMinor: 9950,
  });
  assertEquals(part1.adjusted, true);
  assertEquals(part1.entry?.commissionMinor, -836);

  // Restliche 50 % Erstattung -> Netto-Provision auf in_part_m2 exakt 0!
  const part2 = await engine.recordRefundOrChargeback({
    stripeEventId: "evt_part_r2",
    livemode: false,
    kind: "refund",
    stripeInvoiceId: "in_part_m2",
    stripeChargeId: "ch_part_m2",
    stripeRefundId: "re_part_2",
    refundDeltaGrossMinor: 9950,
  });
  assertEquals(part2.adjusted, true);
  const netM2 = store.ledger.filter((e) => e.stripeInvoiceId === "in_part_m2").reduce((s, e) => s + e.commissionMinor, 0);
  assertEquals(netM2, 0);

  // Fall C: Chargeback auf bereits bezahlter Rechnung in_part_m1 -> nachvollziehbare negative Korrekturbuchung!
  const cb = await engine.recordRefundOrChargeback({
    stripeEventId: "evt_cb_1",
    livemode: false,
    kind: "chargeback",
    stripeInvoiceId: "in_part_m1",
    stripeChargeId: "ch_part_m1",
    stripeDisputeId: "dp_test_1",
    refundDeltaGrossMinor: 19900,
  });
  assertEquals(cb.adjusted, true);
  assertEquals(cb.entry?.entryType, "chargeback_adjustment");
  assertEquals(cb.entry?.commissionMinor, -1672);
  assertEquals(cb.entry?.status, "approved"); // Verrechnung mit künftigem Guthaben!
});

Deno.test("Fehlende Empfehlung, konkurrierende Empfehlung (kein Überschreiben), Selbstempfehlung, Bestandskunde & Testkauf-Sperre", async () => {
  const { store, engine } = setup();

  // 1) Fehlende Empfehlung -> keine Buchung
  const none = await engine.recordInvoicePaid({
    stripeEventId: "evt_none",
    livemode: false,
    partnerCodeRaw: null,
    stripeSubscriptionId: "sub_none",
    stripeCustomerId: "cus_none",
    plan: "professional",
    invoice: { id: "in_none", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
  });
  assertEquals(none.booked, false);
  assertEquals(none.reason, "no_referral");

  // 2) Konkurrierende Empfehlung: Firma zuerst Partner A zugeordnet -> Partner B wird abgelehnt, Partner A bleibt unangetastet!
  const first = await engine.recordInvoicePaid({
    stripeEventId: "evt_comp_a",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_comp_1",
    stripeCustomerId: "cus_comp_1",
    companyTaxId: "DE999888777",
    customerEmail: "finance@nordic-tools.de",
    plan: "professional",
    invoice: { id: "in_comp_1", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
  });
  assertEquals(first.booked, true);
  assertEquals(first.entry?.partnerId, "partner-1");

  const competing = await engine.recordInvoicePaid({
    stripeEventId: "evt_comp_b",
    livemode: false,
    partnerCodeRaw: "partner-beta",
    stripeSubscriptionId: "sub_comp_2",
    stripeCustomerId: "cus_comp_2",
    companyTaxId: "DE999888777", // selbe Firma!
    customerEmail: "second@nordic-tools.de",
    plan: "business",
    invoice: { id: "in_comp_2", status: "paid", currency: "eur", amount_paid: 19900, tax: 0 },
  });
  assertEquals(competing.booked, false);
  assertEquals(competing.reason, "competing_referral");
  assertEquals((await store.findReferralBySubscription("sub_comp_1"))?.partnerCode, "partner-alpha");

  // 3) Selbstempfehlung (eigene Unternehmensdomain) -> abgelehnt!
  const selfDomain = await engine.recordInvoicePaid({
    stripeEventId: "evt_self_dom",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_self_1",
    stripeCustomerId: "cus_self_1",
    customerEmail: "kollege@alpha-beratung.de",
    plan: "professional",
    invoice: { id: "in_self_1", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
  });
  assertEquals(selfDomain.booked, false);
  assertEquals(selfDomain.reason, "self_referral");

  // 4) Selbstempfehlung nachträglich über Gastkauf + Claim ins eigene Partner-Konto -> nachträglich disqualifiziert & storniert!
  const sneaky = await engine.recordInvoicePaid({
    stripeEventId: "evt_sneaky",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_sneaky",
    stripeCustomerId: "cus_sneaky",
    customerEmail: "privat-alias@gmail.com",
    plan: "professional",
    invoice: { id: "in_sneaky", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
  });
  assertEquals(sneaky.booked, true);
  const claimedSelf = await engine.linkClaimedAccount({
    stripeSubscriptionId: "sub_sneaky",
    userId: "user-partner-1", // Partner selbst!
    email: "partner@alpha-beratung.de",
  });
  assertEquals(claimedSelf.disqualifiedSelfReferral, true);
  assertEquals((await store.findReferralBySubscription("sub_sneaky"))?.status, "disqualified_self_referral");
  assertEquals((await store.findInvoiceCommissionEntry("in_sneaky"))?.status, "reversed");

  // 5) Bestandskunde -> abgelehnt!
  store.existingWhiteLabel.add("mail:altkunde@existiert.de");
  const existing = await engine.recordInvoicePaid({
    stripeEventId: "evt_exist",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_exist",
    stripeCustomerId: "cus_exist",
    customerEmail: "altkunde@existiert.de",
    plan: "professional",
    invoice: { id: "in_exist", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
  });
  assertEquals(existing.booked, false);
  assertEquals(existing.reason, "existing_customer");

  // 6) Unbezahlte Rechnung -> abgelehnt!
  const unpaid = await engine.recordInvoicePaid({
    stripeEventId: "evt_unpaid",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_comp_1",
    stripeCustomerId: "cus_comp_1",
    plan: "professional",
    invoice: { id: "in_unpaid", status: "open", currency: "eur", amount_paid: 0, tax: 0 },
  });
  assertEquals(unpaid.booked, false);
  assertEquals(unpaid.reason, "invoice_not_paid");

  // 7) Live-Engine (allowSandbox = false) lehnt Testkäufe (livemode: false) strikt ab!
  const liveEngine = new PartnerPilotEngine(store, false);
  const testBuy = await liveEngine.recordInvoicePaid({
    stripeEventId: "evt_test_in_live",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_test_blocked",
    stripeCustomerId: "cus_test_blocked",
    customerEmail: "test@fresh-co.de",
    plan: "professional",
    invoice: { id: "in_test_blocked", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
  });
  assertEquals(testBuy.booked, false);
  assertEquals(testBuy.reason, "test_purchase");
  assertExists(store.audit.find((a) => a.eventType === "referral_rejected_test_mode"));
});

Deno.test("Option B: 20-%-Freischaltung über qualifizierten geworbenen Partner (nur eigene neue Abschlüsse, nie rückwirkend, 0 % Sub-Affiliate)", async () => {
  const { store, engine } = setup();
  // Partner A (partner-alpha) wirbt Partner B (partner-beta) an
  store.partners.get("partner-2")!.referredByPartnerId = "partner-1";

  const baseMs = Date.parse("2026-03-01T00:00:00.000Z");

  // 1) Partner A schließt Deal #1 ab -> bestätigt mit 10 % (noch kein geworbener Partner auf Level >= 5)
  const t0 = new Date(baseMs).toISOString();
  const t31 = new Date(baseMs + 31 * 86400_000).toISOString();
  await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_a_1",
    stripeCustomerId: "cus_a_1",
    licenseId: "lic_a_1",
    licenseActive: true,
    customerEmail: "cfo@alpha-deal1.de",
    plan: "business",
    currency: "EUR",
    livemode: false,
    stripeEventId: "evt_a1_lic",
    nowIso: t0,
  });
  await engine.recordInvoicePaid({
    stripeEventId: "evt_a1_m1",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_a_1",
    stripeCustomerId: "cus_a_1",
    customerEmail: "cfo@alpha-deal1.de",
    plan: "business",
    invoice: { id: "in_a1_m1", status: "paid", currency: "eur", amount_paid: 19900, tax: 0 },
    paidAtIso: t0,
  });
  assertEquals(await engine.confirmDue(t31), 1);
  assertEquals((await store.findReferralBySubscription("sub_a_1"))?.lockedRateBps, 1000);

  // 2) Partner B bringt 4 bestätigte Kunden -> noch unter Level 5 -> Partner A bleibt bei 10 %
  for (let i = 1; i <= 4; i++) {
    const bt0 = new Date(baseMs + i * 86400_000).toISOString();
    const bt31 = new Date(baseMs + (i + 31) * 86400_000).toISOString();
    await engine.confirmLicenseActivation({
      partnerCodeRaw: "partner-beta",
      stripeSubscriptionId: `sub_b_${i}`,
      stripeCustomerId: `cus_b_${i}`,
      licenseId: `lic_b_${i}`,
      licenseActive: true,
      customerEmail: `buyer${i}@beta-client${i}.de`,
      plan: "professional",
      currency: "EUR",
      livemode: false,
      stripeEventId: `evt_b_${i}_lic`,
      nowIso: bt0,
    });
    await engine.recordInvoicePaid({
      stripeEventId: `evt_b_${i}_m1`,
      livemode: false,
      partnerCodeRaw: "partner-beta",
      stripeSubscriptionId: `sub_b_${i}`,
      stripeCustomerId: `cus_b_${i}`,
      customerEmail: `buyer${i}@beta-client${i}.de`,
      plan: "professional",
      invoice: { id: `in_b_${i}_m1`, status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
      paidAtIso: bt0,
    });
    assertEquals(await engine.confirmDue(bt31), 1);
  }
  const progBefore5 = partnerTierProgress(1, PARTNER_TIERS, {
    qualifiedRecruitedPartners: (await store.countRecruitedPartnerProgress("partner-1", 5)).qualified,
    recruitedPartnersTotal: 1,
    unlockPolicy: PARTNER_REFERRAL_UNLOCK,
  });
  assertEquals(progBefore5.activeTier.rateBps, 1000);
  assertEquals(progBefore5.partnerUnlock.unlocked, false);

  // 3) Partner B bestätigt seinen 5. B2B-Neukunden -> Partner A erhält KEINE Provision auf Partner B, schaltet aber 20 % für EIGENE neue Abschlüsse frei!
  const b5t0 = new Date(baseMs + 10 * 86400_000).toISOString();
  const b5t31 = new Date(baseMs + 41 * 86400_000).toISOString();
  await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-beta",
    stripeSubscriptionId: "sub_b_5",
    stripeCustomerId: "cus_b_5",
    licenseId: "lic_b_5",
    licenseActive: true,
    customerEmail: "buyer5@beta-client5.de",
    plan: "professional",
    currency: "EUR",
    livemode: false,
    stripeEventId: "evt_b_5_lic",
    nowIso: b5t0,
  });
  await engine.recordInvoicePaid({
    stripeEventId: "evt_b_5_m1",
    livemode: false,
    partnerCodeRaw: "partner-beta",
    stripeSubscriptionId: "sub_b_5",
    stripeCustomerId: "cus_b_5",
    customerEmail: "buyer5@beta-client5.de",
    plan: "professional",
    invoice: { id: "in_b_5_m1", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
    paidAtIso: b5t0,
  });
  assertEquals(await engine.confirmDue(b5t31), 1);

  // Keine Sub-Affiliate-Buchung für Partner A aus Partner Bs Verkäufen!
  assertEquals(store.ledger.filter((e) => e.partnerId === "partner-1").length, 1);

  // Nie rückwirkend: Monat 2 von Partner As altem Deal #1 bleibt fest bei 10 %!
  const a1m2 = await engine.recordInvoicePaid({
    stripeEventId: "evt_a1_m2",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_a_1",
    stripeCustomerId: "cus_a_1",
    plan: "business",
    invoice: { id: "in_a1_m2", status: "paid", currency: "eur", amount_paid: 19900, tax: 0 },
    paidAtIso: b5t31,
  });
  assertEquals(a1m2.booked, true);
  assertEquals(a1m2.entry?.rateBps, 1000);

  // Partner As EIGENER NEUER Deal #2 erhält jetzt sofort 20 % (2000 bps)!
  const a2t0 = new Date(baseMs + 42 * 86400_000).toISOString();
  const a2t31 = new Date(baseMs + 73 * 86400_000).toISOString();
  await engine.confirmLicenseActivation({
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_a_2",
    stripeCustomerId: "cus_a_2",
    licenseId: "lic_a_2",
    licenseActive: true,
    customerEmail: "ceo@alpha-deal2.de",
    plan: "business",
    currency: "EUR",
    livemode: false,
    stripeEventId: "evt_a2_lic",
    nowIso: a2t0,
  });
  const a2m1 = await engine.recordInvoicePaid({
    stripeEventId: "evt_a2_m1",
    livemode: false,
    partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_a_2",
    stripeCustomerId: "cus_a_2",
    customerEmail: "ceo@alpha-deal2.de",
    plan: "business",
    invoice: { id: "in_a2_m1", status: "paid", currency: "eur", amount_paid: 19900, tax: 0 },
    paidAtIso: a2t0,
  });
  assertEquals(a2m1.booked, true);
  assertEquals(a2m1.entry?.rateBps, 2000);
  assertEquals(a2m1.entry?.commissionMinor, 3980);
  assertEquals(await engine.confirmDue(a2t31), 1);
  assertEquals((await store.findReferralBySubscription("sub_a_2"))?.lockedRateBps, 2000);

  // Partner-Portal-Payload für Partner A zeigt 20 % freigeschaltet, aber KEINE PII von Partner B oder dessen Kunden!
  const recProgress = await store.countRecruitedPartnerProgress("partner-1", 5);
  const portal = buildPartnerPortalPayload({
    partner: store.partners.get("partner-1")!,
    tiers: PARTNER_TIERS,
    referrals: [...store.referrals.values()].filter((r) => r.partnerId === "partner-1"),
    entries: store.ledger.filter((e) => e.partnerId === "partner-1"),
    payouts: [],
    recruitedPartnersTotal: recProgress.total,
    qualifiedRecruitedPartners: recProgress.qualified,
    unlockPolicy: PARTNER_REFERRAL_UNLOCK,
  });
  assertEquals(portal.progress.activeTier.rateBps, 2000);
  assertEquals(portal.progress.partnerUnlock.unlocked, true);
  const raw = JSON.stringify(portal);
  assertEquals(raw.includes("partner-beta"), false);
  assertEquals(raw.includes("beta-client"), false);
  assertEquals(raw.includes("alpha-deal2"), false);
});

// ---------- Jahreszahlung, lebenslange Provision, Gleichzeitigkeit (Dan, 11.12.2026) ----------
const guestBase = (sub: string, cus: string, extra: { stripeEventId: string; partnerCodeRaw?: string }) => ({
  partnerCodeRaw: "partner-alpha",
  stripeSubscriptionId: sub,
  stripeCustomerId: cus,
  customerUserId: null,
  customerEmail: `buchhaltung@${cus}.example`,
  companyTaxId: null,
  companyLabel: cus,
  plan: "professional" as const,
  livemode: false,
  ...extra,
});
const paid = (id: string, amount: number, tax = 0) => ({ id, status: "paid", currency: "eur", amount_paid: amount, tax });

Deno.test("Jahresabo: erste Jahreszahlung bringt Provision auf die ganze Netto-Rechnung, die Verlängerung nicht (Standard)", async () => {
  const { store, engine } = setup();
  const first = await engine.recordInvoicePaid({
    ...guestBase("sub_year_1", "cus_year_1", { stripeEventId: "evt_y1" }),
    interval: "year",
    invoice: paid("in_y1", 89900),
  });
  assertEquals(first.booked, true);
  assertEquals(first.entry?.billingInterval, "year");
  assertEquals(first.entry?.billingMonthIndex, 1);
  assertEquals(first.entry?.netMinor, 89900);
  assertEquals(first.entry?.rateBps, 1000);
  assertEquals(first.entry?.commissionMinor, 8990);
  assertEquals(first.entry?.lifetime, false);
  const renewal = await engine.recordInvoicePaid({
    ...guestBase("sub_year_1", "cus_year_1", { stripeEventId: "evt_y1b" }),
    interval: "year",
    invoice: paid("in_y1b", 89900),
  });
  assertEquals(renewal.booked, false);
  assertEquals(renewal.reason, "billing_month_cap_reached");
  assertEquals(store.ledger.length, 1);
});

Deno.test("Lebenslange Provision: nur mit Schalter, jede bezahlte Rechnung zählt, Standardpartner bleiben begrenzt", async () => {
  const { store, engine } = setup();
  // Partner Beta bleibt Standard, Alpha bekommt den Schalter.
  store.partners.get("partner-1")!.lifetimeCommission = true;
  const book = (partnerCode: string, sub: string, cus: string, n: number) =>
    engine.recordInvoicePaid({
      ...guestBase(sub, cus, { stripeEventId: `evt_${sub}_${n}`, partnerCodeRaw: partnerCode }),
      invoice: paid(`in_${sub}_${n}`, 7900),
    });
  const lifetimeResults: Awaited<ReturnType<typeof engine.recordInvoicePaid>>[] = [];
  for (let n = 1; n <= 6; n++) lifetimeResults.push(await book("partner-alpha", "sub_life", "cus_life", n));
  assertEquals(lifetimeResults.map((r) => r.booked), [true, true, true, true, true, true]);
  assertEquals(lifetimeResults.map((r) => r.entry?.billingMonthIndex), [1, 2, 3, 4, 5, 6]);
  assertEquals(lifetimeResults.map((r) => r.entry?.lifetime), [false, false, false, true, true, true]);
  assertEquals(lifetimeResults[3].entry?.note, "Zahlung 4 (lebenslang)");
  const standard: Awaited<ReturnType<typeof engine.recordInvoicePaid>>[] = [];
  for (let n = 1; n <= 4; n++) standard.push(await book("partner-beta", "sub_std", "cus_std", n));
  assertEquals(standard.map((r) => r.booked), [true, true, true, false]);
  // Schalter wieder aus: weitere Rechnungen des Lebenslang-Kunden zählen nicht mehr, bereits gebuchte bleiben.
  store.partners.get("partner-1")!.lifetimeCommission = false;
  const after = await book("partner-alpha", "sub_life", "cus_life", 7);
  assertEquals(after.booked, false);
  assertEquals(store.ledger.filter((e) => e.referralId === lifetimeResults[0].entry!.referralId).length, 6);
});

Deno.test("Lebenslange Jahresprovision: jede Jahresverlängerung zählt; Erstattung und Chargeback buchen zurück", async () => {
  const { store, engine } = setup();
  store.partners.get("partner-1")!.lifetimeCommission = true;
  const y1 = await engine.recordInvoicePaid({ ...guestBase("sub_ly", "cus_ly", { stripeEventId: "e1" }), interval: "year", invoice: { ...paid("in_ly1", 219900), charge: "ch_ly1" } });
  const y2 = await engine.recordInvoicePaid({ ...guestBase("sub_ly", "cus_ly", { stripeEventId: "e2" }), interval: "year", invoice: { ...paid("in_ly2", 219900), charge: "ch_ly2" } });
  assertEquals([y1.booked, y2.booked], [true, true]);
  assertEquals(y2.entry?.lifetime, true);
  assertEquals(y2.entry?.commissionMinor, 21990);
  // Erstattung der zweiten Jahreszahlung: Provision dieser Rechnung wird komplett zurückgebucht, die erste bleibt.
  const refund = await engine.recordRefundOrChargeback({
    stripeEventId: "e3", livemode: false, kind: "refund", stripeInvoiceId: "in_ly2", stripeChargeId: "ch_ly2", stripeRefundId: "re_ly2", refundDeltaGrossMinor: 219900,
  });
  assertEquals(refund.adjusted, true);
  assertEquals(refund.entry?.commissionMinor, -21990);
  const dispute = await engine.recordRefundOrChargeback({
    stripeEventId: "e4", livemode: false, kind: "chargeback", stripeInvoiceId: "in_ly1", stripeChargeId: "ch_ly1", stripeDisputeId: "dp_ly1", refundDeltaGrossMinor: 219900,
  });
  assertEquals(dispute.adjusted, true);
  assertEquals(dispute.entry?.commissionMinor, -21990);
  const net = store.ledger.reduce((sum, e) => sum + (e.status === "reversed" ? 0 : e.commissionMinor), 0);
  assertEquals(net <= 0 ? net : 0, net);
  assertEquals(store.ledger.filter((e) => e.entryType !== "invoice_commission").length, 2);
});

Deno.test("Gleichzeitigkeit: Checkout-Abschluss und bezahlte Rechnung gleichzeitig ergeben genau eine Empfehlung ohne Fehler", async () => {
  const { store, engine } = setup();
  const [lic, inv] = await Promise.all([
    engine.confirmLicenseActivation({
      ...guestBase("sub_race", "cus_race", { stripeEventId: "evt_cs_race" }),
      licenseId: "lic_race", licenseActive: true, currency: "EUR", nowIso: "2026-12-01T10:00:00.000Z",
    }),
    engine.recordInvoicePaid({ ...guestBase("sub_race", "cus_race", { stripeEventId: "evt_inv_race" }), invoice: paid("in_race", 7900) }),
  ]);
  assertEquals(lic.confirmed, true);
  assertEquals(inv.booked, true);
  assertEquals(store.referrals.size, 1);
  assertEquals(store.ledger.length, 1);
});

Deno.test("Gleichzeitigkeit: dieselbe Rechnung doppelt und zwei Rechnungen zugleich zählen je genau einmal und nie doppelt nummeriert", async () => {
  const { store, engine } = setup();
  const same = await Promise.all([1, 2].map((i) => engine.recordInvoicePaid({ ...guestBase("sub_dup", "cus_dup", { stripeEventId: "evt_dup_" + i }), invoice: paid("in_dup", 7900) })));
  assertEquals(same.filter((r) => r.booked).length, 1);
  assertEquals(same.filter((r) => r.duplicate).length, 1);
  const two = await Promise.all(["in_a", "in_b"].map((id, i) => engine.recordInvoicePaid({ ...guestBase("sub_dup", "cus_dup", { stripeEventId: "evt_two_" + i }), invoice: paid(id, 7900) })));
  assertEquals(two.every((r) => r.booked), true);
  const indexes = store.ledger.map((e) => e.billingMonthIndex).sort();
  assertEquals(indexes, [1, 2, 3]);
});

Deno.test("Konkurrierende Empfehlung im Wettlauf: zweiter Partner verliert, ohne Fehler", async () => {
  const { store, engine } = setup();
  const [a, b] = await Promise.all([
    engine.recordInvoicePaid({ ...guestBase("sub_comp", "cus_comp", { stripeEventId: "e_a", partnerCodeRaw: "partner-alpha" }), invoice: paid("in_comp_a", 7900) }),
    engine.recordInvoicePaid({ ...guestBase("sub_comp2", "cus_comp", { stripeEventId: "e_b", partnerCodeRaw: "partner-beta" }), invoice: paid("in_comp_b", 7900) }),
  ]);
  assertEquals([a.booked, b.booked].filter(Boolean).length, 1);
  assertEquals(store.referrals.size, 1);
});

Deno.test("Gleichzeitigkeit: zweiter Webhook liest die Empfehlung derselben Bestellung zu spät – Provision geht nicht verloren", async () => {
  const { store, engine } = setup();
  const lic = await engine.confirmLicenseActivation({
    ...guestBase("sub_stale", "cus_stale", { stripeEventId: "evt_cs_stale" }),
    licenseId: "lic_stale", licenseActive: true, currency: "EUR", nowIso: "2026-12-01T10:00:00.000Z",
  });
  assertEquals(lic.confirmed, true);
  // Der zweite Webhook sieht die Empfehlung per Abo-Nummer noch nicht (veralteter Lesestand), findet sie aber über die Firma.
  const original = store.findReferralBySubscription.bind(store);
  let first = true;
  store.findReferralBySubscription = async (sub: string) => {
    if (first) { first = false; return null; }
    return original(sub);
  };
  const inv = await engine.recordInvoicePaid({ ...guestBase("sub_stale", "cus_stale", { stripeEventId: "evt_inv_stale" }), invoice: paid("in_stale", 7900) });
  assertEquals(inv.booked, true);
  assertEquals(store.referrals.size, 1);
  assertEquals(store.audit.filter((a) => a.eventType === "competing_referral_rejected").length, 0);
});

// ---------- App-Abo (Plus) im Partner-Programm und Sperre für White-Label unter Stufe 3 (Dan, 12.12.2026) ----------
function setupLocked() {
  const { store, engine } = setup();
  store.addPartner({
    id: "partner-3", userId: "user-partner-3", partnerCode: "partner-gamma", displayName: "Gamma Einsteiger", contactEmail: "gamma@einsteiger.example",
    stripeCustomerId: null, status: "active", confirmedCustomersCount: 3, whitelabelUnlocked: false, termsAcceptedAt: "2026-12-01T10:00:00Z",
  });
  return { store, engine };
}
const plusInv = (id: string, amount: number) => ({ id, status: "paid", currency: "eur", amount_paid: amount, tax: 0 });
const plusBase = (sub: string, cus: string, ev: string, code = "partner-gamma") => ({
  stripeEventId: ev, livemode: false, partnerCodeRaw: code, stripeSubscriptionId: sub, stripeCustomerId: cus,
  customerEmail: `${cus}@privat.example`, customerUserId: null, plan: "plus" as const,
});

Deno.test("App-Abo (Plus): Empfehlung ohne Freischaltung erlaubt; Monat 3 Zahlungen, Jahr die erste; Probezeit ohne Betrag zählt nicht", async () => {
  const { store, engine } = setupLocked();
  const trial = await engine.recordInvoicePaid({ ...plusBase("sub_pl1", "cus_pl1", "e0"), interval: "month", invoice: { id: "in_pl0", status: "paid", currency: "eur", amount_paid: 0, tax: 0 } });
  assertEquals(trial.booked, false);
  const res = [];
  for (let n = 1; n <= 4; n++) res.push(await engine.recordInvoicePaid({ ...plusBase("sub_pl1", "cus_pl1", "e" + n), interval: "month", invoice: plusInv("in_pl" + n, 499) }));
  assertEquals(res.map((r) => r.booked), [true, true, true, false]);
  assertEquals(res[0].entry?.commissionMinor, 50); // 10 % von 4,99 € = 0,499 € -> 0,50 €
  assertEquals(res[0].entry?.rateBps, 1000);
  const y = await engine.recordInvoicePaid({ ...plusBase("sub_pl2", "cus_pl2", "ey"), interval: "year", invoice: plusInv("in_ply", 3900) });
  assertEquals(y.booked, true);
  assertEquals(y.entry?.commissionMinor, 390);
  const y2 = await engine.recordInvoicePaid({ ...plusBase("sub_pl2", "cus_pl2", "ey2"), interval: "year", invoice: plusInv("in_ply2", 3900) });
  assertEquals(y2.booked, false);
  assertEquals(store.referrals.size, 2);
  assertEquals([...store.referrals.values()].every((r) => r.plan === "plus"), true);
});

Deno.test("App-Abo (Plus): bestätigte Plus-Kunden zählen für die Stufe, ab Kunde 51 ist White-Label frei", async () => {
  const { store, engine } = setupLocked();
  const base = Date.parse("2026-01-01T00:00:00.000Z");
  for (let i = 1; i <= 48; i++) { // Partner-3 startet mit 3 bestätigten, 48 Plus-Kunden dazu = 51
    const t0 = new Date(base + i * 86400_000).toISOString();
    await engine.confirmLicenseActivation({ ...plusBase(`sub_cnt_${i}`, `cus_cnt_${i}`, `ec_${i}`), licenseId: null, licenseActive: true, currency: "EUR", interval: "month", nowIso: t0 });
    await engine.recordInvoicePaid({ ...plusBase(`sub_cnt_${i}`, `cus_cnt_${i}`, `ei_${i}`), interval: "month", invoice: plusInv(`in_cnt_${i}`, 499), paidAtIso: t0 });
    assertEquals(await engine.confirmDue(new Date(base + (i + 31) * 86400_000).toISOString()), 1);
  }
  const partner = store.partners.get("partner-3")!;
  assertEquals(partner.confirmedCustomersCount, 51);
  const wl = await engine.validateCheckoutReferral({ rawPartnerCode: "partner-gamma", plan: "professional" });
  assertEquals(wl?.partnerCode, "partner-gamma");
});

Deno.test("White-Label-Sperre: unter Stufe 3 abgelehnt, mit Admin-Freischaltung oder ab Stufe 3 erlaubt, Plus immer erlaubt", async () => {
  const { store, engine } = setupLocked();
  // Kasse
  assertEquals(await engine.validateCheckoutReferral({ rawPartnerCode: "partner-gamma", plan: "professional" }), null);
  assertEquals(await engine.validateCheckoutReferral({ rawPartnerCode: "partner-gamma", plan: "business" }), null);
  assertEquals((await engine.validateCheckoutReferral({ rawPartnerCode: "partner-gamma", plan: "plus" }))?.partnerCode, "partner-gamma");
  assertEquals(store.audit.filter((a) => (a.details as { reason?: string })?.reason === "whitelabel_locked").length, 2);
  // Webhook-Weg (Empfehlung kommt erst über Stripe-Daten)
  const blocked = await engine.recordInvoicePaid({ ...plusBase("sub_wl_lock", "cus_wl_lock", "ew1"), plan: "professional", invoice: plusInv("in_wl_lock", 7900) });
  assertEquals(blocked.booked, false);
  assertEquals(blocked.reason, "whitelabel_locked");
  assertEquals(store.referrals.size, 0);
  assertEquals(store.ledger.length, 0);
  // Admin-Freischaltung
  store.partners.get("partner-3")!.whitelabelUnlocked = true;
  const ok = await engine.recordInvoicePaid({ ...plusBase("sub_wl_ok", "cus_wl_ok", "ew2"), plan: "professional", invoice: plusInv("in_wl_ok", 7900) });
  assertEquals(ok.booked, true);
  // Ab Stufe 3 ohne Freischaltung
  store.partners.get("partner-3")!.whitelabelUnlocked = false;
  store.partners.get("partner-3")!.confirmedCustomersCount = 51;
  assertEquals((await engine.validateCheckoutReferral({ rawPartnerCode: "partner-gamma", plan: "professional" }))?.partnerCode, "partner-gamma");
  store.partners.get("partner-3")!.confirmedCustomersCount = 50;
  assertEquals(await engine.validateCheckoutReferral({ rawPartnerCode: "partner-gamma", plan: "professional" }), null);
});

const cryptoRow = (over: Partial<CryptoPaymentRow> = {}): CryptoPaymentRow => ({
  reference: "GKC-TEST0001", user_id: "11111111-1111-4111-8111-111111111111", email: "kunde@privat.example", item: "plus_yearly", plan: null, interval: null,
  amount_cents: 3900, asset: "BTC", rate_eur: 91234.5, tx_key: "tx_abc123", paid_at: "2026-12-12T10:00:00Z", partner_code: "partner-gamma", ...over,
});

Deno.test("Krypto: Plus-Jahr wird wie Kartenzahlung gebucht, mit Transaktion, Münze und Kurs; zweiter Lauf bucht nichts doppelt", async () => {
  const { store } = setupLocked();
  const r1 = await bookCryptoPartnerPayment(cryptoRow(), store);
  assertEquals(r1.booked, true);
  assertEquals(r1.entry?.commissionMinor, 390);
  assertEquals(r1.entry?.netMinor, 3900);
  assertEquals(r1.entry?.paymentProvider, "crypto");
  assertEquals(r1.entry?.paymentRef, "tx_abc123");
  assertEquals(r1.entry?.fxAsset, "BTC");
  assertEquals(r1.entry?.fxRateEur, 91234.5);
  assertEquals(r1.entry?.isTest, false);
  assertEquals(r1.entry?.status, "pending");
  const again = await bookCryptoPartnerPayment(cryptoRow(), store);
  assertEquals(again.booked, false);
  assertEquals(again.duplicate, true);
  assertEquals([...store.ledger.values()].length, 1);
});

Deno.test("Krypto: Plus-Jahr, Einmalkäufe (Pässe, Arbeitsbuch, Report) und White-Label zählen; fehlende Transaktion, fehlender Code oder Käufer ohne Kennung nicht", () => {
  assertEquals(cryptoPartnerProduct({ item: "plus_5y", plan: null, interval: null }), { plan: "plus", interval: "once" }); // Einmalpaket zählt seit Dans Entscheidung
  assertEquals(cryptoPartnerProduct({ item: "plus_10y", plan: null, interval: null }), { plan: "plus", interval: "once" });
  assertEquals(cryptoPartnerProduct({ item: "workbook", plan: null, interval: null }), { plan: "plus", interval: "once" }); // Dan 13.12.2026
  assertEquals(cryptoPartnerProduct({ item: "report", plan: null, interval: null }), { plan: "plus", interval: "once" });
  assertEquals(cryptoPartnerProduct({ item: "unbekannt", plan: null, interval: null }), null);
  assertEquals(cryptoPartnerProduct({ item: "wl", plan: "business", interval: "year" }), { plan: "business", interval: "year" });
  assertEquals(cryptoPartnerParams(cryptoRow({ item: "report" }))?.base.onceNote, "Freiheits-Report");
  assertEquals(cryptoPartnerParams(cryptoRow({ tx_key: null })), null);
  assertEquals(cryptoPartnerParams(cryptoRow({ partner_code: null })), null);
  assertEquals(cryptoPartnerParams(cryptoRow({ user_id: null, email: null })), null);
  assertEquals(cryptoPartnerParams(cryptoRow({ user_id: null }))?.base.customerUserId, null); // Gast mit E-Mail zählt
});

Deno.test("Krypto: Verlängerung derselben Monatslizenz zählt als nächste Zahlung (max. 3), Jahreslizenz nur die erste", async () => {
  const { store } = setup();
  const code = [...store.partners.values()].find((p) => p.status === "active" && p.whitelabelUnlocked)?.partnerCode || "partner-gamma";
  const wl = (n: number, over: Partial<CryptoPaymentRow> = {}) => cryptoRow({ reference: "GKC-WL" + n, item: "wl", plan: "professional", interval: "month", amount_cents: 7900, tx_key: "tx_wl" + n, partner_code: code, ...over });
  const res = [];
  for (let n = 1; n <= 4; n++) res.push(await bookCryptoPartnerPayment(wl(n), store));
  assertEquals(res.map((r) => r.booked), [true, true, true, false]);
  assertEquals(res.slice(0, 3).map((r) => r.entry?.billingMonthIndex), [1, 2, 3]);
  const y1 = await bookCryptoPartnerPayment(wl(5, { user_id: "22222222-2222-4222-8222-222222222222", interval: "year", amount_cents: 89900 }), store);
  const y2 = await bookCryptoPartnerPayment(wl(6, { user_id: "22222222-2222-4222-8222-222222222222", interval: "year", amount_cents: 89900 }), store);
  assertEquals([y1.booked, y2.booked], [true, false]);
});

Deno.test("Krypto: Erstattung bucht zurück und behält Herkunft; Betrag über der Zahlung ergibt nie mehr als die Provision", async () => {
  const { store, engine } = setupLocked();
  const b = await bookCryptoPartnerPayment(cryptoRow(), store);
  const refund = await engine.recordRefundOrChargeback({
    stripeEventId: "crypto-refund:GKC-TEST0001:r1", livemode: true, kind: "refund", stripeInvoiceId: "crypto:GKC-TEST0001",
    stripeRefundId: "crypto-refund:GKC-TEST0001:r1", refundDeltaGrossMinor: 3900,
  });
  assertEquals(refund.adjusted, true);
  assertEquals(refund.entry?.commissionMinor, -(b.entry?.commissionMinor || 0));
  assertEquals(refund.entry?.paymentProvider, "crypto");
  assertEquals(refund.entry?.paymentRef, "tx_abc123");
  const dup = await engine.recordRefundOrChargeback({
    stripeEventId: "crypto-refund:GKC-TEST0001:r1", livemode: true, kind: "refund", stripeInvoiceId: "crypto:GKC-TEST0001",
    stripeRefundId: "crypto-refund:GKC-TEST0001:r1", refundDeltaGrossMinor: 3900,
  });
  assertEquals(dup.adjusted, false);
  const over = await engine.recordRefundOrChargeback({
    stripeEventId: "crypto-refund:GKC-TEST0001:r2", livemode: true, kind: "refund", stripeInvoiceId: "crypto:GKC-TEST0001",
    stripeRefundId: "crypto-refund:GKC-TEST0001:r2", refundDeltaGrossMinor: 3900,
  });
  assertEquals(over.adjusted, false);
});

Deno.test("Einmalpaket Max 5/10 Jahre per Krypto: gleiche Provision wie die Plus-Pässe (Dan, 18.12.2026), Staffelsatz × Netto", async () => {
  assertEquals(cryptoPartnerProduct({ item: "max_5y", plan: null, interval: null }), { plan: "plus", interval: "once" });
  assertEquals(cryptoPartnerProduct({ item: "max_10y", plan: null, interval: null }), { plan: "plus", interval: "once" });
  const { store } = setupLocked();
  const r5 = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-MAX5", item: "max_5y", amount_cents: 29900, tx_key: "tx_m5" }), store);
  assertEquals(r5.booked, true); assertEquals(r5.entry?.billingInterval, "once"); assertEquals(r5.entry?.netMinor, 29900);
  assertEquals(r5.entry?.commissionMinor, 2990); // 10 % von 299,00 € wie bei plus_5y 10 % von 149,00 €
  const r10 = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-MAX10", item: "max_10y", amount_cents: 49900, tx_key: "tx_m10" }), store);
  assertEquals(r10.booked, true); assertEquals(r10.entry?.commissionMinor, 4990);
  assertEquals((await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-MAX5", item: "max_5y", amount_cents: 29900, tx_key: "tx_m5" }), store)).duplicate, true);
});

Deno.test("Einmalpaket (Plus 5/10 Jahre) per Krypto: einmalig Staffelsatz × Netto, je Kauf eigene Empfehlung, Wiederholung bucht nichts doppelt", async () => {
  const { store, engine } = setupLocked();
  const r5 = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-PASS5", item: "plus_5y", amount_cents: 14900, tx_key: "tx_p5" }), store);
  assertEquals(r5.booked, true);
  assertEquals(r5.entry?.billingInterval, "once");
  assertEquals(r5.entry?.netMinor, 14900);
  assertEquals(r5.entry?.commissionMinor, 1490); // 10 % von 149,00 €
  assertEquals(r5.entry?.note, "Einmalpaket");
  assertEquals((await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-PASS5", item: "plus_5y", amount_cents: 14900, tx_key: "tx_p5" }), store)).duplicate, true);
  // zweiter Kauf desselben Kunden (10 Jahre) = eigene Empfehlung, eigene Provision
  const r10 = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-PASS10", item: "plus_10y", amount_cents: 24900, tx_key: "tx_p10" }), store);
  assertEquals(r10.booked, true); assertEquals(r10.entry?.commissionMinor, 2490);
  assertEquals(store.referrals.size, 2);
  // Erstattung in der Frist: Minusbuchung gleicher Höhe
  const refund = await engine.recordRefundOrChargeback({ stripeEventId: "e1", livemode: true, kind: "refund", stripeInvoiceId: "crypto:GKC-PASS5", stripeRefundId: "r1", refundDeltaGrossMinor: 14900 });
  assertEquals(refund.entry?.commissionMinor, -1490);
});

Deno.test("Einmalpaket per Karte: Netto = bezahlt − USt − Stripe-Gebühr, Provision einmalig, Erstattung nimmt sie zurück", async () => {
  const { store, engine } = setupLocked();
  // 149 € brutto, 19 % USt = 23,79 €, Stripe-Gebühr 2,49 € → Netto 122,72 €; Satz 10 % → 12,27 €
  const net = oneTimeNetMinor({ amountMinor: 14900, taxMinor: 2379, feeMinor: 249 });
  assertEquals(net.netMinor, 12272);
  const base = { stripeEventId: "evp1", livemode: false, partnerCodeRaw: "partner-gamma", stripeSubscriptionId: "pass:pi_1", stripeCustomerId: "pass-cust:pi_1", customerEmail: "k@privat.example", customerUserId: null, plan: "plus" as const, interval: "once" as const };
  const inv = { id: "pi:pi_1", status: "paid", currency: "eur", amount_paid: 14900 - net.feeMinor, tax: net.taxMinor };
  const a = await engine.recordInvoicePaid({ ...base, invoice: inv });
  assertEquals(a.entry?.netMinor, 12272); assertEquals(a.entry?.commissionMinor, 1227);
  const again = await engine.recordInvoicePaid({ ...base, stripeEventId: "evp2", invoice: inv });
  assertEquals(again.duplicate, true);
  const full = await engine.recordRefundOrChargeback({ stripeEventId: "evr", livemode: false, kind: "refund", stripeInvoiceId: "pi:pi_1", stripeRefundId: "re_1", refundDeltaGrossMinor: 14900 });
  assertEquals(full.entry?.commissionMinor, -1227);
});

const wiseRow = (over: Partial<WisePaymentRow> = {}): WisePaymentRow => ({
  reference: "GK-WISE-P5Y-1A2B3C4D", user_id: "11111111-1111-4111-8111-111111111111", email: "kunde@privat.example", item: "plus_5y", amount_cents: 14900, currency: "EUR",
  wise_transfer_id: "WT123456", paid_at: "2026-12-12T10:00:00Z", partner_code: "partner-gamma", ...over,
});

Deno.test("Einmalpaket per Wise: Staffelsatz × Netto, einmalig, Wiederholung doppelt nichts, Teil- und Vollerstattung buchen zurück", async () => {
  const { store } = setupLocked();
  const r = await bookWisePartnerPayment(wiseRow(), store);
  assertEquals(r.booked, true);
  assertEquals(r.entry?.billingInterval, "once");
  assertEquals(r.entry?.netMinor, 14900);
  assertEquals(r.entry?.commissionMinor, 1490); // 10 % von 149,00 €
  assertEquals(r.entry?.paymentProvider, "wise");
  assertEquals(r.entry?.paymentRef, "WT123456");
  assertEquals((await bookWisePartnerPayment(wiseRow(), store)).duplicate, true);
  const r10 = await bookWisePartnerPayment(wiseRow({ reference: "GK-WISE-P10Y-AAAA1111", item: "plus_10y", amount_cents: 24900, wise_transfer_id: "WT999999" }), store);
  assertEquals(r10.entry?.commissionMinor, 2490);
  // Teilerstattung 50 %, dann Rest; je Schlüssel einmalig; mehr als der Rest bucht nichts
  const half = await bookWisePartnerRefund("GK-WISE-P5Y-1A2B3C4D", 7450, "r1", store);
  assertEquals(half.entry?.commissionMinor, -745);
  assertEquals((await bookWisePartnerRefund("GK-WISE-P5Y-1A2B3C4D", 7450, "r1", store)).adjusted, false);
  const rest = await bookWisePartnerRefund("GK-WISE-P5Y-1A2B3C4D", 7450, "r2", store);
  assertEquals(rest.entry?.commissionMinor, -745);
  assertEquals((await bookWisePartnerRefund("GK-WISE-P5Y-1A2B3C4D", 100, "r3", store)).adjusted, false);
});

Deno.test("Wise: nur Einmalkäufe in EUR mit Code, Käufer-Kennung und Überweisungsnummer zählen (absichtlich unzulässige Fälle)", async () => {
  assertEquals(wisePartnerParams(wiseRow())?.base.interval, "once");
  assertEquals(wisePartnerParams(wiseRow({ item: "plus_yearly" })), null);
  assertEquals(wisePartnerParams(wiseRow({ item: "workbook" }))?.base.onceNote, "Arbeitsbuch");
  assertEquals(wisePartnerParams(wiseRow({ partner_code: null })), null);
  assertEquals(wisePartnerParams(wiseRow({ user_id: null, email: null })), null); // Gast ganz ohne Kennung: kein Selbstkauf-Schutz möglich
  assertEquals(wisePartnerParams(wiseRow({ wise_transfer_id: null })), null);
  assertEquals(wisePartnerParams(wiseRow({ currency: "GBP" })), null);
  const { store } = setupLocked();
  assertEquals((await bookWisePartnerPayment(wiseRow({ item: "plus_yearly" }), store)).booked, false);
  assertEquals(store.referrals.size, 0);
});

Deno.test("Arbeitsbuch und Report: einmalig Staffelsatz × Netto je Weg (Karte, Krypto, Wise), Vermerk je Produkt, Erstattung bucht zurück", async () => {
  const { store, engine } = setupLocked();
  // Karte: Arbeitsbuch 9,99 € brutto, 19 % USt = 1,59 €, Stripe-Gebühr 0,40 € → Netto 8,00 €; 10 % → 0,80 €
  const net = oneTimeNetMinor({ amountMinor: 999, taxMinor: 159, feeMinor: 40 });
  assertEquals(net.netMinor, 800);
  const base = { stripeEventId: "evw1", livemode: false, partnerCodeRaw: "partner-gamma", stripeSubscriptionId: "pass:pi_wb", stripeCustomerId: "pass-cust:pi_wb", customerEmail: "gast@privat.example", customerUserId: null, plan: "plus" as const, interval: "once" as const, onceNote: "Arbeitsbuch" };
  const card = await engine.recordInvoicePaid({ ...base, invoice: { id: "pi:pi_wb", status: "paid", currency: "eur", amount_paid: 999 - net.feeMinor, tax: net.taxMinor } });
  assertEquals(card.entry?.commissionMinor, 80); assertEquals(card.entry?.note, "Arbeitsbuch");
  // Krypto: Report 14,99 € ohne USt/Gebühr → 1,50 € (10 % von 14,99 gerundet)
  const c = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-REP1", item: "report", amount_cents: 1499, tx_key: "tx_rep1", user_id: null, email: "gast2@privat.example" }), store);
  assertEquals(c.booked, true); assertEquals(c.entry?.note, "Freiheits-Report"); assertEquals(c.entry?.commissionMinor, 150);
  // Wise: Arbeitsbuch 9,99 € → 1,00 €; Wiederholung bucht nichts doppelt
  const w = await bookWisePartnerPayment(wiseRow({ reference: "GK-WISE-WB-1A2B3C4D", item: "workbook", amount_cents: 999, wise_transfer_id: "WTWB1" }), store);
  assertEquals(w.booked, true); assertEquals(w.entry?.commissionMinor, 100); assertEquals(w.entry?.note, "Arbeitsbuch");
  assertEquals((await bookWisePartnerPayment(wiseRow({ reference: "GK-WISE-WB-1A2B3C4D", item: "workbook", amount_cents: 999, wise_transfer_id: "WTWB1" }), store)).duplicate, true);
  // Erstattung nimmt die Provision zurück
  const rf = await bookWisePartnerRefund("GK-WISE-WB-1A2B3C4D", 999, "r1", store);
  assertEquals(rf.entry?.commissionMinor, -100);
  const cardRefund = await engine.recordRefundOrChargeback({ stripeEventId: "evw-r", livemode: false, kind: "refund", stripeInvoiceId: "pi:pi_wb", stripeRefundId: "re_wb", refundDeltaGrossMinor: 999 });
  assertEquals(cardRefund.entry?.commissionMinor, -80);
});

Deno.test("Staffel: Abo, Pässe und White-Label geben Stufenpunkte, Arbeitsbuch und Report nur Provision (nie Stufenpunkte)", async () => {
  const { store, engine } = setupLocked(); // Partner startet mit 3 bestätigten
  const day0 = "2026-12-01T10:00:00.000Z", day31 = "2026-12-31T10:00:00.000Z";
  await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-S1", item: "workbook", amount_cents: 999, tx_key: "tx_s1", user_id: null, email: "s1@privat.example", paid_at: day0 }), store);
  await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-S2", item: "report", amount_cents: 1499, tx_key: "tx_s2", user_id: null, email: "s2@privat.example", paid_at: day0 }), store);
  await bookWisePartnerPayment(wiseRow({ reference: "GK-WISE-WB-2A2B3C4D", item: "workbook", amount_cents: 999, wise_transfer_id: "WTS3", paid_at: day0 }), store);
  await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-S3", item: "plus_5y", amount_cents: 14900, tx_key: "tx_s3", paid_at: day0 }), store);
  await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-S4", item: "plus_yearly", amount_cents: 3900, tx_key: "tx_s4", user_id: "22222222-2222-4222-8222-222222222222", email: "s4@privat.example", paid_at: day0 }), store);
  assertEquals(store.partners.get("partner-3")!.confirmedCustomersCount, 3);
  await engine.confirmDue(day31);
  // nur Paket (5 Jahre) und Jahresabo zählen: 3 + 2; die drei Arbeitsbuch/Report-Käufe bleiben ohne Stufenpunkt
  assertEquals(store.partners.get("partner-3")!.confirmedCustomersCount, 5);
  const addOns = [...store.referrals.values()].filter((r) => r.countsForTier === false);
  assertEquals(addOns.length, 3);
  for (const r of addOns) { assertEquals(r.status, "confirmed"); assertEquals(r.confirmedCustomerRank, null); assertEquals(r.lockedRateBps, 1000); }
  // Provision gibt es trotzdem (freigegeben)
  const approved = [...store.ledger.values()].filter((e: { status: string; note: string | null }) => e.status === "approved" && (e.note === "Arbeitsbuch" || e.note === "Freiheits-Report"));
  assertEquals(approved.length, 3);
});

Deno.test("Dollar: Krypto-Kauf in USD wird in USD gebucht (Staffelsatz × Netto), Euro-Bestellungen bleiben Euro", async () => {
  const { store, engine } = setupLocked();
  const usd = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-USD1", item: "plus_5y", amount_cents: 16900, tx_key: "tx_usd1", currency: "usd", rate_eur: 97000 }), store);
  assertEquals(usd.entry?.currency, "USD");
  assertEquals(usd.entry?.commissionMinor, 1690); // 10 % von 169,00 $
  const wb = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-USD2", item: "workbook", amount_cents: 1199, tx_key: "tx_usd2", currency: "usd", user_id: null, email: "g@privat.example" }), store);
  assertEquals([wb.entry?.currency, wb.entry?.commissionMinor], ["USD", 120]);
  const eur = await bookCryptoPartnerPayment(cryptoRow({ reference: "GKC-EUR1", item: "plus_5y", amount_cents: 14900, tx_key: "tx_eur1" }), store);
  assertEquals(eur.entry?.currency, "EUR");
  const rf = await engine.recordRefundOrChargeback({ stripeEventId: "usd-r", livemode: true, kind: "refund", stripeInvoiceId: "crypto:GKC-USD1", stripeRefundId: "usd-r", refundDeltaGrossMinor: 16900 });
  assertEquals([rf.entry?.currency, rf.entry?.commissionMinor], ["USD", -1690]);
});

Deno.test("Gleichzeitiger Checkout und Rechnung: eine Empfehlung, beide Bestätigungen, keine Fehlermeldung", async () => {
  const { store, engine } = setup();
  const common = {
    partnerCodeRaw: "partner-alpha", stripeSubscriptionId: "sub_race", stripeCustomerId: "cus_race",
    customerEmail: "race@example.test", plan: "professional" as const, currency: "EUR", livemode: false,
  };
  const results = await Promise.all([
    engine.confirmLicenseActivation({ ...common, stripeEventId: "evt_checkout", licenseId: "lic_race", licenseActive: true }),
    engine.recordInvoicePaid({ ...common, stripeEventId: "evt_invoice", invoice: { id: "in_race", status: "paid", currency: "eur", amount_paid: 7900 } }),
  ]);
  assertEquals(results[0].confirmed, true);
  assertEquals(results[1].booked, true);
  assertEquals(store.referrals.size, 1);
  assertEquals(store.ledger.length, 1);
  const ref = [...store.referrals.values()][0];
  assertEquals(ref.paymentConfirmed, true);
  assertEquals(ref.licenseConfirmed, true);
  assertEquals(ref.paidMonthsCounted, 1);
  assertEquals(store.audit.filter(a => a.eventType === "competing_referral_rejected").length, 0);
});

Deno.test("Gleichzeitige Wiederholung einer Rechnung: genau eine Provision, kein Fehler", async () => {
  const { store, engine } = setup();
  const params = {
    partnerCodeRaw: "partner-alpha", stripeSubscriptionId: "sub_repeat", stripeCustomerId: "cus_repeat",
    plan: "professional" as const, livemode: false, invoice: { id: "in_repeat", status: "paid", currency: "eur", amount_paid: 7900 },
  };
  const results = await Promise.all(["evt_a", "evt_b"].map(stripeEventId => engine.recordInvoicePaid({ ...params, stripeEventId })));
  assertEquals(results.filter(r => r.booked).length, 1);
  assertEquals(results.filter(r => r.duplicate).length, 1);
  assertEquals(store.referrals.size, 1);
  assertEquals(store.ledger.length, 1);
});

Deno.test("Gleichzeitige konkurrierende Firmenempfehlungen überschreiben die erste Zuordnung nicht", async () => {
  const { store, engine } = setup();
  const common = { stripeCustomerId: "cus_competing_race", companyTaxId: "DE123456789", plan: "professional" as const, currency: "EUR", livemode: false, licenseId: null, licenseActive: true };
  const results = await Promise.all([
    engine.confirmLicenseActivation({ ...common, partnerCodeRaw: "partner-alpha", stripeSubscriptionId: "sub_first_race", stripeEventId: "evt_first_race" }),
    engine.confirmLicenseActivation({ ...common, partnerCodeRaw: "partner-beta", stripeSubscriptionId: "sub_second_race", stripeEventId: "evt_second_race" }),
  ]);
  assertEquals(results.filter(r => r.confirmed).length, 1);
  assertEquals(results.filter(r => r.reason === "competing_referral").length, 1);
  assertEquals(store.referrals.size, 1);
  assertEquals(store.audit.filter(a => a.eventType === "competing_referral_rejected").length, 1);
});

Deno.test("Andere Speicherfehler werden nicht als erfolgreiche Wiederholung verschluckt", async () => {
  const { store, engine } = setup();
  store.createReferral = async () => { throw new Error("database_unavailable"); };
  let message = "";
  try {
    await engine.confirmLicenseActivation({ partnerCodeRaw: "partner-alpha", stripeSubscriptionId: "sub_db_error", stripeCustomerId: "cus_db_error", plan: "professional", currency: "EUR", livemode: false, stripeEventId: "evt_db_error", licenseId: null, licenseActive: true });
  } catch (error) { message = (error as Error).message; }
  assertEquals(message, "database_unavailable");
});
