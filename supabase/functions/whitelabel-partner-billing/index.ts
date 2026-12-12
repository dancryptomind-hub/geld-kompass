// Partner-Abrechnung (Partnerseite): Stammdaten, eigene Abrechnungen, PDF. Nur der eingeloggte Partner sieht seine eigenen Daten.
import { HttpError, SITE, handle, json, rateLimit, readJson, sql, userFrom } from "../_shared/billing.ts";
import { isPartnerPilotActive } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";
import { validateProfile } from "../_shared/partner-profile.ts";
import { payoutRoute, canReferWhiteLabel, normalizeCampaign, partnerCampaignLink } from "../../../whitelabel-partner-policy.mjs";
import { statementPdf } from "../_shared/partner-docs.ts";
import { b64, toDoc } from "../_shared/partner-statements.ts";
import { ConnectError, connectActive, createOnboardingLink, createRecipientAccount, refreshConnect, stripeV2Fetch } from "../_shared/partner-connect.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  if (!await isPartnerPilotActive(pgPartnerStore())) throw new HttpError(503, "partner_pilot_not_enabled");
  const user = await userFrom(req);
  if (!user || !user.email_confirmed_at) throw new HttpError(401, "login_required");
  await rateLimit(req, "whitelabel_partner_billing", 60, 600, user.id);
  const db = sql();
  const prow = await db`select id,status from billing.whitelabel_partners where user_id=${user.id}::uuid limit 1`;
  if (!prow[0]) throw new HttpError(403, "not_a_partner");
  if (prow[0].status === "revoked") throw new HttpError(403, "partner_revoked");
  const partnerId = String(prow[0].id);
  const body = await readJson(req);
  const action = String(body.action || "");

  if (action === "get_profile") {
    const r = await db`select kind,legal_name,company_name,street,postal_code,city,country,tax_id,vat_registered,lang,updated_at from billing.whitelabel_partner_profiles where partner_id=${partnerId}::uuid`;
    const cfg = await db`select min_payout_minor from billing.whitelabel_partner_config where id='default'`;
    return json(req, { profile: r[0] || null, min_payout_minor: Number(cfg[0]?.min_payout_minor) || 2500, payout_route: r[0] ? payoutRoute(String(r[0].country)) : null });
  }
  if (action === "save_profile") {
    const v = validateProfile(body);
    if (!v.ok) throw new HttpError(400, v.error);
    const p = v.value;
    await db`insert into billing.whitelabel_partner_profiles(partner_id,kind,legal_name,company_name,street,postal_code,city,country,tax_id,vat_registered,lang)
      values(${partnerId}::uuid,${p.kind},${p.legal_name},${p.company_name},${p.street},${p.postal_code},${p.city},${p.country},${p.tax_id},${p.vat_registered},${p.lang})
      on conflict(partner_id) do update set kind=excluded.kind,legal_name=excluded.legal_name,company_name=excluded.company_name,street=excluded.street,postal_code=excluded.postal_code,
        city=excluded.city,country=excluded.country,tax_id=excluded.tax_id,vat_registered=excluded.vat_registered,lang=excluded.lang,confirmed_at=now(),updated_at=now()`;
    await db`insert into billing.whitelabel_partner_audit_log(event_type,partner_id,actor_user_id,details) values('partner_profile_saved',${partnerId}::uuid,${user.id}::uuid,${JSON.stringify({ kind: p.kind, country: p.country })}::jsonb)`;
    return json(req, { ok: true });
  }
  if (action === "list_statements") {
    const rows = await db`select id,statement_number,period_month,currency,total_minor,entry_count,carryover_in_minor,status,payout_status,payout_method,issued_at,paid_at,is_test
      from billing.whitelabel_partner_statements where partner_id=${partnerId}::uuid order by issued_at desc limit 100`;
    return json(req, { statements: rows });
  }
  if (action === "statement_pdf") {
    const id = String(body.statement_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "invalid_statement_id");
    const r = await db`select * from billing.whitelabel_partner_statements where id=${id}::uuid and partner_id=${partnerId}::uuid`;
    if (!r[0]) throw new HttpError(404, "statement_not_found");
    const doc = toDoc(r[0] as Record<string, unknown>);
    return json(req, { filename: `${doc.statement_number}.pdf`, pdf_base64: b64(await statementPdf(doc)) });
  }
  if (action === "list_links") {
    const pr = await db`select partner_code, confirmed_customers_count, whitelabel_unlocked from billing.whitelabel_partners where id=${partnerId}::uuid`;
    const code = String(pr[0].partner_code);
    const wl = canReferWhiteLabel({ confirmedCustomersCount: Number(pr[0].confirmed_customers_count) || 0, adminUnlocked: pr[0].whitelabel_unlocked === true });
    const links = await db`select id,campaign,label,product,created_at from billing.whitelabel_partner_links where partner_id=${partnerId}::uuid and archived_at is null order by created_at`;
    const clicks = await db`select campaign, sum(clicks)::int as total, coalesce(sum(clicks) filter (where day >= (now() at time zone 'UTC')::date - 29),0)::int as last30
      from billing.whitelabel_partner_clicks where partner_id=${partnerId}::uuid group by campaign`;
    const sales = await db`select coalesce(r.campaign,'') as campaign, count(*)::int as customers,
        coalesce((select sum(l.commission_minor) from billing.whitelabel_partner_ledger l where l.referral_id = any(array_agg(r.id)) and l.status in ('pending','approved','paid') and l.currency='EUR'),0)::int as commission_eur
      from billing.whitelabel_partner_referrals r where r.partner_id=${partnerId}::uuid and r.status not like 'disqualified_%' group by coalesce(r.campaign,'')`;
    const cm = new Map(clicks.map((c) => [String(c.campaign), c])), sm = new Map(sales.map((c) => [String(c.campaign), c]));
    const row = (campaign: string, label: string, product: string, id: string | null) => ({
      id, campaign, label, product, link: partnerCampaignLink(code, product, campaign || null, "de", SITE), link_en: partnerCampaignLink(code, product, campaign || null, "en", SITE),
      clicks_total: Number(cm.get(campaign)?.total) || 0, clicks_30d: Number(cm.get(campaign)?.last30) || 0, customers: Number(sm.get(campaign)?.customers) || 0, commission_eur_minor: Number(sm.get(campaign)?.commission_eur) || 0,
    });
    return json(req, { whitelabel_allowed: wl, base: row("", "", "plus", null), links: links.map((l) => row(String(l.campaign), String(l.label), String(l.product), String(l.id))) });
  }
  if (action === "create_link") {
    const campaign = normalizeCampaign(body.campaign), label = String(body.label || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80) || (campaign || "");
    const product = body.product === "whitelabel" ? "whitelabel" : "plus";
    if (!campaign) throw new HttpError(400, "invalid_campaign");
    if (product === "whitelabel") {
      const pr = await db`select confirmed_customers_count, whitelabel_unlocked from billing.whitelabel_partners where id=${partnerId}::uuid`;
      if (!canReferWhiteLabel({ confirmedCustomersCount: Number(pr[0].confirmed_customers_count) || 0, adminUnlocked: pr[0].whitelabel_unlocked === true })) throw new HttpError(403, "whitelabel_locked");
    }
    const n = await db`select count(*)::int as n from billing.whitelabel_partner_links where partner_id=${partnerId}::uuid and archived_at is null`;
    if (Number(n[0].n) >= 20) throw new HttpError(409, "link_limit_reached");
    try {
      await db`insert into billing.whitelabel_partner_links(partner_id,campaign,label,product) values(${partnerId}::uuid,${campaign},${label},${product})`;
    } catch (e) {
      if (String((e as Error).message).includes("duplicate key")) throw new HttpError(409, "campaign_exists");
      throw e;
    }
    return json(req, { ok: true });
  }
  if (action === "archive_link") {
    const id = String(body.link_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "invalid_link_id");
    await db`update billing.whitelabel_partner_links set archived_at=now() where id=${id}::uuid and partner_id=${partnerId}::uuid`;
    return json(req, { ok: true });
  }
  if (action === "connect_status" || action === "connect_onboard") {
    if (!await connectActive()) return json(req, { enabled: false });
    if (action === "connect_status") {
      let rd = null;
      if (body.refresh === true) rd = await refreshConnect(partnerId).catch(() => null);
      const r = await db`select stripe_account_id,transfers_active,payouts_active,requirements_due from billing.whitelabel_partner_connect where partner_id=${partnerId}::uuid`;
      const c = r[0];
      return json(req, { enabled: true, state: !c ? "none" : (rd ? rd.ready : (c.transfers_active && c.payouts_active && !c.requirements_due)) ? "ready" : "onboarding" });
    }
    const prof = await db`select kind,legal_name,company_name,country,lang from billing.whitelabel_partner_profiles where partner_id=${partnerId}::uuid`;
    if (!prof[0]) throw new HttpError(409, "profile_missing");
    if (payoutRoute(String(prof[0].country)) !== "connect") throw new HttpError(409, "country_not_supported");
    try {
      let row = (await db`select stripe_account_id from billing.whitelabel_partner_connect where partner_id=${partnerId}::uuid`)[0];
      if (!row) {
        const pr = await db`select contact_email from billing.whitelabel_partners where id=${partnerId}::uuid`;
        const id = await createRecipientAccount(stripeV2Fetch, { email: String(pr[0].contact_email), name: String(prof[0].company_name || prof[0].legal_name), country: String(prof[0].country), kind: prof[0].kind === "company" ? "company" : "private", lang: prof[0].lang === "en" ? "en" : "de", partnerId });
        const live = !(Deno.env.get("STRIPE_SECRET_KEY") || "").startsWith("sk_test") && !(Deno.env.get("STRIPE_SECRET_KEY") || "").startsWith("rk_test");
        await db`insert into billing.whitelabel_partner_connect(partner_id,stripe_account_id,country,livemode) values(${partnerId}::uuid,${id},${String(prof[0].country)},${live}) on conflict (partner_id) do nothing`;
        row = (await db`select stripe_account_id from billing.whitelabel_partner_connect where partner_id=${partnerId}::uuid`)[0];
      }
      const url = await createOnboardingLink(stripeV2Fetch, String(row.stripe_account_id), prof[0].lang === "en" ? "en" : "de");
      return json(req, { enabled: true, url });
    } catch (e) {
      if (e instanceof ConnectError) throw new HttpError(502, e.code);
      throw e;
    }
  }
  throw new HttpError(400, "invalid_action");
}));
