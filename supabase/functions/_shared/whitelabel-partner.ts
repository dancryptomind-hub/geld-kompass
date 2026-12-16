// B2B-White-Label-Partnerpilot: serverseitige Empfehlungszuordnung, Provisionsbuchung & Prüffristen.
// Streng hinter Feature-Flag WHITELABEL_PARTNER_PILOT_ENABLED=1.
// Ausschließlich für eigene White-Label-Lizenzen; keine Broker/Tarifcheck/CHECK24, keine Sub-Affiliates, keine automatischen Auszahlungen.
import {
  PARTNER_POLICY,
  PARTNER_REFERRAL_UNLOCK,
  PARTNER_TIERS,
  calculateCommissionMinor,
  calculateRefundAdjustmentMinor,
  effectiveTierForPartnerDeal,
  extractInvoiceNetMinor,
  isEligibleBillingMonth,
  isEligiblePayment,
  canReferWhiteLabel,
  commissionBasisMinor,
  isSelfReferral,
  normalizeEmail,
  normalizePartnerCode,
  partnerDemoLink,
  partnerAppLink,
  partnerStageNumber,
  partnerTierProgress,
  reviewEligibleAt,
  tierForCustomerRank,
  normalizeCampaign,
} from "../../../whitelabel-partner-policy.mjs";

export function isPartnerPilotEnabled(): boolean {
  return Deno.env.get("WHITELABEL_PARTNER_PILOT_ENABLED") === "1";
}

export async function isPartnerPilotActive(store?: Pick<PartnerStore, "isPilotEnabled">): Promise<boolean> {
  const envFlag = Deno.env.get("WHITELABEL_PARTNER_PILOT_ENABLED");
  if (envFlag === "0") return false;
  if (envFlag === "1") return true;
  if (store?.isPilotEnabled) {
    return await store.isPilotEnabled().catch(() => false);
  }
  return false;
}

export function isPartnerSandboxAllowed(): boolean {
  return Deno.env.get("STRIPE_SANDBOX_MODE") === "1";
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface PartnerRecord {
  id: string;
  userId: string;
  partnerCode: string;
  displayName: string;
  contactEmail: string;
  stripeCustomerId?: string | null;
  status: "invited" | "active" | "paused" | "revoked";
  confirmedCustomersCount: number;
  referredByPartnerId?: string | null;
  termsAcceptedAt: string | null;
  termsVersion?: string | null;
  // Nur von Admins gesetzt: Provision an jeder bezahlten Rechnung, solange der Kunde zahlt.
  lifetimeCommission?: boolean;
  // Von Hand für White-Label freigeschaltet (zusätzlich zu Stufe 3).
  whitelabelUnlocked?: boolean;
}

export interface PartnerReferralUnlockConfig {
  enabled: boolean;
  unlockRateBps: number;
  minRecruitedQualifiedPartners: number;
  recruitedPartnerMinConfirmedCustomers: number;
}

export interface ReferralRecord {
  id: string;
  partnerId: string;
  partnerCode: string;
  companyKey: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  checkoutSessionId: string | null;
  customerUserId: string | null;
  customerEmailHash: string;
  companyLabel: string | null;
  plan: "plus" | "professional" | "business";
  currency: string;
  isTest: boolean;
  licenseId: string | null;
  licenseConfirmed: boolean;
  licenseConfirmedAt: string | null;
  paymentConfirmed: boolean;
  firstPaidAt: string | null;
  reviewEligibleAt: string | null;
  status:
    | "pending_review"
    | "confirmed"
    | "disqualified_refund"
    | "disqualified_dispute"
    | "disqualified_self_referral"
    | "disqualified_existing_customer"
    | "disqualified_test";
  confirmedCustomerRank: number | null;
  lockedRateBps: number | null;
  confirmedAt: string | null;
  paidMonthsCounted: number;
  campaign?: string | null;
  billingInterval?: "month" | "year" | "once";
  countsForTier?: boolean; // false: Zusatzprodukt (Arbeitsbuch/Report) gibt nur Provision, nie Stufenpunkte
  createdAt: string;
}

export interface LedgerEntryRecord {
  id: string;
  partnerId: string;
  referralId: string;
  entryType: "invoice_commission" | "refund_adjustment" | "chargeback_adjustment";
  idempotencyKey: string;
  stripeEventId: string;
  stripeInvoiceId: string | null;
  stripeChargeId: string | null;
  stripeRefundId: string | null;
  stripeDisputeId: string | null;
  billingMonthIndex: number | null;
  billingInterval?: "month" | "year" | "once";
  lifetime?: boolean;
  currency: string;
  grossMinor: number;
  taxMinor: number;
  netMinor: number;
  rateBps: number;
  commissionMinor: number;
  status: "pending" | "approved" | "paid" | "reversed";
  sourceEntryId: string | null;
  payoutId: string | null;
  isTest: boolean;
  note: string | null;
  // Herkunft der Zahlung. Krypto: payment_ref = Transaktion, fx_* = Münze und Kurs der Bestellung.
  paymentProvider?: "stripe" | "crypto" | "wise";
  paymentRef?: string | null;
  fxAsset?: string | null;
  fxRateEur?: number | null;
  createdAt: string;
  approvedAt: string | null;
  paidAt: string | null;
}

export interface PayoutRecord {
  id: string;
  partnerId: string;
  periodMonth: string;
  currency: string;
  totalMinor: number;
  entryCount: number;
  status: "recorded" | "paid";
  paymentReference: string;
  note: string | null;
  recordedBy: string;
  isTest: boolean;
  paidAt: string;
}

export interface PartnerStore {
  isPilotEnabled?(): Promise<boolean>;
  getTiers(): Promise<typeof PARTNER_TIERS>;
  getPartnerReferralUnlockConfig?(): Promise<PartnerReferralUnlockConfig>;
  countRecruitedPartnerProgress?(
    partnerId: string,
    minConfirmedCustomers: number,
  ): Promise<{ total: number; qualified: number }>;
  findPartnerByCode(code: string): Promise<PartnerRecord | null>;
  findPartnerById(id: string): Promise<PartnerRecord | null>;
  hasExistingWhiteLabelHistory(params: {
    // Lizenzen, die erst nach diesem Zeitpunkt entstanden sind, stammen aus dem gerade gebuchten Kauf (Krypto) und zählen nicht als Vorgeschichte.
    ignoreLicensesCreatedAfter?: string | null;
    stripeCustomerId?: string | null;
    userId?: string | null;
    email?: string | null;
    excludeSubscriptionId?: string | null;
  }): Promise<boolean>;
  findReferralBySubscription(subscriptionId: string): Promise<ReferralRecord | null>;
  findReferralByCompanyKey(companyKey: string): Promise<ReferralRecord | null>;
  findReferralByStripeCustomer(stripeCustomerId: string): Promise<ReferralRecord | null>;
  createReferral(input: Omit<ReferralRecord, "id" | "createdAt">): Promise<ReferralRecord>;
  updateReferral(id: string, patch: Partial<ReferralRecord>): Promise<ReferralRecord>;
  findLedgerByIdempotencyKey(key: string): Promise<LedgerEntryRecord | null>;
  findInvoiceCommissionEntry(stripeInvoiceId: string): Promise<LedgerEntryRecord | null>;
  findLedgerEntriesByReferral(referralId: string): Promise<LedgerEntryRecord[]>;
  findAdjustmentsForSourceEntry(sourceEntryId: string): Promise<LedgerEntryRecord[]>;
  insertLedgerEntry(input: Omit<LedgerEntryRecord, "id" | "createdAt">): Promise<LedgerEntryRecord>;
  updateLedgerEntry(id: string, patch: Partial<LedgerEntryRecord>): Promise<void>;
  confirmDueReferrals(nowIso: string, includeTest: boolean): Promise<number>;
  recordManualPayout(input: {
    partnerId: string;
    periodMonth: string;
    currency: string;
    paymentReference: string;
    note?: string | null;
    recordedBy: string;
    includeTest: boolean;
  }): Promise<PayoutRecord>;
  logAudit(entry: {
    eventType: string;
    partnerId?: string | null;
    referralId?: string | null;
    stripeEventId?: string | null;
    actorUserId?: string | null;
    details?: Record<string, unknown>;
  }): Promise<void>;
}

/**
 * Kanonischer Firmenschlüssel: eine eindeutige zahlende Firma wird über Steuer-ID (falls vorhanden),
 * sonst über Stripe-Kunden-ID identifiziert. Pro company_key ist genau eine gültige Empfehlung zulässig.
 */
export async function deriveCompanyKey(params: {
  stripeCustomerId: string;
  taxId?: string | null;
  email?: string | null;
}): Promise<string> {
  const tax = String(params.taxId || "").trim().toUpperCase().replace(/\s+/g, "");
  if (tax.length >= 6) return "tax:" + (await sha256Hex(tax)).slice(0, 32);
  const cust = String(params.stripeCustomerId || "").trim();
  if (cust) return "cus:" + cust;
  const mail = normalizeEmail(params.email);
  if (mail) return "mail:" + (await sha256Hex(mail)).slice(0, 32);
  throw new Error("missing_company_identity");
}

export function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; message?: string } | null;
  return err?.code === "23505" || /duplicate (key|company_key|idempotency_key|payment_number)/i.test(String(err?.message || ""));
}

