// Admin-Endpunkt für den B2B-White-Label-Partnerpiloten.
// Streng hinter Feature-Flag WHITELABEL_PARTNER_PILOT_ENABLED=1 und serverseitiger Rollenprüfung (app_metadata.gk_admin === true).
// Keine automatischen Auszahlungen: monatliche Auszahlungen werden ausschließlich manuell erfasst und abgerechnet.
import {
  PARTNER_POLICY,
  normalizeEmail,
  normalizePartnerCode,
  partnerTierProgress,
} from "../../../whitelabel-partner-policy.mjs";
import { HttpError, handle, json, rateLimit, readJson, sql, userFrom } from "../_shared/billing.ts";
import {
  PartnerPilotEngine,
  isPartnerPilotEnabled,
  isPartnerSandboxAllowed,
  summarizeBalancesByCurrency,
} from "../_shared/whitelabel-partner.ts";
import { mapLedger, mapPartner, mapPayout, mapReferral, pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

Deno.serve(handle(async (req) => {
  if (!["GET", "POST"].includes(req.method)) throw new HttpError(405, "method_not_allowed");
  if (!isPartnerPilotEnabled()) throw new HttpError(503, "partner_pilot_not_enabled");

  const user = await userFrom(req);
  if (!user || !user.email_confirmed_at) throw new HttpError(401, "login_required");
  if (user.app_metadata?.gk_admin !== true) throw new HttpError(403, "admin_required");
  await rateLimit(req, "whitelabel_partner_admin", 60, 600, user.id);

  const db = sql();
  const includeTest = isPartnerSandboxAllowed();
  const store = pgPartnerStore();
  const engine = new PartnerPilotEngine(store, includeTest);

  if (req.method === "POST") {
    const body = await readJson(req);
    const action = String(body.action || "");

    if (action === "run_review_confirmation") {
      const confirmed = await engine.confirmDue(new Date().toISOString());
      await store.logAudit({
        eventType: "admin_ran_review_confirmation",
        actorUserId: user.id,
        details: { confirmedCount: confirmed },
      });
      return json(req, { ok: true, confirmed });
    }

    if (action === "record_manual_payout") {
      const partnerId = String(body.partner_id || "");
      const periodMonth = String(body.period_month || "");
      const currency = String(body.currency || "").toUpperCase();
      const paymentReference = String(body.payment_reference || "").trim();
      const note = typeof body.note === "string" ? body.note.slice(0, 300) : null;
      if (!/^[0-9a-f-]{36}$/i.test(partnerId)) throw new HttpError(400, "invalid_partner_id");
      if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(periodMonth)) throw new HttpError(400, "invalid_period_month");
      if (!PARTNER_POLICY.allowedCurrencies.includes(currency)) throw new HttpError(400, "invalid_currency");
      if (paymentReference.length < 3 || paymentReference.length > 140) throw new HttpError(400, "invalid_payment_reference");
      try {
        const payout = await store.recordManualPayout({
          partnerId,
          periodMonth,
          currency,
          paymentReference,
          note,
          recordedBy: user.id,
          includeTest,
        });
        return json(req, { ok: true, payout });
      } catch (e) {
        const msg = String((e as Error)?.message || "");
        if (msg.includes("no_approved_balance_to_payout")) throw new HttpError(409, "no_approved_balance_to_payout");
        if (msg.includes("duplicate key")) throw new HttpError(409, "duplicate_payout_reference");
        throw e;
      }
    }

    if (action === "invite_partner") {
      const email = normalizeEmail(body.email);
      const code = normalizePartnerCode(body.partner_code);
      const displayName = String(body.display_name || "").trim();
      if (!email) throw new HttpError(400, "invalid_email");
      if (!code) throw new HttpError(400, "invalid_partner_code");
      if (displayName.length < 2 || displayName.length > 120) throw new HttpError(400, "invalid_display_name");
      const users = await db`select id from auth.users where lower(email) = ${email} and email_confirmed_at is not null limit 1`;
      if (!users[0]) throw new HttpError(404, "confirmed_user_not_found");
      const targetUserId = String(users[0].id);
      if (targetUserId === user.id) throw new HttpError(409, "cannot_invite_admin_self");
      try {
        const inserted = await db`
          insert into billing.whitelabel_partners (user_id, partner_code, display_name, contact_email, status, invited_by)
          values (${targetUserId}::uuid, ${code}, ${displayName}, ${email}, 'invited', ${user.id}::uuid)
          returning *
        `;
        const partner = mapPartner(inserted[0] as Record<string, unknown>);
        await store.logAudit({
          eventType: "partner_invited",
          partnerId: partner.id,
          actorUserId: user.id,
          details: { partnerCode: code },
        });
        return json(req, { ok: true, partner });
      } catch (e) {
        if (String((e as Error)?.message || "").includes("duplicate key")) throw new HttpError(409, "partner_or_code_exists");
        throw e;
      }
    }

    if (action === "update_partner_status") {
      const partnerId = String(body.partner_id || "");
      const status = String(body.status || "");
      if (!/^[0-9a-f-]{36}$/i.test(partnerId)) throw new HttpError(400, "invalid_partner_id");
      if (!["invited", "active", "paused", "revoked"].includes(status)) throw new HttpError(400, "invalid_status");
      const updated = await db`
        update billing.whitelabel_partners set status = ${status}, updated_at = now()
        where id = ${partnerId}::uuid returning *
      `;
      if (!updated[0]) throw new HttpError(404, "partner_not_found");
      await store.logAudit({
        eventType: "partner_status_updated",
        partnerId,
        actorUserId: user.id,
        details: { status },
      });
      return json(req, { ok: true, partner: mapPartner(updated[0] as Record<string, unknown>) });
    }

    throw new HttpError(400, "invalid_action");
  }

  // GET: Vollständige Admin-Ansicht mit Prüfbelegen, Salden je Partner/Währung, Auszahlungen und Prüfprotokoll.
  const tiers = await store.getTiers();
  const partnerRows = await db`select * from billing.whitelabel_partners order by created_at desc`;
  const refRows = await db`
    select * from billing.whitelabel_partner_referrals
    where (${includeTest} or is_test = false)
    order by created_at desc
    limit 200
  `;
  const ledgerRows = await db`
    select * from billing.whitelabel_partner_ledger
    where (${includeTest} or is_test = false)
    order by created_at desc
    limit 300
  `;
  const payoutRows = await db`
    select * from billing.whitelabel_partner_payouts
    where (${includeTest} or is_test = false)
    order by paid_at desc
    limit 100
  `;
  const auditRows = await db`
    select id, event_type, partner_id, referral_id, stripe_event_id, details, created_at
    from billing.whitelabel_partner_audit_log
    order by created_at desc
    limit 80
  `;

  const partners = partnerRows.map((r) => mapPartner(r as Record<string, unknown>));
  const referrals = refRows.map((r) => mapReferral(r as Record<string, unknown>));
  const ledger = ledgerRows.map((r) => mapLedger(r as Record<string, unknown>));
  const payouts = payoutRows.map((r) => mapPayout(r as Record<string, unknown>));

  const partnerSummaries = partners.map((p) => {
    const pEntries = ledger.filter((e) => e.partnerId === p.id);
    const pPayouts = payouts.filter((po) => po.partnerId === p.id);
    return {
      id: p.id,
      partnerCode: p.partnerCode,
      displayName: p.displayName,
      contactEmail: p.contactEmail,
      status: p.status,
      confirmedCustomersCount: p.confirmedCustomersCount,
      termsAcceptedAt: p.termsAcceptedAt,
      progress: partnerTierProgress(p.confirmedCustomersCount, tiers),
      balances: summarizeBalancesByCurrency(pEntries, pPayouts),
    };
  });

  return json(req, {
    policy: {
      reviewHoldDays: PARTNER_POLICY.reviewHoldDays,
      maxPaidBillingMonths: PARTNER_POLICY.maxPaidBillingMonths,
      tiers,
    },
    partners: partnerSummaries,
    referrals,
    ledger,
    payouts,
    auditLog: auditRows.map((a) => ({
      id: String(a.id),
      eventType: String(a.event_type),
      partnerId: a.partner_id ? String(a.partner_id) : null,
      referralId: a.referral_id ? String(a.referral_id) : null,
      stripeEventId: a.stripe_event_id ? String(a.stripe_event_id) : null,
      details: a.details || {},
      createdAt: a.created_at instanceof Date ? a.created_at.toISOString() : String(a.created_at),
    })),
  });
}));
