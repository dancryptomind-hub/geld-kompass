// Postausgang für Partner-Nachrichten (Provision freigegeben, Abrechnung, Auszahlung). Nur mit Cron-Secret.
import { sql, admin } from "../_shared/billing.ts";
import { parseEmailSender, sendTransactionalEmail } from "../_shared/whitelabel-email.ts";
import { partnerMail, type PartnerMailTemplate } from "../_shared/partner-docs.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  const cron = Deno.env.get("WHITELABEL_EMAIL_CRON_SECRET") || "";
  if (!cron || req.headers.get("x-cron-secret") !== cron) return new Response("unauthorized", { status: 401 });
  const brevoKey = Deno.env.get("BREVO_API_KEY") || "", resendKey = Deno.env.get("RESEND_API_KEY") || "", from = Deno.env.get("WHITELABEL_EMAIL_FROM") || "";
  if ((!brevoKey && !resendKey) || !parseEmailSender(from)) return new Response("not_configured", { status: 503 });
  const rows = await sql()`select o.id,o.event_key,o.template,o.payload,p.display_name,p.contact_email,pr.lang from billing.whitelabel_partner_outbox o
    join billing.whitelabel_partners p on p.id=o.partner_id left join billing.whitelabel_partner_profiles pr on pr.partner_id=p.id
    where o.sent_at is null and o.attempts<5 order by o.created_at limit 20`;
  let sent = 0, failed = 0;
  for (const r of rows) {
    const pl = r.payload as Record<string, unknown>;
    const c = partnerMail(r.template as PartnerMailTemplate, r.lang === "en" ? "en" : "de", { name: String(r.display_name || "Partner"), currency: String(pl.currency || "EUR"), total_minor: Number(pl.total_minor) || 0,
      count: Number(pl.count) || 1, statement_number: String(pl.statement_number || ""), period_month: pl.period_month ? String(pl.period_month) : undefined });
    const res = await sendTransactionalEmail({ brevoKey, resendKey, from, to: String(r.contact_email), subject: c.subject, text: c.text, eventKey: String(r.event_key) });
    if (res.sent) { await sql()`update billing.whitelabel_partner_outbox set sent_at=now(),attempts=attempts+1,last_error=null where id=${r.id as string}::uuid`; sent++; }
    else { await sql()`update billing.whitelabel_partner_outbox set attempts=attempts+1,last_error=${res.error || "send_failed"} where id=${r.id as string}::uuid`; failed++; }
  }
  void admin;
  return Response.json({ claimed: rows.length, sent, failed });
});