export class PartnerPilotEngine {
  constructor(private store: PartnerStore, private allowSandbox = false) {}

  async validateCheckoutReferral(params: {
    rawPartnerCode: unknown;
    buyerUser?: { id: string; email?: string | null } | null;
    buyerStripeCustomerId?: string | null;
    plan?: "plus" | "professional" | "business";
  }): Promise<{ partnerId: string; partnerCode: string } | null> {
    const code = normalizePartnerCode(params.rawPartnerCode);
    if (!code) return null;
    const partner = await this.store.findPartnerByCode(code);
    if (!partner || partner.status !== "active") {
      await this.store.logAudit({
        eventType: "checkout_referral_rejected",
        partnerId: partner?.id || null,
        details: { code, reason: partner ? "partner_not_active" : "partner_not_found" },
      });
      return null;
    }
    // White-Label empfehlen nur Stufe 3 oder von Hand freigeschaltete Partner; das App-Abo (Plus) immer.
    if (params.plan !== "plus" && !canReferWhiteLabel({ confirmedCustomersCount: partner.confirmedCustomersCount, adminUnlocked: partner.whitelabelUnlocked === true })) {
      await this.store.logAudit({
        eventType: "checkout_referral_rejected",
        partnerId: partner.id,
        details: { code, reason: "whitelabel_locked", confirmedCustomers: partner.confirmedCustomersCount },
      });
      return null;
    }
    if (
      params.buyerUser &&
      isSelfReferral({
        partnerUserId: partner.userId,
        partnerEmail: partner.contactEmail,
        partnerStripeCustomerId: partner.stripeCustomerId,
        customerUserId: params.buyerUser.id,
        customerEmail: params.buyerUser.email,
        customerStripeCustomerId: params.buyerStripeCustomerId,
      })
    ) {
      await this.store.logAudit({
        eventType: "checkout_referral_rejected",
        partnerId: partner.id,
        details: { code, reason: "self_referral" },
      });
      return null;
    }
    if (
      params.plan !== "plus" &&
      params.buyerUser &&
      (await this.store.hasExistingWhiteLabelHistory({
        userId: params.buyerUser.id,
        email: params.buyerUser.email,
        stripeCustomerId: params.buyerStripeCustomerId,
      }))
    ) {
      await this.store.logAudit({
        eventType: "checkout_referral_rejected",
        partnerId: partner.id,
        details: { code, reason: "existing_customer" },
      });
      return null;
    }
    return { partnerId: partner.id, partnerCode: partner.partnerCode };
  }

