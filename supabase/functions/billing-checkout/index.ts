// POST {item: "plus_monthly"|"plus_yearly"|"max_monthly"|"max_yearly"|"plus_5y"|"plus_10y"|"max_5y"|"max_10y"|"workbook"|"report", currency?: "eur"|"gbp"|"chf"|"usd", lang?: "de"|"en", code?: Aktionscode (Arbeitsbuch), trial?: Checkout-ID eines bezahlten Arbeitsbuch-Kaufs} → {url} zur Stripe-Checkout-Seite.
// Plus-Pässe (5/10 Jahre) brauchen ein angemeldetes Konto. Plus- und Max-Abos, Arbeitsbuch und Report gehen auch als Gast: Das Abo gehört danach der E-Mail-Adresse der Zahlung.
import { resolveOneTimePartner } from "../_shared/partner-attribution.ts";
import { isOneTimeItem, normalizeCampaign } from "../../../whitelabel-partner-policy.mjs";
import { lookupTier } from "../../../whitelabel-policy.mjs";
import { claimHashFrom } from "../_shared/claim.ts";
import { guestTrialDays, handle, json, HttpError, CATALOG, catalogItem, readJson, rateLimit, ensurePrice, ensurePromo, managedPayments, checkoutText, customerFor, stripe, sql, userFrom, SITE, checkoutCurrency, isPassItem } from "../_shared/billing.ts";

