// Postgres-Adapter für den B2B-White-Label-Partnerpiloten (nutzt parametrisierte Queries über billing.ts sql()).
import { PARTNER_REFERRAL_UNLOCK, PARTNER_TIERS } from "../../../whitelabel-partner-policy.mjs";
import { sql } from "./billing.ts";
import type {
  LedgerEntryRecord,
  PartnerRecord,
  PartnerReferralUnlockConfig,
  PartnerStore,
  PayoutRecord,
  ReferralRecord,
} from "./whitelabel-partner.ts";

function iso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function mapPartner(r: Record<string, unknown>): PartnerRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    partnerCode: String(r.partner_code),
    displayName: String(r.display_name),
    contactEmail: String(r.contact_email),
    stripeCustomerId: r.stripe_customer_id ? String(r.stripe_customer_id) : null,
    status: r.status as PartnerRecord["status"],
    confirmedCustomersCount: Number(r.confirmed_customers_count) || 0,
    referredByPartnerId: r.referred_by_partner_id ? String(r.referred_by_partner_id) : null,
    termsAcceptedAt: iso(r.terms_accepted_at),
    termsVersion: r.terms_version ? String(r.terms_version) : null,
    lifetimeCommission: r.lifetime_commission === true,
    whitelabelUnlocked: r.whitelabel_unlocked === true,
  };
}

function mapReferral(r: Record<string, unknown>): ReferralRecord {
  return {
    id: String(r.id),
    partnerId: String(r.partner_id),
    partnerCode: String(r.partner_code),
    companyKey: String(r.company_key),
    stripeCustomerId: String(r.stripe_customer_id),
    stripeSubscriptionId: String(r.stripe_subscription_id),
    checkoutSessionId: r.checkout_session_id ? String(r.checkout_session_id) : null,
    customerUserId: r.customer_user_id ? String(r.customer_user_id) : null,
    customerEmailHash: String(r.customer_email_hash),
    companyLabel: r.company_label ? String(r.company_label) : null,
    plan: r.plan as "professional" | "business",
    currency: String(r.currency),
    isTest: Boolean(r.is_test),
    licenseId: r.license_id ? String(r.license_id) : null,
    licenseConfirmed: Boolean(r.license_confirmed),
    licenseConfirmedAt: iso(r.license_confirmed_at),
    paymentConfirmed: Boolean(r.payment_confirmed),
    firstPaidAt: iso(r.first_paid_at),
    reviewEligibleAt: iso(r.review_eligible_at),
    status: r.status as ReferralRecord["status"],
    confirmedCustomerRank: r.confirmed_customer_rank == null ? null : Number(r.confirmed_customer_rank),
    lockedRateBps: r.locked_rate_bps == null ? null : Number(r.locked_rate_bps),
    confirmedAt: iso(r.confirmed_at),
    paidMonthsCounted: Number(r.paid_months_counted) || 0,
    billingInterval: r.billing_interval === "year" ? "year" : r.billing_interval === "once" ? "once" : "month",
    countsForTier: r.counts_for_tier !== false,
    campaign: r.campaign ? String(r.campaign) : null,
    createdAt: iso(r.created_at) || new Date().toISOString(),
  };
}

function mapLedger(r: Record<string, unknown>): LedgerEntryRecord {
  return {
    id: String(r.id),
    partnerId: String(r.partner_id),
    referralId: String(r.referral_id),
    entryType: r.entry_type as LedgerEntryRecord["entryType"],
    idempotencyKey: String(r.idempotency_key),
    stripeEventId: String(r.stripe_event_id),
    stripeInvoiceId: r.stripe_invoice_id ? String(r.stripe_invoice_id) : null,
    stripeChargeId: r.stripe_charge_id ? String(r.stripe_charge_id) : null,
    stripeRefundId: r.stripe_refund_id ? String(r.stripe_refund_id) : null,
    stripeDisputeId: r.stripe_dispute_id ? String(r.stripe_dispute_id) : null,
    billingMonthIndex: r.billing_month_index == null ? null : Number(r.billing_month_index),
    billingInterval: r.billing_interval === "year" ? "year" : r.billing_interval === "once" ? "once" : "month",
    lifetime: r.lifetime === true,
    currency: String(r.currency),
    grossMinor: Number(r.gross_minor) || 0,
    taxMinor: Number(r.tax_minor) || 0,
    netMinor: Number(r.net_minor) || 0,
    rateBps: Number(r.rate_bps) || 0,
    commissionMinor: Number(r.commission_minor) || 0,
    status: r.status as LedgerEntryRecord["status"],
    sourceEntryId: r.source_entry_id ? String(r.source_entry_id) : null,
    payoutId: r.payout_id ? String(r.payout_id) : null,
    isTest: Boolean(r.is_test),
    note: r.note ? String(r.note) : null,
    paymentProvider: r.payment_provider === "crypto" ? "crypto" : r.payment_provider === "wise" ? "wise" : "stripe",
    paymentRef: r.payment_ref ? String(r.payment_ref) : null,
    fxAsset: r.fx_asset ? String(r.fx_asset) : null,
    fxRateEur: r.fx_rate_eur == null ? null : Number(r.fx_rate_eur),
    createdAt: iso(r.created_at) || new Date().toISOString(),
    approvedAt: iso(r.approved_at),
    paidAt: iso(r.paid_at),
  };
}

