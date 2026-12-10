// Partner-Endpunkt für den einladungsbasierten B2B-White-Label-Partnerpiloten.
// Streng hinter Feature-Flag WHITELABEL_PARTNER_PILOT_ENABLED=1 und strikter Mandantentrennung (user_id = eingeloggter Partner).
// Gibt keinerlei fremde Kundendaten (keine E-Mails, Firmennamen, Domains oder Stripe-IDs) zurück.
import { HttpError, SITE, handle, json, rateLimit, readJson, sql, userFrom } from "../_shared/billing.ts";
import {
  buildPartnerPortalPayload,
  isPartnerPilotActive,
  isPartnerSandboxAllowed,
} from "../_shared/whitelabel-partner.ts";
import { mapLedger, mapPartner, mapPayout, mapReferral, pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

Deno.serve(handle(async (req) => {
  if (!["GET", "POST"].includes(req.method)) throw new HttpError(405, "method_not_allowed");
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) throw new HttpError(503, "partner_pilot_not_enabled");

  const user = await userFrom(req);
  if (!user || !user.email_confirmed_at) throw new HttpError(401, "login_required");
  await rateLimit(req, "whitelabel_partner", 60, 600, user.id);

  const db = sql();
  const partnerRows = await db`
    select p.*, c.stripe_customer_id
    from billing.whitelabel_partners p
    left join billing.customers c on c.user_id = p.user_id
    where p.user_id = ${user.id}::uuid
    limit 1
  `;
  if (!partnerRows[0]) throw new HttpError(403, "not_a_partner");
  let partner = mapPartner(partnerRows[0] as Record<string, unknown>);
  if (partner.status === "revoked") throw new HttpError(403, "partner_revoked");

  if (req.method === "POST") {
    const body = await readJson(req);
    if (body.action === "accept_terms") {
      if (partner.status !== "invited" && partner.status !== "active") {
        throw new HttpError(409, "partner_not_eligible");
      }
      const rawVer = typeof body.terms_version === "string" ? body.terms_version.trim() : "";
      const termsVersion = /^[0-9]{4}-[0-9]{2}(?:-[a-z0-9]+)?$/i.test(rawVer) ? rawVer : "2026-12";
      const updated = await db`
        update billing.whitelabel_partners
        set terms_accepted_at = coalesce(terms_accepted_at, now()),
            terms_version = coalesce(terms_version, ${termsVersion}),
            status = case when status = 'invited' then 'active' else status end,
            updated_at = now()
        where id = ${partner.id}::uuid
        returning *
      `;
      partner = mapPartner(updated[0] as Record<string, unknown>);
      await db`
        insert into billing.whitelabel_partner_audit_log (event_type, partner_id, actor_user_id, details)
        values ('partner_terms_accepted', ${partner.id}::uuid, ${user.id}::uuid, ${JSON.stringify({ termsVersion })}::jsonb)
      `;
    } else {
      throw new HttpError(400, "invalid_action");
    }
  }

  const includeTest = isPartnerSandboxAllowed();
  const tiers = await store.getTiers();
  const unlockPolicy = store.getPartnerReferralUnlockConfig
    ? await store.getPartnerReferralUnlockConfig()
    : undefined;
  const recruited =
    unlockPolicy && store.countRecruitedPartnerProgress
      ? await store.countRecruitedPartnerProgress(partner.id, unlockPolicy.recruitedPartnerMinConfirmedCustomers)
      : { total: 0, qualified: 0 };

  const refRows = await db`
    select * from billing.whitelabel_partner_referrals
    where partner_id = ${partner.id}::uuid
      and (${includeTest} or is_test = false)
    order by created_at asc
  `;
  const ledgerRows = await db`
    select * from billing.whitelabel_partner_ledger
    where partner_id = ${partner.id}::uuid
      and (${includeTest} or is_test = false)
    order by created_at desc
    limit 200
  `;
  const payoutRows = await db`
    select * from billing.whitelabel_partner_payouts
    where partner_id = ${partner.id}::uuid
      and (${includeTest} or is_test = false)
    order by paid_at desc
    limit 60
  `;

  const payload = buildPartnerPortalPayload({
    partner,
    tiers,
    referrals: refRows.map((r) => mapReferral(r as Record<string, unknown>)),
    entries: ledgerRows.map((r) => mapLedger(r as Record<string, unknown>)),
    payouts: payoutRows.map((r) => mapPayout(r as Record<string, unknown>)),
    recruitedPartnersTotal: recruited.total,
    qualifiedRecruitedPartners: recruited.qualified,
    unlockPolicy,
    site: SITE,
  });

  return json(req, payload);
}));