  private async ensureReferral(params: {
    partnerCodeRaw: unknown;
    stripeSubscriptionId: string;
    stripeCustomerId: string;
    checkoutSessionId?: string | null;
    customerUserId?: string | null;
    customerEmail?: string | null;
    companyTaxId?: string | null;
    companyLabel?: string | null;
    plan: "plus" | "professional" | "business";
    currency: string;
    interval?: "month" | "year" | "once";
    livemode: boolean;
    stripeEventId: string;
    ignoreLicensesCreatedAfter?: string | null;
    campaign?: string | null;
    countsForTier?: boolean;
  }): Promise<{ referral: ReferralRecord | null; reason?: string }> {
    const existingBySub = await this.store.findReferralBySubscription(params.stripeSubscriptionId);
    const incomingCode = normalizePartnerCode(params.partnerCodeRaw);

    if (existingBySub) {
      if (incomingCode && incomingCode !== existingBySub.partnerCode) {
        await this.store.logAudit({
          eventType: "competing_referral_rejected",
          partnerId: existingBySub.partnerId,
          referralId: existingBySub.id,
          stripeEventId: params.stripeEventId,
          details: { existingCode: existingBySub.partnerCode, competingCode: incomingCode, subscriptionId: params.stripeSubscriptionId },
        });
      }
      return { referral: existingBySub };
    }

    if (!incomingCode) return { referral: null, reason: "no_referral" };

    if (!params.livemode && !this.allowSandbox) {
      await this.store.logAudit({
        eventType: "referral_rejected_test_mode",
        stripeEventId: params.stripeEventId,
        details: { code: incomingCode, subscriptionId: params.stripeSubscriptionId },
      });
      return { referral: null, reason: "test_purchase" };
    }

    const partner = await this.store.findPartnerByCode(incomingCode);
    if (!partner || partner.status !== "active") {
      await this.store.logAudit({
        eventType: "referral_rejected_partner_inactive",
        partnerId: partner?.id || null,
        stripeEventId: params.stripeEventId,
        details: { code: incomingCode, subscriptionId: params.stripeSubscriptionId },
      });
      return { referral: null, reason: "partner_not_active" };
    }
    // Gleiche Sperre wie an der Kasse (falls die Empfehlung erst über Stripe-Daten ankommt).
    if (params.plan !== "plus" && !canReferWhiteLabel({ confirmedCustomersCount: partner.confirmedCustomersCount, adminUnlocked: partner.whitelabelUnlocked === true })) {
      await this.store.logAudit({
        eventType: "referral_rejected_whitelabel_locked",
        partnerId: partner.id,
        stripeEventId: params.stripeEventId,
        details: { code: incomingCode, subscriptionId: params.stripeSubscriptionId, confirmedCustomers: partner.confirmedCustomersCount },
      });
      return { referral: null, reason: "whitelabel_locked" };
    }

    const companyKey = await deriveCompanyKey({
      stripeCustomerId: params.stripeCustomerId,
      taxId: params.companyTaxId,
      email: params.customerEmail,
    });

    // Pro Firma zählt genau eine gültige Empfehlung — keine stillen Überschreibungen!
    const existingByCompany =
      (await this.store.findReferralByCompanyKey(companyKey)) ||
      (await this.store.findReferralByStripeCustomer(params.stripeCustomerId));
    // Gleiche Bestellung, nur durch einen gleichzeitigen zweiten Webhook schon angelegt: das ist keine konkurrierende Empfehlung.
    if (existingByCompany && existingByCompany.stripeSubscriptionId === params.stripeSubscriptionId) {
      return { referral: existingByCompany };
    }
    if (existingByCompany) {
      await this.store.logAudit({
        eventType: "competing_referral_rejected",
        partnerId: partner.id,
        referralId: existingByCompany.id,
        stripeEventId: params.stripeEventId,
        details: {
          existingPartnerId: existingByCompany.partnerId,
          existingCode: existingByCompany.partnerCode,
          competingCode: partner.partnerCode,
          companyKey,
        },
      });
      return { referral: null, reason: "competing_referral" };
    }

    if (
      isSelfReferral({
        partnerUserId: partner.userId,
        partnerEmail: partner.contactEmail,
        partnerStripeCustomerId: partner.stripeCustomerId,
        customerUserId: params.customerUserId,
        customerEmail: params.customerEmail,
        customerStripeCustomerId: params.stripeCustomerId,
      })
    ) {
      await this.store.logAudit({
        eventType: "self_referral_rejected",
        partnerId: partner.id,
        stripeEventId: params.stripeEventId,
        details: { code: partner.partnerCode, subscriptionId: params.stripeSubscriptionId },
      });
      return { referral: null, reason: "self_referral" };
    }

    const existingCustomer = params.plan === "plus" ? false : await this.store.hasExistingWhiteLabelHistory({
      stripeCustomerId: params.stripeCustomerId,
      userId: params.customerUserId,
      email: params.customerEmail,
      excludeSubscriptionId: params.stripeSubscriptionId,
      ignoreLicensesCreatedAfter: params.ignoreLicensesCreatedAfter || null,
    });
    if (existingCustomer) {
      await this.store.logAudit({
        eventType: "existing_customer_rejected",
        partnerId: partner.id,
        stripeEventId: params.stripeEventId,
        details: { code: partner.partnerCode, subscriptionId: params.stripeSubscriptionId },
      });
      return { referral: null, reason: "existing_customer" };
    }

    const normEmail = normalizeEmail(params.customerEmail);
    const emailHash = await sha256Hex(normEmail || params.stripeCustomerId);
    const cur = String(params.currency || "EUR").toUpperCase();
    let referral: ReferralRecord;
    try {
      referral = await this.store.createReferral({
        partnerId: partner.id,
        partnerCode: partner.partnerCode,
        companyKey,
        stripeCustomerId: params.stripeCustomerId,
        stripeSubscriptionId: params.stripeSubscriptionId,
        checkoutSessionId: params.checkoutSessionId || null,
        customerUserId: params.customerUserId || null,
        customerEmailHash: emailHash,
        companyLabel: params.companyLabel || params.stripeCustomerId,
        plan: params.plan,
        currency: PARTNER_POLICY.allowedCurrencies.includes(cur) ? cur : "EUR",
        billingInterval: params.interval === "year" ? "year" : params.interval === "once" ? "once" : "month",
        isTest: !params.livemode,
        licenseId: null,
        licenseConfirmed: false,
        licenseConfirmedAt: null,
        paymentConfirmed: false,
        firstPaidAt: null,
        reviewEligibleAt: null,
        status: "pending_review",
        confirmedCustomerRank: null,
        lockedRateBps: null,
        confirmedAt: null,
        paidMonthsCounted: 0,
        campaign: normalizeCampaign(params.campaign),
        countsForTier: params.countsForTier !== false,
      });
    } catch (e) {
      // Checkout-Abschluss und bezahlte Rechnung treffen fast gleichzeitig ein: Wer zuerst speichert, gewinnt, der zweite liest dessen Zeile.
      if (!isUniqueViolation(e)) throw e;
      const winner =
        (await this.store.findReferralBySubscription(params.stripeSubscriptionId)) ||
        (await this.store.findReferralByCompanyKey(companyKey)) ||
        (await this.store.findReferralByStripeCustomer(params.stripeCustomerId));
      if (!winner) throw e;
      if (winner.stripeSubscriptionId !== params.stripeSubscriptionId) {
        await this.store.logAudit({
          eventType: "competing_referral_rejected",
          partnerId: partner.id,
          referralId: winner.id,
          stripeEventId: params.stripeEventId,
          details: { existingCode: winner.partnerCode, competingCode: partner.partnerCode, companyKey, race: true },
        });
        return { referral: null, reason: "competing_referral" };
      }
      return { referral: winner };
    }

    await this.store.logAudit({
      eventType: "referral_attributed",
      partnerId: partner.id,
      referralId: referral.id,
      stripeEventId: params.stripeEventId,
      details: { plan: params.plan, currency: referral.currency, isTest: referral.isTest, interval: referral.billingInterval || "month" },
    });

    return { referral };
  }