function mapPayout(r: Record<string, unknown>): PayoutRecord {
  return {
    id: String(r.id),
    partnerId: String(r.partner_id),
    periodMonth: String(r.period_month),
    currency: String(r.currency),
    totalMinor: Number(r.total_minor) || 0,
    entryCount: Number(r.entry_count) || 0,
    status: r.status as PayoutRecord["status"],
    paymentReference: String(r.payment_reference),
    note: r.note ? String(r.note) : null,
    recordedBy: String(r.recorded_by),
    isTest: Boolean(r.is_test),
    paidAt: iso(r.paid_at) || new Date().toISOString(),
  };
}

export function pgPartnerStore(): PartnerStore {
  const db = sql();
  return {
    async isPilotEnabled() {
      const rows = await db`select pilot_enabled from billing.whitelabel_partner_config where id = 'default' limit 1`;
      return rows[0]?.pilot_enabled === true;
    },
    async getTiers() {
      const rows = await db`select tiers from billing.whitelabel_partner_config where id = 'default' limit 1`;
      return (rows[0]?.tiers as typeof PARTNER_TIERS) || PARTNER_TIERS;
    },
    async getPartnerReferralUnlockConfig() {
      const rows = await db`select partner_referral_unlock from billing.whitelabel_partner_config where id = 'default' limit 1`;
      const cfg = rows[0]?.partner_referral_unlock as Partial<PartnerReferralUnlockConfig> | undefined;
      if (!cfg) return PARTNER_REFERRAL_UNLOCK;
      return {
        enabled: cfg.enabled !== false,
        unlockRateBps: Number(cfg.unlockRateBps) || PARTNER_REFERRAL_UNLOCK.unlockRateBps,
        minRecruitedQualifiedPartners: Number(cfg.minRecruitedQualifiedPartners) || PARTNER_REFERRAL_UNLOCK.minRecruitedQualifiedPartners,
        recruitedPartnerMinConfirmedCustomers: Number(cfg.recruitedPartnerMinConfirmedCustomers) || PARTNER_REFERRAL_UNLOCK.recruitedPartnerMinConfirmedCustomers,
      };
    },
    async countRecruitedPartnerProgress(partnerId, minConfirmedCustomers) {
      const rows = await db`
        select
          count(*)::integer as total,
          count(*) filter (where status = 'active' and confirmed_customers_count >= ${minConfirmedCustomers})::integer as qualified
        from billing.whitelabel_partners
        where referred_by_partner_id = ${partnerId}::uuid
          and status <> 'revoked'
      `;
      return {
        total: Number(rows[0]?.total) || 0,
        qualified: Number(rows[0]?.qualified) || 0,
      };
    },
    async findPartnerByCode(code) {
      const rows = await db`
        select p.*, c.stripe_customer_id
        from billing.whitelabel_partners p
        left join billing.customers c on c.user_id = p.user_id
        where p.partner_code = ${code}
        limit 1
      `;
      return rows[0] ? mapPartner(rows[0] as Record<string, unknown>) : null;
    },
    async findPartnerById(id) {
      const rows = await db`
        select p.*, c.stripe_customer_id
        from billing.whitelabel_partners p
        left join billing.customers c on c.user_id = p.user_id
        where p.id = ${id}::uuid
        limit 1
      `;
      return rows[0] ? mapPartner(rows[0] as Record<string, unknown>) : null;
    },
    async hasExistingWhiteLabelHistory({ stripeCustomerId, userId, email, excludeSubscriptionId, ignoreLicensesCreatedAfter }) {
      const mail = email ? email.trim().toLowerCase() : null;
      const rows = await db`
        select 1 from billing.whitelabel_licenses
        where (${excludeSubscriptionId || null}::text is null or provider_reference <> ${excludeSubscriptionId || ""})
          and (${ignoreLicensesCreatedAfter || null}::timestamptz is null or created_at < ${ignoreLicensesCreatedAfter || null}::timestamptz)
          and (
            (${stripeCustomerId || null}::text is not null and stripe_customer_id = ${stripeCustomerId || ""})
            or (${userId || null}::uuid is not null and user_id = ${userId || null}::uuid)
            or (${mail}::text is not null and lower(claim_email) = ${mail || ""})
          )
        limit 1
      `;
      return rows.length > 0;
    },
    async findReferralBySubscription(subscriptionId) {
      const rows = await db`select * from billing.whitelabel_partner_referrals where stripe_subscription_id = ${subscriptionId} limit 1`;
      return rows[0] ? mapReferral(rows[0] as Record<string, unknown>) : null;
    },
    async findReferralByCompanyKey(companyKey) {
      const rows = await db`select * from billing.whitelabel_partner_referrals where company_key = ${companyKey} limit 1`;
      return rows[0] ? mapReferral(rows[0] as Record<string, unknown>) : null;
    },
    async findReferralByStripeCustomer(stripeCustomerId) {
      const rows = await db`select * from billing.whitelabel_partner_referrals where stripe_customer_id = ${stripeCustomerId} limit 1`;
      return rows[0] ? mapReferral(rows[0] as Record<string, unknown>) : null;
    },
    async createReferral(input) {
      const rows = await db`
        insert into billing.whitelabel_partner_referrals (
          partner_id, partner_code, company_key, stripe_customer_id, stripe_subscription_id,
          checkout_session_id, customer_user_id, customer_email_hash, company_label,
          plan, currency, is_test, license_id, license_confirmed, license_confirmed_at,
          payment_confirmed, first_paid_at, review_eligible_at, status,
          confirmed_customer_rank, locked_rate_bps, confirmed_at, paid_months_counted, billing_interval, campaign, counts_for_tier
        ) values (
          ${input.partnerId}::uuid, ${input.partnerCode}, ${input.companyKey}, ${input.stripeCustomerId}, ${input.stripeSubscriptionId},
          ${input.checkoutSessionId}, ${input.customerUserId}::uuid, ${input.customerEmailHash}, ${input.companyLabel},
          ${input.plan}, ${input.currency}, ${input.isTest}, ${input.licenseId}::uuid, ${input.licenseConfirmed}, ${input.licenseConfirmedAt},
          ${input.paymentConfirmed}, ${input.firstPaidAt}, ${input.reviewEligibleAt}, ${input.status},
          ${input.confirmedCustomerRank}, ${input.lockedRateBps}, ${input.confirmedAt}, ${input.paidMonthsCounted}, ${input.billingInterval === "year" ? "year" : input.billingInterval === "once" ? "once" : "month"}, ${input.campaign ?? null}, ${input.countsForTier !== false}
        ) returning *
      `;
      return mapReferral(rows[0] as Record<string, unknown>);
    },
    async updateReferral(id, patch) {
      const rows = await db`
        update billing.whitelabel_partner_referrals set
          license_id = coalesce(${patch.licenseId ?? null}::uuid, license_id),
          customer_user_id = coalesce(${patch.customerUserId ?? null}::uuid, customer_user_id),
          license_confirmed = coalesce(${patch.licenseConfirmed ?? null}::boolean, license_confirmed),
          license_confirmed_at = coalesce(${patch.licenseConfirmedAt ?? null}::timestamptz, license_confirmed_at),
          payment_confirmed = coalesce(${patch.paymentConfirmed ?? null}::boolean, payment_confirmed),
          first_paid_at = coalesce(${patch.firstPaidAt ?? null}::timestamptz, first_paid_at),
          review_eligible_at = coalesce(${patch.reviewEligibleAt ?? null}::timestamptz, review_eligible_at),
          status = coalesce(${patch.status ?? null}::text, status),
          paid_months_counted = coalesce(${patch.paidMonthsCounted ?? null}::integer, paid_months_counted),
          updated_at = now()
        where id = ${id}::uuid
        returning *
      `;
      return mapReferral(rows[0] as Record<string, unknown>);
    },
    async findLedgerByIdempotencyKey(key) {
      const rows = await db`select * from billing.whitelabel_partner_ledger where idempotency_key = ${key} limit 1`;
      return rows[0] ? mapLedger(rows[0] as Record<string, unknown>) : null;
    },
    async findInvoiceCommissionEntry(stripeInvoiceId) {
      const rows = await db`select * from billing.whitelabel_partner_ledger where stripe_invoice_id = ${stripeInvoiceId} and entry_type = 'invoice_commission' limit 1`;
      return rows[0] ? mapLedger(rows[0] as Record<string, unknown>) : null;
    },
    async findLedgerEntriesByReferral(referralId) {
      const rows = await db`select * from billing.whitelabel_partner_ledger where referral_id = ${referralId}::uuid order by created_at asc`;
      return rows.map((r) => mapLedger(r as Record<string, unknown>));
    },
    async findAdjustmentsForSourceEntry(sourceEntryId) {
      const rows = await db`select * from billing.whitelabel_partner_ledger where source_entry_id = ${sourceEntryId}::uuid order by created_at asc`;
      return rows.map((r) => mapLedger(r as Record<string, unknown>));
    },
    async insertLedgerEntry(input) {
      const rows = await db`
        insert into billing.whitelabel_partner_ledger (
          partner_id, referral_id, entry_type, idempotency_key, stripe_event_id,
          stripe_invoice_id, stripe_charge_id, stripe_refund_id, stripe_dispute_id,
          billing_month_index, billing_interval, lifetime, currency, gross_minor, tax_minor, net_minor,
          rate_bps, commission_minor, status, source_entry_id, payout_id,
          is_test, note, approved_at, paid_at, payment_provider, payment_ref, fx_asset, fx_rate_eur
        ) values (
          ${input.partnerId}::uuid, ${input.referralId}::uuid, ${input.entryType}, ${input.idempotencyKey}, ${input.stripeEventId},
          ${input.stripeInvoiceId}, ${input.stripeChargeId}, ${input.stripeRefundId}, ${input.stripeDisputeId},
          ${input.billingMonthIndex}, ${input.billingInterval === "year" ? "year" : input.billingInterval === "once" ? "once" : "month"}, ${input.lifetime === true}, ${input.currency}, ${input.grossMinor}, ${input.taxMinor}, ${input.netMinor},
          ${input.rateBps}, ${input.commissionMinor}, ${input.status}, ${input.sourceEntryId}::uuid, ${input.payoutId}::uuid,
          ${input.isTest}, ${input.note}, ${input.approvedAt}, ${input.paidAt},
          ${input.paymentProvider === "crypto" ? "crypto" : input.paymentProvider === "wise" ? "wise" : "stripe"}, ${input.paymentRef ?? null}, ${input.fxAsset ?? null}, ${input.fxRateEur ?? null}
        ) returning *
      `;
      return mapLedger(rows[0] as Record<string, unknown>);
    },
    async updateLedgerEntry(id, patch) {
      await db`
        update billing.whitelabel_partner_ledger set
          status = coalesce(${patch.status ?? null}::text, status),
          approved_at = coalesce(${patch.approvedAt ?? null}::timestamptz, approved_at),
          paid_at = coalesce(${patch.paidAt ?? null}::timestamptz, paid_at)
        where id = ${id}::uuid
      `;
    },
    async confirmDueReferrals(nowIso, includeTest) {
      const rows = await db`select billing.confirm_due_partner_referrals(${nowIso}::timestamptz, ${includeTest}) as n`;
      return Number(rows[0]?.n) || 0;
    },
    async recordManualPayout(input) {
      const rows = await db`
        select billing.record_partner_manual_payout(
          ${input.partnerId}::uuid,
          ${input.periodMonth},
          ${input.currency},
          ${input.paymentReference},
          ${input.note || null},
          ${input.recordedBy}::uuid,
          ${input.includeTest}
        ) as id
      `;
      const pid = String(rows[0].id);
      const saved = await db`select * from billing.whitelabel_partner_payouts where id = ${pid}::uuid limit 1`;
      return mapPayout(saved[0] as Record<string, unknown>);
    },
    async logAudit(entry) {
      await db`
        insert into billing.whitelabel_partner_audit_log (
          event_type, partner_id, referral_id, stripe_event_id, actor_user_id, details
        ) values (
          ${entry.eventType},
          ${entry.partnerId ?? null}::uuid,
          ${entry.referralId ?? null}::uuid,
          ${entry.stripeEventId ?? null},
          ${entry.actorUserId ?? null}::uuid,
          ${db.json((entry.details || {}) as never)}
        )
      `;
    },
  };
}

export { mapLedger, mapPartner, mapPayout, mapReferral };
