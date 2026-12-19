// Öffentliche Partner-Bewerbung (Formular auf der Partner-Seite). Ohne Anmeldung, ohne Dienst von Dritten für den Spam-Schutz:
// verstecktes Feld (Honeypot), Zeitfalle, Ratenbegrenzung je Absender und eine offene Bewerbung je E-Mail-Adresse.
// Bots bekommen dieselbe Erfolgsantwort wie Menschen, es wird aber nichts gespeichert. Mailfehler dürfen die Bewerbung nie verlieren.
import { handle, json, rateLimit, readJson, sql } from "../_shared/billing.ts";
import { parseEmailSender, sendTransactionalEmail } from "../_shared/whitelabel-email.ts";
import { applicantMail, notifyMail, validateApplication } from "../_shared/partner-application.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") return json(req, { ok: false }, 405);
  await rateLimit(req, "partner_apply", 6, 3600);
  const body = await readJson(req).catch(() => ({} as Record<string, unknown>));
  const v = validateApplication(body);
  if (!v.ok) {
    if (v.silent) return json(req, { ok: true });
    return json(req, { ok: false, error: v.error }, 400);
  }
  const a = v.value;
  let id: string | null = null;
  try {
    const r = await sql()`insert into billing.whitelabel_partner_applications(name,email,country,lang,ui_lang,channels,social_links,website,pitch,consent_at)
      values(${a.name},${a.email},${a.country},${a.lang},${a.ui_lang},${a.channels},${a.social_links},${a.website},${a.pitch},now()) returning id`;
    id = String(r[0].id);
  } catch (e) {
    // Es gibt schon eine offene Bewerbung mit dieser Adresse: gleiche Antwort wie bei Erfolg, keine zweite Zeile, keine zweite Mail.
    if (String((e as Error).message).includes("whitelabel_partner_applications_open_email_idx")) return json(req, { ok: true });
    throw e;
  }
  const brevoKey = Deno.env.get("BREVO_API_KEY") || "", resendKey = Deno.env.get("RESEND_API_KEY") || "", from = Deno.env.get("WHITELABEL_EMAIL_FROM") || "";
  if ((brevoKey || resendKey) && parseEmailSender(from)) {
    const mailLang = a.lang === "de" ? "de" : a.lang === "en" ? "en" : "en";
    const c = applicantMail("received", mailLang, a.name);
    const n = notifyMail(a, id);
    const to = Deno.env.get("PARTNER_APPLICATION_NOTIFY_TO") || "kontakt@geld-kompass.com";
    const results = await Promise.all([
      sendTransactionalEmail({ brevoKey, resendKey, from, to: a.email, subject: c.subject, text: c.text, eventKey: `partner_app:${id}:applicant` }),
      sendTransactionalEmail({ brevoKey, resendKey, from, to, subject: n.subject, text: n.text, eventKey: `partner_app:${id}:notify` }),
    ]);
    for (const r of results) if (!r.sent) console.error("partner_apply_mail_failed", id, r.error);
  } else console.error("partner_apply_mail_not_configured", id);
  return json(req, { ok: true });
}));