  /**
   * Bestätigt die Lizenzfreischaltung getrennt von der Zahlung (z. B. nach sync_whitelabel_stripe).
   */
  async confirmLicenseActivation(params: {
    partnerCodeRaw: unknown;
    stripeSubscriptionId: string;
    stripeCustomerId: string;
    licenseId: string | null;
    licenseActive: boolean;
    checkoutSessionId?: string | null;
    customerUserId?: string | null;
    customerEmail?: string | null;
    companyTaxId?: string | null;
    companyLabel?: string | null;
    plan: "plus" | "professional" | "business";
    currency: string;
    interval?: "month" | "year" | "once";
    livemode: boolean;
    stripeEventId: string;
    campaign?: string | null;
    countsForTier?: boolean;
    nowIso?: string;
  }): Promise<{ confirmed: boolean; referralId: string | null; reason?: string }> {
    const ensured = await this.ensureReferral(params);
    if (!ensured.referral) return { confirmed: false, referralId: null, reason: ensured.reason };
    const ref = ensured.referral;
    const nowIso = params.nowIso || new Date().toISOString();
    const patch: Partial<ReferralRecord> = {};
    if (params.licenseId && !ref.licenseId) patch.licenseId = params.licenseId;
    if (params.customerUserId && !ref.customerUserId) patch.customerUserId = params.customerUserId;
    if (params.licenseActive && !ref.licenseConfirmed) {
      patch.licenseConfirmed = true;
      patch.licenseConfirmedAt = nowIso;
    }
    if (Object.keys(patch).length > 0) {
      await this.store.updateReferral(ref.id, patch);
      if (patch.licenseConfirmed) {
        await this.store.logAudit({
          eventType: "license_confirmed",
          partnerId: ref.partnerId,
          referralId: ref.id,
          stripeEventId: params.stripeEventId,
          details: { licenseId: params.licenseId },
        });
      }
    }
    return { confirmed: params.licenseActive || ref.licenseConfirmed, referralId: ref.id };
  }