import { releaseError } from "../_shared/release-policy.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const body = await readJson(req);
  const found = catalogItem(body.item);
  if (!found) throw new HttpError(400, "unknown_item");
  const item = found.key, c = found.c;
  const release = releaseError(item, { WORKBOOK_ENABLED: Deno.env.get("WORKBOOK_ENABLED"), PLUS_ENABLED: Deno.env.get("PLUS_ENABLED"), MAX_ENABLED: Deno.env.get("MAX_ENABLED"), REPORT_ENABLED: Deno.env.get("REPORT_ENABLED"), MANAGED_PAYMENTS: Deno.env.get("MANAGED_PAYMENTS"), TOS_CONSENT: Deno.env.get("TOS_CONSENT") });
  if (release) throw new HttpError(503, release);
  await rateLimit(req, "checkout", 10, 600);
  if (c.enabledEnv && Deno.env.get(c.enabledEnv) !== "1") throw new HttpError(404, "not_available");
  const lang = body.lang === "en" ? "en" : "de";
  const currency = checkoutCurrency(body.currency);
  const user = await userFrom(req);
  const isAbo = c.mode === "subscription"; // Plus oder Max, Monat oder Jahr
  const guestPlus = isAbo && (!user || !user.email_confirmed_at);
  if (c.needsUser && !guestPlus && (!user || !user.email_confirmed_at)) throw new HttpError(401, "login_required");
  if (user && !guestPlus) await rateLimit(req, "checkout_user", 20, 3600, user.id);

  const isPlus = item.startsWith("plus_"), isMax = item.startsWith("max_"), tierName = isMax ? "Max" : "Plus";
  if (isAbo && user && !guestPlus) {
    const live = await sql()`select price_lookup_key from billing.subscriptions where user_id = ${user.id} and status in ('active','trialing','past_due')`;
    // Laufendes Plus-Abo und Wunsch nach Max: kein zweites Abo, sondern Wechsel im Kundenportal.
    if (live.length) return json(req, { already: true, ...(isMax && !live.some((r) => lookupTier(r.price_lookup_key as string) === "max") ? { upgrade: item } : {}) });
  }
  let trialDays = 0, plusIntentId: string | null = null;
  // Plus-Abos und alle Pässe (Plus und Max, 5/10 Jahre) laufen über eine Reservierung, damit der Webhook die Laufzeit freischalten kann.
  if ((isPlus || isPassItem(item)) && user && !guestPlus) {
    const rawTrial = typeof body.trial === "string" && body.trial ? body.trial : "";
    if (rawTrial && !/^cs_(test|live)_[A-Za-z0-9]{20,}$/.test(rawTrial)) throw new HttpError(400, "trial_invalid");
    const prev = await sql()`select id, item, workbook_session, state, checkout_session_id from billing.plus_checkouts where user_id = ${user.id} and state in ('reserved','pending') limit 1`;
    if (prev[0]) {
      const p = prev[0];
      if (p.checkout_session_id) {
        const existing = await stripe().checkout.sessions.retrieve(p.checkout_session_id as string).catch(() => null);
        if (existing?.status === "complete") throw new HttpError(409, "checkout_pending");
        if (existing?.status === "open" && p.item === item && (p.workbook_session || "") === rawTrial && existing.url) {
          return json(req, { url: existing.url });
        }
        if (existing?.status === "open") {
          await stripe().checkout.sessions.expire(existing.id).catch(() => null);
        }
      }
      await sql()`delete from billing.plus_checkouts where id = ${p.id} and state in ('reserved','pending')`;
    }
    let r: Record<string, unknown>;
    try {
      const rows = await sql()`select * from billing.reserve_plus_checkout(${user.id}, ${item}, ${lang}, ${rawTrial || null})`;
      r = rows[0];
    } catch (e) {
      const m = String((e as Error)?.message || "");
      if (m.includes("already_active")) return json(req, { already: true });
      if (m.includes("founders_sold_out")) throw new HttpError(409, "founders_sold_out");
      if (m.includes("trial_invalid")) throw new HttpError(409, "trial_invalid");
      throw e;
    }
    plusIntentId = String(r.id);
    trialDays = Number(r.trial_days) || 0;
  }
  if (guestPlus) trialDays = guestTrialDays(item); // Testtage nur für Plus: erste 7 Tage kostenlos, Karte nötig, ohne Karte bei Testende endet es
  // Partner-Programm: Empfehlungscode für Plus-Abos; Einmalprodukte (Pässe, Arbeitsbuch, Report) auch mit schon bestehender Empfehlung des Käufers. Ungültige Codes ändern den Kauf nie.
  let partnerCode: string | null = null;
  if (isOneTimeItem(item)) {
    partnerCode = await resolveOneTimePartner(body.partner_ref, user && user.email_confirmed_at ? { id: user.id, email: user.email } : null).catch(() => null);
  } else if (isAbo && body.partner_ref) {
    const store = pgPartnerStore();
    if (await isPartnerPilotActive(store).catch(() => false)) {
      const validated = await new PartnerPilotEngine(store, isPartnerSandboxAllowed())
        .validateCheckoutReferral({ rawPartnerCode: body.partner_ref, buyerUser: guestPlus || !user ? null : { id: user.id, email: user.email }, plan: "plus" }).catch(() => null);
      if (validated) partnerCode = validated.partnerCode;
    }
  }
  const price = await ensurePrice(item, stripe(), currency);
  const customer = user && !guestPlus ? await customerFor(user) : undefined;
  const promo = item === "workbook" && typeof body.code === "string" && /^[A-Za-z0-9]{3,20}$/.test(body.code) ? await ensurePromo(body.code) : null;
  if (!promo && item === "workbook") await ensurePromo("KOMPASS20").catch(() => null); // Code existiert dann auch für manuelle Eingabe
  const mp = managedPayments();
  // Max läuft nicht über die Plus-Reservierung: eine noch offene Kasse wiederverwenden, andere offene Abo-Kassen schließen (kein Doppel-Abo).
  if (isMax && customer) {
    const open = await stripe().checkout.sessions.list({ customer, status: "open", limit: 10 });
    for (const o of open.data.filter((x) => x.mode === "subscription" && x.metadata?.gk_scope !== "whitelabel")) {
      if (o.metadata?.gk_item === item && o.currency === currency && o.url) return json(req, { url: o.url });
      await stripe().checkout.sessions.expire(o.id).catch(() => null);
    }
  }
  const back = isPlus || isMax ? `${SITE}/app/?lang=${lang}#plus` : item === "report" ? `${SITE}/app/?lang=${lang}#data` : `${SITE}/arbeitsbuch/`;
  let session;
  try {
    session = await stripe().checkout.sessions.create({
      mode: c.mode,
      line_items: [{ price, quantity: 1 }],
      ...(customer ? { customer } : { customer_creation: c.mode === "payment" ? "always" : undefined }),
      client_reference_id: guestPlus ? undefined : user?.id,
      success_url: `${SITE}/plus/danke/?session_id={CHECKOUT_SESSION_ID}&lang=${lang}`,
      cancel_url: back,
      locale: lang,
      ...(promo ? { discounts: [{ promotion_code: promo }] } : { allow_promotion_codes: true }),
      ...(mp ? { managed_payments: { enabled: true } } : { billing_address_collection: "auto" as const }),
      integration_identifier: "gk_app_checkout_QWMRTZKB",
      ...(c.mode === "subscription" ? { subscription_data: { metadata: { ...(guestPlus ? { gk_guest: "1", gk_item: item } : { gk_user: user!.id, gk_item: item }), ...(partnerCode ? { gk_partner_ref: partnerCode, ...(normalizeCampaign(body.partner_campaign) ? { gk_partner_campaign: normalizeCampaign(body.partner_campaign)! } : {}) } : {}) }, ...(trialDays ? { trial_period_days: trialDays, trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } } } : {}) } } : mp ? {} : { payment_intent_data: { metadata: { gk_item: item, ...(plusIntentId ? { gk_intent: plusIntentId, gk_plus_intent: plusIntentId, gk_user: user!.id } : {}) } } }),
      ...(!mp && Deno.env.get("TOS_CONSENT") === "1" ? { consent_collection: { terms_of_service: "required" } } : {}),
      ...checkoutText(mp, lang === "en"
        ? (isPlus || isMax ? (c.mode === "payment" ? `${tierName} activates immediately for the full period, with no renewal.` : (trialDays ? `${trialDays} days free, then the price shown. Cancel anytime in your account.` : `You can cancel anytime in your account. ${tierName} stays active until the end of the paid period.`)) : (item === "report" ? "Report generation unlocks right after payment confirmation." : "PDF access starts after your payment has been confirmed."))
        : (isPlus || isMax ? (c.mode === "payment" ? `${tierName} startet sofort für die volle Laufzeit, ohne automatische Verlängerung.` : (trialDays ? `${trialDays} Tage kostenlos, danach der angezeigte Preis. Jederzeit im Konto kündbar.` : `Jederzeit kündbar im Konto. ${tierName} bleibt bis zum Ende des bezahlten Zeitraums aktiv.`)) : (item === "report" ? "Der Report wird direkt nach Zahlungsbestätigung in der App freigeschaltet." : "Die PDF steht nach bestätigter Zahlung bereit."))),
      metadata: { gk_item: item, ...(partnerCode ? { gk_partner_ref: partnerCode, ...(normalizeCampaign(body.partner_campaign) ? { gk_partner_campaign: normalizeCampaign(body.partner_campaign)! } : {}) } : {}), ...(guestPlus ? { gk_guest: "1", ...(claimHashFrom(body) ? { gk_claim_hash: claimHashFrom(body)! } : {}) } : {}), ...(plusIntentId ? { gk_intent: plusIntentId, gk_plus_intent: plusIntentId, gk_user: user!.id } : {}) },
    }, plusIntentId ? { idempotencyKey: "gk-plus-" + plusIntentId } : undefined);
  } catch (e) {
    if (plusIntentId) await sql()`delete from billing.plus_checkouts where id = ${plusIntentId}::uuid and state = 'reserved'`.catch(() => {});
    throw e;
  }
  if (plusIntentId) {
    await sql()`update billing.plus_checkouts set state = 'pending', checkout_session_id = ${session.id} where id = ${plusIntentId}::uuid`;
  } else if (c.mode === "payment") {
    await sql()`insert into billing.purchases (checkout_session_id, user_id, email, product, status) values (${session.id}, ${user?.id ?? null}, ${user?.email ?? null}, ${c.product}, 'open') on conflict do nothing`;
  }
  return json(req, { url: session.url });
}));
