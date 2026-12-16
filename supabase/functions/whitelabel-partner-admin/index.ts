// Admin-Endpunkt für den B2B-White-Label-Partnerpiloten.
// Streng hinter Feature-Flag WHITELABEL_PARTNER_PILOT_ENABLED=1 und serverseitiger Rollenprüfung (app_metadata.gk_admin === true).
// Keine automatischen Auszahlungen: monatliche Auszahlungen werden ausschließlich manuell erfasst und abgerechnet.
import {
  PARTNER_POLICY,
  PARTNER_REFERRAL_UNLOCK,
  isSelfReferral,
  normalizeEmail,
  normalizePartnerCode,
  partnerDemoLink,
  partnerTierProgress,
  partnerStageNumber,
  canReferWhiteLabel,
} from "../../../whitelabel-partner-policy.mjs";
import { HttpError, SITE, handle, json, rateLimit, readJson, sql, userFrom } from "../_shared/billing.ts";
import { partnerInviteEmail, sendTransactionalEmail } from "../_shared/whitelabel-email.ts";
import {
  PartnerPilotEngine,
  isPartnerPilotActive,
  isPartnerSandboxAllowed,
  summarizeBalancesByCurrency,
} from "../_shared/whitelabel-partner.ts";
import { statementPdf, monthSummaryPdf, statementsCsv } from "../_shared/partner-docs.ts";
import { b64, toDoc } from "../_shared/partner-statements.ts";
import { applicantMail, partnerCodeFromName } from "../_shared/partner-application.ts";
import { payoutRoute } from "../../../whitelabel-partner-policy.mjs";
import { ConnectError, connectActive, convertMinor, coverage, fxRate, payStatementViaConnect, stripeAvailableBalance } from "../_shared/partner-connect.ts";
import { mapLedger, mapPartner, mapPayout, mapReferral, pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

async function dispatchPartnerInviteMail(params: {
  partnerId: string;
  partnerCode: string;
  displayName: string;
  contactEmail: string;
  lang: "de" | "en";
  eventKey: string;
  actorUserId: string;
  store: ReturnType<typeof pgPartnerStore>;
}) {
  const demoLink = partnerDemoLink(params.partnerCode, params.lang, SITE);
  const content = partnerInviteEmail({
    lang: params.lang,
    displayName: params.displayName,
    partnerCode: params.partnerCode,
    demoLink,
    site: SITE,
  });
  const result = await sendTransactionalEmail({
    brevoKey: Deno.env.get("BREVO_API_KEY") || "",
    resendKey: Deno.env.get("RESEND_API_KEY") || "",
    from: Deno.env.get("WHITELABEL_EMAIL_FROM") || "",
    to: params.contactEmail,
    subject: content.subject,
    text: content.text,
    eventKey: params.eventKey,
  });
  await params.store.logAudit({
    eventType: result.sent ? "partner_invite_email_sent" : "partner_invite_email_failed",
    partnerId: params.partnerId,
    actorUserId: params.actorUserId,
    details: { lang: params.lang, provider: result.provider, error: result.error || null },
  });
  return result;
}

Deno.serve(handle(async (req) => {
  if (!["GET", "POST"].includes(req.method)) throw new HttpError(405, "method_not_allowed");
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) throw new HttpError(503, "partner_pilot_not_enabled");

  const user = await userFrom(req);
  if (!user || !user.email_confirmed_at) throw new HttpError(401, "login_required");
  if (user.app_metadata?.gk_admin !== true) throw new HttpError(403, "admin_required");
  await rateLimit(req, "whitelabel_partner_admin", 60, 600, user.id);

  const db = sql();
  const includeTest = isPartnerSandboxAllowed();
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

    const invite = async (body: Record<string, unknown>) => {
      const email = normalizeEmail(body.email);
      const code = normalizePartnerCode(body.partner_code);
      const displayName = String(body.display_name || "").trim();
      const refCodeRaw = body.referred_by_partner_code ? normalizePartnerCode(body.referred_by_partner_code) : null;
      const refIdRaw = typeof body.referred_by_partner_id === "string" && /^[0-9a-f-]{36}$/i.test(body.referred_by_partner_id)
        ? body.referred_by_partner_id
        : null;
      if (!email) throw new HttpError(400, "invalid_email");
      if (!code) throw new HttpError(400, "invalid_partner_code");
      if (displayName.length < 2 || displayName.length > 120) throw new HttpError(400, "invalid_display_name");
      if (body.referred_by_partner_code && !refCodeRaw) throw new HttpError(400, "invalid_referrer_code");
      const users = await db`select id from auth.users where lower(email) = ${email} and email_confirmed_at is not null limit 1`;
      if (!users[0]) throw new HttpError(404, "confirmed_user_not_found");
      const targetUserId = String(users[0].id);
      if (targetUserId === user.id) throw new HttpError(409, "cannot_invite_admin_self");

      // Option B: optionale Zuordnung eines werbenden aktiven Partners (keine Selbst-/Firmen-Empfehlung, keine Zyklen).
      let referredByPartnerId: string | null = null;
      if (refIdRaw || refCodeRaw) {
        const refPartner = refIdRaw
          ? await store.findPartnerById(refIdRaw)
          : await store.findPartnerByCode(refCodeRaw!);
        if (!refPartner || refPartner.status !== "active") throw new HttpError(400, "referrer_partner_not_active");
        if (
          isSelfReferral({
            partnerUserId: refPartner.userId,
            partnerEmail: refPartner.contactEmail,
            partnerStripeCustomerId: refPartner.stripeCustomerId || null,
            customerUserId: targetUserId,
            customerEmail: email,
            customerStripeCustomerId: null,
          })
        ) {
          throw new HttpError(409, "self_partner_referral_not_allowed");
        }
        referredByPartnerId = refPartner.id;
      }

      try {
        const inserted = await db`
          insert into billing.whitelabel_partners (user_id, partner_code, display_name, contact_email, status, referred_by_partner_id, invited_by)
          values (${targetUserId}::uuid, ${code}, ${displayName}, ${email}, 'invited', ${referredByPartnerId}::uuid, ${user.id}::uuid)
          returning *
        `;
        const partner = mapPartner(inserted[0] as Record<string, unknown>);
        await store.logAudit({
          eventType: "partner_invited",
          partnerId: partner.id,
          actorUserId: user.id,
          details: { partnerCode: code, referredByPartnerId },
        });
        const sendMail = body.send_email !== false;
        const mailLang: "de" | "en" = body.lang === "en" ? "en" : "de";
        const mailResult = sendMail
          ? await dispatchPartnerInviteMail({
              partnerId: partner.id,
              partnerCode: partner.partnerCode,
              displayName: partner.displayName,
              contactEmail: partner.contactEmail,
              lang: mailLang,
              eventKey: `partner_invite:${partner.id}:initial`,
              actorUserId: user.id,
              store,
            })
          : { sent: false, provider: null };
        return json(req, {
          ok: true,
          partner,
          emailSent: mailResult.sent,
          emailProvider: mailResult.provider,
          emailError: mailResult.error || null,
        });
      } catch (e) {
        if (String((e as Error)?.message || "").includes("duplicate key")) throw new HttpError(409, "partner_or_code_exists");
        throw e;
      }
    };
    if (action === "invite_partner") return await invite(body);

    // Bewerbungen aus dem Formular: ansehen, annehmen (löst die bestehende Einladung aus), ablehnen.
    if (action === "list_applications") {
      const all = ["new", "needs_account", "accepted", "rejected"];
      const wanted = body.status === "all" ? all : all.includes(String(body.status)) ? [String(body.status)] : ["new", "needs_account"];
      const rows = await db`select id,created_at,name,email,country,lang,channels,social_links,website,pitch,status,decided_at,decision_note from billing.whitelabel_partner_applications
        where status = any(${wanted}::text[]) order by created_at desc limit 200`;
      return json(req, { applications: rows });
    }
    if (action === "decide_application") {
      const id = String(body.application_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "invalid_application_id");
      const ap = (await db`select * from billing.whitelabel_partner_applications where id=${id}::uuid`)[0];
      if (!ap) throw new HttpError(404, "application_not_found");
      if (ap.status === "accepted" || ap.status === "rejected") throw new HttpError(409, "application_already_decided");
      if (body.decision === "reject") {
        const note = typeof body.note === "string" ? body.note.slice(0, 300) : null;
        await db`update billing.whitelabel_partner_applications set status='rejected',decided_by=${user.id}::uuid,decided_at=now(),decision_note=${note} where id=${id}::uuid`;
        await store.logAudit({ eventType: "partner_application_rejected", actorUserId: user.id, details: { applicationId: id } });
        return json(req, { ok: true, status: "rejected" });
      }
      if (body.decision !== "accept") throw new HttpError(400, "invalid_decision");
      const email = normalizeEmail(ap.email);
      const hasAccount = (await db`select 1 from auth.users where lower(email)=${email} and email_confirmed_at is not null limit 1`)[0];
      const mailLang = ap.lang === "de" ? "de" : "en";
      if (!hasAccount) {
        // Noch kein bestätigtes Konto: Bewerber bitten, eines anzulegen. Danach kann der Admin erneut "Annehmen" wählen.
        let sent = false;
        if (ap.status === "new") {
          const c = applicantMail("needs_account", mailLang, String(ap.name));
          const res = await sendTransactionalEmail({ brevoKey: Deno.env.get("BREVO_API_KEY") || "", resendKey: Deno.env.get("RESEND_API_KEY") || "", from: Deno.env.get("WHITELABEL_EMAIL_FROM") || "", to: String(ap.email), subject: c.subject, text: c.text, eventKey: `partner_app:${id}:needs_account` });
          sent = res.sent;
        }
        await db`update billing.whitelabel_partner_applications set status='needs_account',decided_by=${user.id}::uuid,decided_at=now() where id=${id}::uuid`;
        return json(req, { ok: true, status: "needs_account", mailSent: sent });
      }
      let invited: Response | null = null;
      for (let attempt = 0; attempt < 6 && !invited; attempt++) {
        const code = partnerCodeFromName(String(ap.name), attempt === 0 ? "" : Math.random().toString(36).slice(2, 5));
        try { invited = await invite({ email, partner_code: code, display_name: String(ap.name).slice(0, 120), lang: mailLang }); }
        catch (e) { if (e instanceof HttpError && String(e.message).includes("partner_or_code_exists") && attempt < 5) { const ex = await db`select 1 from billing.whitelabel_partners where lower(contact_email)=${email} limit 1`; if (ex[0]) throw e; continue; } throw e; }
      }
      const pr = await db`select id from billing.whitelabel_partners where lower(contact_email)=${email} limit 1`;
      await db`update billing.whitelabel_partner_applications set status='accepted',decided_by=${user.id}::uuid,decided_at=now(),partner_id=${pr[0]?.id ?? null}::uuid where id=${id}::uuid`;
      return json(req, { ok: true, status: "accepted" });
    }

    if (action === "resend_invite_email") {
      const partnerId = String(body.partner_id || "");
      const mailLang: "de" | "en" = body.lang === "en" ? "en" : "de";
      if (!/^[0-9a-f-]{36}$/i.test(partnerId)) throw new HttpError(400, "invalid_partner_id");
      const partner = await store.findPartnerById(partnerId);
      if (!partner) throw new HttpError(404, "partner_not_found");
      if (partner.status === "revoked") throw new HttpError(409, "partner_revoked");
      const mailResult = await dispatchPartnerInviteMail({
        partnerId: partner.id,
        partnerCode: partner.partnerCode,
        displayName: partner.displayName,
        contactEmail: partner.contactEmail,
        lang: mailLang,
        eventKey: `partner_invite:${partner.id}:${Date.now()}`,
        actorUserId: user.id,
        store,
      });
      return json(req, {
        ok: mailResult.sent,
        emailSent: mailResult.sent,
        emailProvider: mailResult.provider,
        emailError: mailResult.error || null,
      }, mailResult.sent ? 200 : 502);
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

    // White-Label von Hand freischalten (zusätzlich zu Stufe 3): nur Admins, mit Begründung, im Prüfprotokoll.
    // Abrechnung: erstellen, ansehen, als bezahlt markieren, fürs Steuerbüro exportieren.
    if (action === "issue_statements") {
      const period = String(body.period_month || "");
      if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(period)) throw new HttpError(400, "invalid_period_month");
      const only = body.partner_id ? String(body.partner_id) : null;
      if (only && !/^[0-9a-f-]{36}$/i.test(only)) throw new HttpError(400, "invalid_partner_id");
      const pairs = await db`select distinct partner_id, currency from billing.whitelabel_partner_ledger
        where status='approved' and payout_id is null and statement_id is null and (${includeTest} or is_test=false) and (${only}::uuid is null or partner_id=${only}::uuid)`;
      const results: Record<string, unknown>[] = [];
      for (const pr of pairs) {
        const r = await db`select billing.issue_partner_statement(${pr.partner_id as string}::uuid,${period},${pr.currency as string},${includeTest},${user.id}::uuid) as r`;
        results.push({ partner_id: pr.partner_id, currency: pr.currency, ...(r[0].r as Record<string, unknown>) });
      }
      await db`select billing.queue_partner_approved_notices()`;
      return json(req, { ok: true, results });
    }
    if (action === "list_statements") {
      const period = body.period_month ? String(body.period_month) : null;
      const rows = await db`select s.id,s.statement_number,s.period_month,s.currency,s.total_minor,s.entry_count,s.status,s.payout_status,s.payout_method,s.issued_at,s.paid_at,s.is_test,
          s.partner_snapshot->>'legal_name' as legal_name, s.partner_snapshot->>'partner_code' as partner_code,
          exists(select 1 from billing.whitelabel_partner_connect c where c.partner_id=s.partner_id and c.transfers_active and c.payouts_active and not c.requirements_due) as connect_ready,
          s.partner_snapshot->>'country' as country
        from billing.whitelabel_partner_statements s where (${period}::text is null or s.period_month=${period}) and (${includeTest} or s.is_test=false) order by s.issued_at desc limit 300`;
      return json(req, { statements: rows.map((r) => ({ ...r, payout_route: payoutRoute(String(r.country || "")) })) });
    }
    if (action === "statement_pdf") {
      const id = String(body.statement_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "invalid_statement_id");
      const r = await db`select * from billing.whitelabel_partner_statements where id=${id}::uuid`;
      if (!r[0]) throw new HttpError(404, "statement_not_found");
      const doc = toDoc(r[0] as Record<string, unknown>);
      return json(req, { filename: `${doc.statement_number}.pdf`, pdf_base64: b64(await statementPdf(doc)) });
    }
    if (action === "export_statements") {
      const period = String(body.period_month || "");
      if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(period)) throw new HttpError(400, "invalid_period_month");
      const rows = await db`select * from billing.whitelabel_partner_statements where period_month=${period} and (${includeTest} or is_test=false) order by statement_number`;
      const docs = rows.map((r) => toDoc(r as Record<string, unknown>));
      const summary = await monthSummaryPdf(period, docs.map((d) => ({ statement_number: d.statement_number, legal_name: d.partner_snapshot.legal_name, country: d.partner_snapshot.country, currency: d.currency, total_minor: d.total_minor, payout_status: d.payout_status, is_test: d.is_test })));
      return json(req, { csv: statementsCsv(docs), csv_filename: `provisionsabrechnungen-${period}.csv`, summary_pdf_base64: b64(summary), summary_filename: `uebersicht-${period}.pdf`, count: docs.length });
    }
    // Stripe-Guthaben je Währung gegen offene Belege: zeigt, ob vor dem Auszahlen aufgeladen werden muss.
    if (action === "connect_balance") {
      if (!await connectActive()) return json(req, { enabled: false });
      const avail = await stripeAvailableBalance().catch(() => null);
      const due = await db`select currency, sum(total_minor)::int as total from billing.whitelabel_partner_statements where status='issued' and (${includeTest} or is_test=false) group by currency`;
      const cfg = (await db`select payout_currency_mode, payout_fx_rates from billing.whitelabel_partner_config where id='default'`)[0] || {};
      if (cfg.payout_currency_mode === "local") {
        return json(req, { enabled: true, mode: "local", available: avail, due: due.map((d) => ({ currency: d.currency, due_minor: Number(d.total), ...(avail ? coverage(avail, String(d.currency), Number(d.total)) : {}) })) });
      }
      // Variante A: alles wird in USD überwiesen; offene Belege werden mit dem aktuellen Kurs in USD umgerechnet.
      let usdTotal = 0, fxOk = true;
      for (const d of due) {
        try { usdTotal += convertMinor(Number(d.total), await fxRate(String(d.currency), "USD", (cfg.payout_fx_rates || {}) as Record<string, unknown>)); } catch { fxOk = false; }
      }
      return json(req, { enabled: true, mode: "usd", available: avail, due: due.length ? [{ currency: "USD", due_minor: usdTotal, fx_ok: fxOk, ...(avail && fxOk ? coverage(avail, "USD", usdTotal) : {}) }] : [] });
    }
    if (action === "pay_statement_connect") {
      const id = String(body.statement_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "invalid_statement_id");
      if (!await connectActive()) throw new HttpError(503, "connect_not_enabled");
      try {
        const r = await payStatementViaConnect(id, user.id);
        return json(req, { ok: true, transfer_id: r.transferId });
      } catch (e) {
        if (e instanceof ConnectError && e.code === "insufficient_balance") return json(req, { ok: false, error: e.code, ...e.extra }, 422);
        if (e instanceof ConnectError) throw new HttpError(e.code === "statement_not_open" ? 409 : 422, e.code);
        throw e;
      }
    }
    if (action === "mark_statement_paid") {
      const id = String(body.statement_id || ""), reference = String(body.payment_reference || "").trim();
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, "invalid_statement_id");
      if (reference.length < 3 || reference.length > 140) throw new HttpError(400, "invalid_payment_reference");
      try {
        const r = await db`select billing.mark_partner_statement_paid(${id}::uuid,'manual',${reference},${user.id}::uuid,null) as id`;
        return json(req, { ok: true, payout_id: r[0].id });
      } catch (e) {
        const m = String((e as Error)?.message || "");
        if (m.includes("statement_not_open")) throw new HttpError(409, "statement_not_open");
        if (m.includes("statement_not_found")) throw new HttpError(404, "statement_not_found");
        if (m.includes("duplicate key")) throw new HttpError(409, "duplicate_payout_reference");
        throw e;
      }
    }
    // Krypto-Erstattung: es gibt keinen Anbieter, der sie meldet. Der Admin trägt sie ein, die Korrektur läuft wie bei Karte.
    if (action === "record_crypto_refund") {
      const reference = String(body.reference || "").trim();
      const refundRef = String(body.refund_ref || "").trim();
      const amountMinor = Math.round(Number(body.amount_minor));
      if (!/^[A-Za-z0-9_-]{6,80}$/.test(reference)) throw new HttpError(400, "invalid_reference");
      if (refundRef.length < 3 || refundRef.length > 80 || !/^[A-Za-z0-9_.:-]+$/.test(refundRef)) throw new HttpError(400, "invalid_refund_ref");
      if (!Number.isFinite(amountMinor) || amountMinor <= 0) throw new HttpError(400, "invalid_amount");
      const pay = await sql()`select amount_cents from billing.crypto_payments where reference=${reference} and status='paid' limit 1`;
      if (!pay[0]) throw new HttpError(404, "crypto_payment_not_found");
      if (amountMinor > Number(pay[0].amount_cents)) throw new HttpError(400, "amount_exceeds_payment");
      const res = await engine.recordRefundOrChargeback({
        stripeEventId: `crypto-refund:${reference}:${refundRef}`,
        livemode: true,
        kind: "refund",
        stripeInvoiceId: `crypto:${reference}`,
        stripeRefundId: `crypto-refund:${reference}:${refundRef}`,
        refundDeltaGrossMinor: amountMinor,
        reasonNote: typeof body.note === "string" ? body.note.slice(0, 200) : undefined,
      });
      await store.logAudit({ eventType: "admin_recorded_crypto_refund", actorUserId: user.id, details: { reference, refundRef, amountMinor, adjusted: res.adjusted, reason: res.reason || null } });
      return json(req, { ok: true, ...res });
    }

    if (action === "set_whitelabel_unlock") {
      const partnerId = String(body.partner_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(partnerId)) throw new HttpError(400, "invalid_partner_id");
      if (typeof body.enabled !== "boolean") throw new HttpError(400, "invalid_enabled");
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
      if (body.enabled && reason.length < 3) throw new HttpError(400, "reason_required");
      const before = await store.findPartnerById(partnerId);
      if (!before) throw new HttpError(404, "partner_not_found");
      const updated = await db`
        update billing.whitelabel_partners
        set whitelabel_unlocked = ${body.enabled}, whitelabel_unlocked_at = now(), whitelabel_unlocked_by = ${user.id}::uuid, updated_at = now()
        where id = ${partnerId}::uuid returning *
      `;
      await store.logAudit({
        eventType: body.enabled ? "whitelabel_unlocked_by_admin" : "whitelabel_unlock_removed_by_admin",
        partnerId,
        actorUserId: user.id,
        details: { previous: before.whitelabelUnlocked === true, reason },
      });
      return json(req, { ok: true, partner: mapPartner(updated[0] as Record<string, unknown>) });
    }

    // Schalter "lebenslange Provision": nur Admins, immer mit Prüfprotokoll; Standard bleibt begrenzt.
    if (action === "set_lifetime_commission") {
      const partnerId = String(body.partner_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(partnerId)) throw new HttpError(400, "invalid_partner_id");
      if (typeof body.enabled !== "boolean") throw new HttpError(400, "invalid_enabled");
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
      if (body.enabled && reason.length < 3) throw new HttpError(400, "reason_required");
      const before = await store.findPartnerById(partnerId);
      if (!before) throw new HttpError(404, "partner_not_found");
      if (body.enabled && before.status !== "active") throw new HttpError(409, "partner_not_active");
      const updated = await db`
        update billing.whitelabel_partners
        set lifetime_commission = ${body.enabled}, lifetime_commission_set_at = now(), lifetime_commission_set_by = ${user.id}::uuid, updated_at = now()
        where id = ${partnerId}::uuid returning *
      `;
      await store.logAudit({
        eventType: body.enabled ? "lifetime_commission_enabled" : "lifetime_commission_disabled",
        partnerId,
        actorUserId: user.id,
        details: { previous: before.lifetimeCommission === true, reason },
      });
      return json(req, { ok: true, partner: mapPartner(updated[0] as Record<string, unknown>) });
    }

    throw new HttpError(400, "invalid_action");
  }

  // GET: Vollständige Admin-Ansicht mit Prüfbelegen, Salden je Partner/Währung, Auszahlungen, Automatik-Status und Prüfprotokoll.
  const tiers = await store.getTiers();
  const unlockPolicy = store.getPartnerReferralUnlockConfig
    ? await store.getPartnerReferralUnlockConfig()
    : PARTNER_REFERRAL_UNLOCK;
  const cfgRows = await db`
    select last_cron_review_at, last_cron_confirmed
    from billing.whitelabel_partner_config
    where id = 'default'
    limit 1
  `.catch(() => []);
  const cronRow = cfgRows[0] as Record<string, unknown> | undefined;
  const healthRows = await db`select billing.get_billing_health_summary(24) as health`;
  if (!healthRows[0]?.health) throw new HttpError(503, "billing_health_unavailable");
  const health = (healthRows[0]?.health as Record<string, unknown> | undefined) || null;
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

  const codeById = new Map<string, string>(partners.map((p) => [p.id, p.partnerCode]));
  const partnerSummaries = partners.map((p) => {
    const pEntries = ledger.filter((e) => e.partnerId === p.id);
    const pPayouts = payouts.filter((po) => po.partnerId === p.id);
    const children = partners.filter((c) => c.referredByPartnerId === p.id && c.status !== "revoked");
    const qualifiedChildren = children.filter(
      (c) => c.status === "active" && c.confirmedCustomersCount >= unlockPolicy.recruitedPartnerMinConfirmedCustomers,
    );
    return {
      id: p.id,
      partnerCode: p.partnerCode,
      displayName: p.displayName,
      contactEmail: p.contactEmail,
      status: p.status,
      lifetimeCommission: p.lifetimeCommission === true,
      whitelabelUnlocked: p.whitelabelUnlocked === true,
      stage: partnerStageNumber(p.confirmedCustomersCount, tiers as never),
      whitelabelAllowed: canReferWhiteLabel({ confirmedCustomersCount: p.confirmedCustomersCount, adminUnlocked: p.whitelabelUnlocked === true }),
      confirmedCustomersCount: p.confirmedCustomersCount,
      referredByPartnerId: p.referredByPartnerId || null,
      referredByPartnerCode: p.referredByPartnerId ? (codeById.get(p.referredByPartnerId) || null) : null,
      recruitedPartnersTotal: children.length,
      qualifiedRecruitedPartners: qualifiedChildren.length,
      termsAcceptedAt: p.termsAcceptedAt,
      termsVersion: p.termsVersion || null,
      progress: partnerTierProgress(p.confirmedCustomersCount, tiers, {
        qualifiedRecruitedPartners: qualifiedChildren.length,
        recruitedPartnersTotal: children.length,
        unlockPolicy,
      }),
      balances: summarizeBalancesByCurrency(pEntries, pPayouts),
    };
  });

  return json(req, {
    policy: {
      reviewHoldDays: PARTNER_POLICY.reviewHoldDays,
      maxPaidBillingMonths: PARTNER_POLICY.maxPaidBillingMonths,
      maxPaidPayments: PARTNER_POLICY.maxPaidPayments,
      termsVersion: PARTNER_POLICY.termsVersion,
      tiers,
      partnerReferralUnlock: unlockPolicy,
    },
    automation: {
      dailyReviewCron: "15 3 * * *",
      lastRunAt: cronRow?.last_cron_review_at instanceof Date
        ? cronRow.last_cron_review_at.toISOString()
        : (cronRow?.last_cron_review_at ? String(cronRow.last_cron_review_at) : null),
      lastConfirmedCount: Number(cronRow?.last_cron_confirmed) || 0,
    },
    health,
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