  /**
   * Verarbeitet eine bezahlte Stripe-Rechnung (invoice.paid):
   * - Genau 1 Buchung je Rechnung/Ereignis auch bei Wiederholung
   * - Maximal die ersten 3 tatsächlich bezahlten Abrechnungsmonate
   * - Berechnung auf Nettoerlös nach Rabatten, ohne Umsatzsteuer, in kleinsten Währungseinheiten
   */
  async recordInvoicePaid(params: {
    stripeEventId: string;
    livemode: boolean;
    partnerCodeRaw: unknown;
    stripeSubscriptionId: string;
    stripeCustomerId: string;
    customerUserId?: string | null;
    customerEmail?: string | null;
    companyTaxId?: string | null;
    companyLabel?: string | null;
    plan: "plus" | "professional" | "business";
    interval?: "month" | "year" | "once";
    invoice: {
      id: string;
      status: string;
      currency: string;
      amount_paid: number;
      tax?: number | null;
      total_taxes?: Array<{ amount: number }> | null;
      charge?: string | null;
      created?: number;
    };
    paidAtIso?: string;
    ignoreLicensesCreatedAfter?: string | null;
    campaign?: string | null;
    onceNote?: string | null; // Vermerk der Einmalbuchung (z. B. Arbeitsbuch); Standard "Einmalpaket"
    countsForTier?: boolean; // false: Arbeitsbuch/Report, nur Provision, keine Stufenpunkte
    payment?: { provider: "stripe" | "crypto" | "wise"; ref?: string | null; fxAsset?: string | null; fxRateEur?: number | null };
  }, attempt = 0): Promise<{ booked: boolean; duplicate?: boolean; reason?: string; entry?: LedgerEntryRecord }> {
    const currency = String(params.invoice.currency || "").toUpperCase();
    if (!PARTNER_POLICY.allowedCurrencies.includes(currency)) {
      return { booked: false, reason: "unsupported_currency" };
    }

    const netInfo = extractInvoiceNetMinor(params.invoice);
    if (!netInfo.eligible) {
      await this.store.logAudit({
        eventType: "invoice_skipped_unpaid",
        stripeEventId: params.stripeEventId,
        details: { invoiceId: params.invoice.id, reason: netInfo.reason },
      });
      return { booked: false, reason: netInfo.reason || "invoice_not_paid" };
    }

    const interval: "month" | "year" | "once" = params.interval === "year" ? "year" : params.interval === "once" ? "once" : "month";
    const idempotencyKey = `inv:${params.invoice.id}:commission`;
    const dup = (await this.store.findLedgerByIdempotencyKey(idempotencyKey)) ||
      (await this.store.findInvoiceCommissionEntry(params.invoice.id));
    if (dup) return { booked: false, duplicate: true, reason: "duplicate_invoice", entry: dup };

    const ensured = await this.ensureReferral({
      partnerCodeRaw: params.partnerCodeRaw,
      stripeSubscriptionId: params.stripeSubscriptionId,
      stripeCustomerId: params.stripeCustomerId,
      customerUserId: params.customerUserId,
      customerEmail: params.customerEmail,
      companyTaxId: params.companyTaxId,
      companyLabel: params.companyLabel,
      plan: params.plan,
      currency,
      interval,
      livemode: params.livemode,
      stripeEventId: params.stripeEventId,
      ignoreLicensesCreatedAfter: params.ignoreLicensesCreatedAfter || null,
      campaign: params.campaign || null,
      countsForTier: params.countsForTier,
    });
    if (!ensured.referral) return { booked: false, reason: ensured.reason };
    const ref = ensured.referral;

    if (ref.status.startsWith("disqualified_")) {
      await this.store.logAudit({
        eventType: "invoice_skipped_disqualified_referral",
        partnerId: ref.partnerId,
        referralId: ref.id,
        stripeEventId: params.stripeEventId,
        details: { invoiceId: params.invoice.id, referralStatus: ref.status },
      });
      return { booked: false, reason: ref.status };
    }

    const partner = await this.store.findPartnerById(ref.partnerId);
    if (!partner) return { booked: false, reason: "partner_not_found" };
    // Zahlungsnummer je Laufzeit aus den vorhandenen Buchungen (nicht aus einem Zähler, der bei gleichzeitigen Rechnungen veralten kann).
    const lifetime = partner.lifetimeCommission === true;
    const earlier = (await this.store.findLedgerEntriesByReferral(ref.id)).filter(
      (e) => e.entryType === "invoice_commission" && (e.billingInterval || "month") === interval,
    );
    const nextMonthIndex = earlier.reduce((m, e) => Math.max(m, e.billingMonthIndex || 0), 0) + 1;
    if (!isEligiblePayment({ interval, paymentNumber: nextMonthIndex, lifetime })) {
      await this.store.logAudit({
        eventType: "invoice_skipped_month_cap",
        partnerId: ref.partnerId,
        referralId: ref.id,
        stripeEventId: params.stripeEventId,
        details: { invoiceId: params.invoice.id, paymentNumber: nextMonthIndex, interval, maxPayments: PARTNER_POLICY.maxPaidPayments[interval] },
      });
      return { booked: false, reason: "billing_month_cap_reached" };
    }

    const paidAtIso =
      params.paidAtIso ||
      (params.invoice.created ? new Date(params.invoice.created * 1000).toISOString() : new Date().toISOString());
    const paidAtMs = Date.parse(paidAtIso);

    const tiers = await this.store.getTiers();
    const unlockCfg = this.store.getPartnerReferralUnlockConfig
      ? await this.store.getPartnerReferralUnlockConfig()
      : PARTNER_REFERRAL_UNLOCK;
    const recruited =
      unlockCfg.enabled && this.store.countRecruitedPartnerProgress
        ? await this.store.countRecruitedPartnerProgress(partner.id, unlockCfg.recruitedPartnerMinConfirmedCustomers)
        : { total: 0, qualified: 0 };

    // Ist der Abschluss bereits bestätigt, gilt dauerhaft sein festgeschriebener Satz (nie rückwirkend geändert).
    // Während der 30-Tage-Prüffrist wird der voraussichtliche effektive Satz (Staffel oder Option-B-Freischaltung) vorgemerkt.
    const rateBps =
      ref.status === "confirmed" && ref.lockedRateBps
        ? ref.lockedRateBps
        : effectiveTierForPartnerDeal({
            customerRank: ref.countsForTier === false ? Math.max(1, partner.confirmedCustomersCount) : partner.confirmedCustomersCount + 1,
            qualifiedRecruitedPartners: recruited.qualified,
            tiers,
            unlockPolicy: unlockCfg,
          }).rateBps;

    const commissionMinor = calculateCommissionMinor(commissionBasisMinor(netInfo.netMinor, interval), rateBps);
    if (commissionMinor <= 0) return { booked: false, reason: "zero_commission" };

    const entryStatus: "pending" | "approved" = ref.status === "confirmed" ? "approved" : "pending";
    let entry: LedgerEntryRecord;
    try {
      entry = await this.store.insertLedgerEntry({
      partnerId: ref.partnerId,
      referralId: ref.id,
      entryType: "invoice_commission",
      idempotencyKey,
      stripeEventId: params.stripeEventId,
      stripeInvoiceId: params.invoice.id,
      stripeChargeId: params.invoice.charge || null,
      stripeRefundId: null,
      stripeDisputeId: null,
      billingMonthIndex: nextMonthIndex,
      billingInterval: interval,
      lifetime: lifetime && !isEligiblePayment({ interval, paymentNumber: nextMonthIndex, lifetime: false }),
      currency,
      grossMinor: netInfo.grossMinor,
      taxMinor: netInfo.taxMinor,
      netMinor: netInfo.netMinor,
      rateBps,
      commissionMinor,
      status: entryStatus,
      sourceEntryId: null,
      payoutId: null,
      isTest: !params.livemode,
      paymentProvider: params.payment?.provider || "stripe",
      paymentRef: params.payment?.ref || null,
      fxAsset: params.payment?.fxAsset || null,
      fxRateEur: params.payment?.fxRateEur ?? null,
      note: lifetime && !isEligiblePayment({ interval, paymentNumber: nextMonthIndex, lifetime: false })
        ? `Zahlung ${nextMonthIndex} (lebenslang)`
        : interval === "once"
        ? params.onceNote || "Einmalpaket"
        : interval === "year"
        ? `Jahreszahlung ${nextMonthIndex}/${PARTNER_POLICY.maxPaidPayments.year}`
        : `Monat ${nextMonthIndex}/${PARTNER_POLICY.maxPaidPayments.month}`,
      approvedAt: entryStatus === "approved" ? paidAtIso : null,
      paidAt: null,
    });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      // Gleichzeitige Wiederholung derselben Rechnung: die zuerst gespeicherte Buchung gilt.
      const dupAfter = (await this.store.findLedgerByIdempotencyKey(idempotencyKey)) || (await this.store.findInvoiceCommissionEntry(params.invoice.id));
      if (dupAfter) return { booked: false, duplicate: true, reason: "duplicate_invoice", entry: dupAfter };
      // Zwei verschiedene Rechnungen wollten dieselbe Zahlungsnummer: neu zählen.
      if (attempt < 2) return this.recordInvoicePaid(params, attempt + 1);
      throw e;
    }

    const refPatch: Partial<ReferralRecord> = {
      paidMonthsCounted: Math.max(ref.paidMonthsCounted, 0) + 1,
    };
    if (!ref.paymentConfirmed) {
      refPatch.paymentConfirmed = true;
      refPatch.firstPaidAt = paidAtIso;
      refPatch.reviewEligibleAt = new Date(reviewEligibleAt(paidAtMs, PARTNER_POLICY.reviewHoldDays)).toISOString();
    }
    await this.store.updateReferral(ref.id, refPatch);

    await this.store.logAudit({
      eventType: "invoice_commission_booked",
      partnerId: ref.partnerId,
      referralId: ref.id,
      stripeEventId: params.stripeEventId,
      details: {
        invoiceId: params.invoice.id,
        monthIndex: nextMonthIndex,
        currency,
        grossMinor: netInfo.grossMinor,
        taxMinor: netInfo.taxMinor,
        netMinor: netInfo.netMinor,
        rateBps,
        commissionMinor,
        status: entryStatus,
      },
    });

    return { booked: true, entry };
  }

