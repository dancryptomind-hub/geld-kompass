// Automatisierte Stripe-Sandbox- und Domänentests für den B2B-White-Label-Partnerpiloten.
// Deckt ab: signierte Stripe-Webhooks (HMAC-SHA256), Feature-Flag-Schutz, Gast & Bestandskonto in EUR/GBP,
// Doppelereignis-Idempotenz, getrennte Zahlungs-/Lizenzbestätigung, Staffelgrenzen 1–40 (nie rückwirkend),
// 3-Monats-Deckel, Teil-/Vollerstattung & Chargeback, fehlende/konkurrierende Empfehlung,
// Selbstempfehlung (inkl. nach Gast-Claim), Bestandskunde, Testkauf-Sperre, manuelle Auszahlung & Datenschutz.
import { assertEquals, assertExists } from "jsr:@std/assert@1";
import Stripe from "npm:stripe@23.1.0";
import { scanSettledChargeRefunds, sweepInvoiceRefunds } from "./billing-webhook-policy.ts";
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
      p.confirmedCustomersCount += 1;
      const rank = p.confirmedCustomersCount;
      const recruited = await this.countRecruitedPartnerProgress(p.id, PARTNER_REFERRAL_UNLOCK.recruitedPartnerMinConfirmedCustomers);
      const lockedRateBps = effectiveTierForPartnerDeal({
        customerRank: rank,
        qualifiedRecruitedPartners: recruited.qualified,
        tiers: PARTNER_TIERS,
        unlockPolicy: PARTNER_REFERRAL_UNLOCK,
      }).rateBps;
      r.status = "confirmed";
      r.confirmedCustomerRank = rank;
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

Deno.test("Staffelgrenzen 1–40 (10/12/15/18/20 %) ohne Rückwirkung & Ablauf nach dem 3. bezahlten Monat", async () => {
  const { store, engine } = setup();
  const baseMs = Date.parse("2026-01-01T00:00:00.000Z");

  // 40 eindeutige Firmen nacheinander bestätigen
  for (let i = 1; i <= 40; i++) {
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

  // Exakte Staffelgrenzen prüfen: 1–4 -> 10 %, 5–9 -> 12 %, 10–19 -> 15 %, 20–39 -> 18 %, 40 -> 20 %
  const rateOf = async (i: number) => (await store.findReferralBySubscription(`sub_tier_${i}`))?.lockedRateBps;
  assertEquals(await rateOf(1), 1000);
  assertEquals(await rateOf(4), 1000);
  assertEquals(await rateOf(5), 1200);
  assertEquals(await rateOf(9), 1200);
  assertEquals(await rateOf(10), 1500);
  assertEquals(await rateOf(19), 1500);
  assertEquals(await rateOf(20), 1800);
  assertEquals(await rateOf(39), 1800);
  assertEquals(await rateOf(40), 2000);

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

  assertEquals(partnerTierProgress(40).nextTier, null);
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


Deno.test("late invoice reconciles two individual refunds and replay remains neutral", async () => {
  const { store, engine } = setup();
  const day0 = "2026-12-02T10:00:00.000Z";
  const refunds = [
    { id: "re_late_a", amount: 2000, status: "succeeded" },
    { id: "re_late_b", amount: 3000, status: "succeeded" },
    { id: "re_late_pending", amount: 1000, status: "pending" },
    { id: "re_late_failed", amount: 900, status: "failed" },
  ];
  const apply = (refund: { id: string; amount: number }, eventId: string) =>
    engine.recordRefundOrChargeback({
      stripeEventId: eventId, livemode: false, kind: "refund",
      stripeInvoiceId: "in_late_refunds", stripeChargeId: "ch_late_refunds",
      stripeRefundId: refund.id, refundDeltaGrossMinor: refund.amount,
    });
  assertEquals((await apply(refunds[0], "evt_refund_precedes_invoice")).reason, "source_entry_not_found");

  const invoice = await engine.recordInvoicePaid({
    stripeEventId: "evt_late_invoice", livemode: false, partnerCodeRaw: "partner-alpha",
    stripeSubscriptionId: "sub_late_refunds", stripeCustomerId: "cus_late_refunds",
    customerEmail: "billing@example.org", plan: "professional",
    invoice: { id: "in_late_refunds", status: "paid", currency: "eur", amount_paid: 7900, tax: 0 },
    paidAtIso: day0,
  });
  assertEquals(invoice.entry?.commissionMinor, 790);
  async function* payments() {
    yield { status: "paid", payment: { type: "payment_intent", payment_intent: "pi_late_refunds" } };
    yield { status: "paid", payment: { type: "charge", charge: "ch_late_refunds" } };
    yield { status: "open", payment: { type: "charge", charge: "ch_open" } };
  }
  async function* settled() { yield* [...refunds, refunds[0]]; }
  let scans = 0;
  for (const eventId of ["evt_late_invoice", "evt_late_replay"]) {
    await sweepInvoiceRefunds(payments(), "ch_late_refunds", async () => "ch_late_refunds",
      async (charge) => {
        assertEquals(charge, "ch_late_refunds");
        scans++;
        assertEquals(await scanSettledChargeRefunds(settled(), async refund => { await apply(refund, eventId); }), 5000);
      });
  }
  assertEquals(scans, 2);
  const entries = store.ledger.filter(entry => entry.stripeInvoiceId === "in_late_refunds");
  assertEquals(entries.map(entry => entry.grossMinor), [7900, -2000, -3000]);
  assertEquals(entries.reduce((sum, entry) => sum + entry.commissionMinor, 0), 290);
});
