// Partner-Abrechnung (Partnerseite): Stammdaten, eigene Abrechnungen, PDF. Nur der eingeloggte Partner sieht seine eigenen Daten.
import { HttpError, handle, json, rateLimit, readJson, sql, userFrom } from "../_shared/billing.ts";
import { isPartnerPilotActive } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";
import { validateProfile } from "../_shared/partner-profile.ts";
import { statementPdf } from "../_shared/partner-docs.ts";
import { b64, toDoc } from "../_shared/partner-statements.ts";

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
    return json(req, { profile: r[0] || null, min_payout_minor: Number(cfg[0]?.min_payout_minor) || 2500 });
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
  throw new HttpError(400, "invalid_action");
}));