  /**
   * Verrechnet Teil-/Vollerstattungen und Chargebacks über nachvollziehbare negative Korrekturbuchungen.
   * Vollständige Erstattungen/Streitfälle während der 30-Tage-Prüffrist disqualifizieren den Neukunden.
   */
  async recordRefundOrChargeback(params: {
    stripeEventId: string;
    livemode: boolean;
    kind: "refund" | "chargeback";
    stripeInvoiceId: string;
    stripeChargeId?: string | null;
    stripeRefundId?: string | null;
    stripeDisputeId?: string | null;
    refundDeltaGrossMinor: number;
    reasonNote?: string;
    nowIso?: string;
  }): Promise<{ adjusted: boolean; duplicate?: boolean; reason?: string; entry?: LedgerEntryRecord }> {
    const source = await this.store.findInvoiceCommissionEntry(params.stripeInvoiceId);
    if (!source) return { adjusted: false, reason: "source_entry_not_found" };

    const refKey =
      params.kind === "chargeback"
        ? `disp:${params.stripeDisputeId || params.stripeEventId}:adj`
        : `ref:${params.stripeRefundId || params.stripeEventId}:adj`;
    const dup = await this.store.findLedgerByIdempotencyKey(refKey);
    if (dup) return { adjusted: false, duplicate: true, reason: "duplicate_adjustment", entry: dup };

    const existingAdjs = await this.store.findAdjustmentsForSourceEntry(source.id);
    const alreadyRefundedGrossMinor = existingAdjs.reduce((s, e) => s + Math.abs(e.grossMinor), 0);
    const alreadyAdjustedCommissionMinor = existingAdjs.reduce((s, e) => s + e.commissionMinor, 0);

    const calc = calculateRefundAdjustmentMinor({
      originalGrossMinor: source.grossMinor,
      originalNetMinor: source.netMinor,
      originalCommissionMinor: source.commissionMinor,
      alreadyRefundedGrossMinor,
      refundDeltaGrossMinor: params.refundDeltaGrossMinor,
      rateBps: source.rateBps,
      alreadyAdjustedCommissionMinor,
    });

    if (calc.adjustmentMinor >= 0) return { adjusted: false, reason: "no_remaining_commission" };

    const nowIso = params.nowIso || new Date().toISOString();
    const referral = await this.store.findReferralBySubscription(
      (await this.store.findLedgerEntriesByReferral(source.referralId)) ? "" : "",
    );
    void referral;

    // Korrekturbuchung hat Status 'approved', wenn die Ursprungsbuchung bereits freigegeben/ausgezahlt ist (Verrechnung mit Guthaben),
    // sonst 'pending' bzw. 'reversed' bei Disqualifikation während der Prüffrist.
    const adjStatus: "pending" | "approved" = source.status === "pending" ? "pending" : "approved";
    const netDeltaMinor = -Math.max(
      0,
      Math.round((source.netMinor * Math.min(source.grossMinor - alreadyRefundedGrossMinor, params.refundDeltaGrossMinor)) / source.grossMinor),
    );

    const entry = await this.store.insertLedgerEntry({
      partnerId: source.partnerId,
      referralId: source.referralId,
      entryType: params.kind === "chargeback" ? "chargeback_adjustment" : "refund_adjustment",
      idempotencyKey: refKey,
      stripeEventId: params.stripeEventId,
      stripeInvoiceId: source.stripeInvoiceId,
      stripeChargeId: params.stripeChargeId || source.stripeChargeId,
      stripeRefundId: params.stripeRefundId || null,
      stripeDisputeId: params.stripeDisputeId || null,
      billingMonthIndex: source.billingMonthIndex,
      billingInterval: source.billingInterval || "month",
      lifetime: source.lifetime === true,
      currency: source.currency,
      grossMinor: -Math.min(source.grossMinor - alreadyRefundedGrossMinor, params.refundDeltaGrossMinor),
      taxMinor: 0,
      netMinor: netDeltaMinor,
      rateBps: source.rateBps,
      commissionMinor: calc.adjustmentMinor,
      status: adjStatus,
      sourceEntryId: source.id,
      payoutId: null,
      isTest: source.isTest || !params.livemode,
      paymentProvider: source.paymentProvider || "stripe",
      paymentRef: source.paymentRef || null,
      fxAsset: source.fxAsset || null,
      fxRateEur: source.fxRateEur ?? null,
      note:
        params.reasonNote ||
        (params.kind === "chargeback"
          ? "Korrekturbuchung Chargeback/Streitfall"
          : calc.isFullReversal
          ? "Korrekturbuchung Vollerstattung"
          : "Korrekturbuchung Teilerstattung"),
      approvedAt: adjStatus === "approved" ? nowIso : null,
      paidAt: null,
    });

    // Bei Vollerstattung oder Streitfall während noch offener 30-Tage-Prüffrist: Neukunde disqualifizieren & vorgemerkte Einträge stornieren.
    if (calc.isFullReversal || params.kind === "chargeback") {
      const entries = await this.store.findLedgerEntriesByReferral(source.referralId);
      const pendingOriginals = entries.filter((e) => e.status === "pending");
      if (source.status === "pending") {
        await this.store.updateReferral(source.referralId, {
          status: params.kind === "chargeback" ? "disqualified_dispute" : "disqualified_refund",
        });
        for (const pe of pendingOriginals) {
          await this.store.updateLedgerEntry(pe.id, { status: "reversed" });
        }
        await this.store.updateLedgerEntry(entry.id, { status: "reversed" });
      }
    }

    await this.store.logAudit({
      eventType: params.kind === "chargeback" ? "chargeback_adjustment_booked" : "refund_adjustment_booked",
      partnerId: source.partnerId,
      referralId: source.referralId,
      stripeEventId: params.stripeEventId,
      details: {
        sourceEntryId: source.id,
        adjustmentMinor: calc.adjustmentMinor,
        isFullReversal: calc.isFullReversal,
      },
    });

    return { adjusted: true, entry };
  }

  /**
   * Wird bei nachträglicher Kontoerstellung/Lizenzübernahme (Gastkauf → Konto) aufgerufen:
   * Verknüpft customer_user_id und sperrt nachträglich, falls sich eine Selbstempfehlung herausstellt.
   */
  async linkClaimedAccount(params: {
    stripeSubscriptionId: string;
    userId: string;
    email?: string | null;
  }): Promise<{ linked: boolean; disqualifiedSelfReferral: boolean }> {
    const ref = await this.store.findReferralBySubscription(params.stripeSubscriptionId);
    if (!ref) return { linked: false, disqualifiedSelfReferral: false };
    const partner = await this.store.findPartnerById(ref.partnerId);
    if (!partner) return { linked: false, disqualifiedSelfReferral: false };

    const selfRef = isSelfReferral({
      partnerUserId: partner.userId,
      partnerEmail: partner.contactEmail,
      partnerStripeCustomerId: partner.stripeCustomerId,
      customerUserId: params.userId,
      customerEmail: params.email,
      customerStripeCustomerId: ref.stripeCustomerId,
    });

    if (selfRef) {
      await this.store.updateReferral(ref.id, {
        customerUserId: params.userId,
        status: "disqualified_self_referral",
      });
      const entries = await this.store.findLedgerEntriesByReferral(ref.id);
      for (const e of entries) {
        if (e.status === "pending" || e.status === "approved") {
          await this.store.updateLedgerEntry(e.id, { status: "reversed" });
        }
      }
      await this.store.logAudit({
        eventType: "post_claim_self_referral_disqualified",
        partnerId: ref.partnerId,
        referralId: ref.id,
        actorUserId: params.userId,
        details: { subscriptionId: params.stripeSubscriptionId },
      });
      return { linked: true, disqualifiedSelfReferral: true };
    }

    if (!ref.customerUserId) {
      await this.store.updateReferral(ref.id, { customerUserId: params.userId });
    }
    return { linked: true, disqualifiedSelfReferral: false };
  }

  async confirmDue(nowIso = new Date().toISOString()): Promise<number> {
    return await this.store.confirmDueReferrals(nowIso, this.allowSandbox);
  }
}

export function summarizeBalancesByCurrency(entries: LedgerEntryRecord[], payouts: PayoutRecord[]) {
  const byCur: Record<string, { currency: string; pendingMinor: number; approvedMinor: number; paidMinor: number }> = {};
  const ensure = (cur: string) => {
    if (!byCur[cur]) byCur[cur] = { currency: cur, pendingMinor: 0, approvedMinor: 0, paidMinor: 0 };
    return byCur[cur];
  };
  for (const e of entries) {
    if (e.status === "reversed") continue;
    const b = ensure(e.currency);
    if (e.status === "pending") b.pendingMinor += e.commissionMinor;
    else if (e.status === "approved") b.approvedMinor += e.commissionMinor;
    else if (e.status === "paid") b.paidMinor += e.commissionMinor;
  }
  for (const p of payouts) ensure(p.currency);
  return Object.values(byCur).sort((a, b) => a.currency.localeCompare(b.currency));
}

export function buildPartnerPortalPayload(params: {
  partner: PartnerRecord;
  tiers: typeof PARTNER_TIERS;
  referrals: ReferralRecord[];
  entries: LedgerEntryRecord[];
  payouts: PayoutRecord[];
  recruitedPartnersTotal?: number;
  qualifiedRecruitedPartners?: number;
  unlockPolicy?: PartnerReferralUnlockConfig;
  site?: string;
}) {
  const unlockPolicy = params.unlockPolicy || PARTNER_REFERRAL_UNLOCK;
  const progress = partnerTierProgress(params.partner.confirmedCustomersCount, params.tiers, {
    qualifiedRecruitedPartners: params.qualifiedRecruitedPartners || 0,
    recruitedPartnersTotal: params.recruitedPartnersTotal || 0,
    unlockPolicy,
  });
  const balances = summarizeBalancesByCurrency(params.entries, params.payouts);
  const refIndex = new Map<string, string>();
  params.referrals.forEach((r, idx) => refIndex.set(r.id, `WL-${String(idx + 1).padStart(3, "0")}`));

  // Strikt datensparsam: keinerlei fremde Kundendaten (keine E-Mails, Firmennamen, Domains oder Stripe-Kunden-IDs).
  const ledger = params.entries.map((e) => ({
    id: e.id,
    createdAt: e.createdAt,
    dealRef: refIndex.get(e.referralId) || "WL-REF",
    entryType: e.entryType,
    billingMonthIndex: e.billingMonthIndex,
    billingInterval: e.billingInterval || "month",
    lifetime: e.lifetime === true,
    currency: e.currency,
    netMinor: e.netMinor,
    rateBps: e.rateBps,
    commissionMinor: e.commissionMinor,
    status: e.status,
    note: e.note,
  }));

  return {
    partner: {
      partnerCode: params.partner.partnerCode,
      displayName: params.partner.displayName,
      status: params.partner.status,
      lifetimeCommission: params.partner.lifetimeCommission === true,
      stage: partnerStageNumber(params.partner.confirmedCustomersCount, params.tiers as never),
      whitelabelAllowed: canReferWhiteLabel({ confirmedCustomersCount: params.partner.confirmedCustomersCount, adminUnlocked: params.partner.whitelabelUnlocked === true }),
      whitelabelUnlocked: params.partner.whitelabelUnlocked === true,
      appLinks: {
        de: partnerAppLink(params.partner.partnerCode, "de", params.site),
        en: partnerAppLink(params.partner.partnerCode, "en", params.site),
      },
      termsAcceptedAt: params.partner.termsAcceptedAt,
      termsVersion: params.partner.termsVersion || null,
      demoLinks: {
        de: partnerDemoLink(params.partner.partnerCode, "de", params.site),
        en: partnerDemoLink(params.partner.partnerCode, "en", params.site),
      },
    },
    policy: {
      reviewHoldDays: PARTNER_POLICY.reviewHoldDays,
      maxPaidBillingMonths: PARTNER_POLICY.maxPaidBillingMonths,
      maxPaidPayments: PARTNER_POLICY.maxPaidPayments,
      yearlyCommissionBasisMonths: PARTNER_POLICY.yearlyCommissionBasisMonths,
      termsVersion: PARTNER_POLICY.termsVersion,
      tiers: params.tiers,
      partnerReferralUnlock: unlockPolicy,
    },
    progress,
    counts: {
      confirmedCustomers: params.partner.confirmedCustomersCount,
      pendingReview: params.referrals.filter((r) => r.status === "pending_review").length,
      referrals: params.referrals.length,
      disqualified: params.referrals.filter((r) => r.status.startsWith("disqualified_")).length,
    },
    // Übersicht je Empfehlung ohne Kundendaten: Kennung, Tarif, Laufzeit, Stand, verdiente Provision.
    deals: params.referrals.map((r) => {
      const own = params.entries.filter((e) => e.referralId === r.id && e.status !== "reversed");
      const sums = own.reduce((acc, e) => {
        if (e.status === "paid") acc.paidMinor += e.commissionMinor;
        else if (e.status === "approved") acc.approvedMinor += e.commissionMinor;
        else if (e.status === "pending") acc.pendingMinor += e.commissionMinor;
        return acc;
      }, { paidMinor: 0, approvedMinor: 0, pendingMinor: 0 });
      return {
        dealRef: refIndex.get(r.id) || "WL-REF",
        plan: r.plan,
        interval: r.billingInterval || "month",
        currency: r.currency,
        status: r.status,
        confirmedAt: r.confirmedAt,
        reviewEligibleAt: r.reviewEligibleAt,
        ...sums,
      };
    }),
    balances,
    ledger,
    payouts: params.payouts.map((p) => ({
      id: p.id,
      periodMonth: p.periodMonth,
      currency: p.currency,
      totalMinor: p.totalMinor,
      entryCount: p.entryCount,
      status: p.status,
      paymentReference: p.paymentReference,
      paidAt: p.paidAt,
    })),
  };
}
