// POST → {url} zum Stripe-Kundenportal (Abo kündigen, Zahlungsart, Rechnungen). {upgrade:"max_monthly"|"max_yearly"} → Bestätigungsseite für den Wechsel von Plus auf Max. Nur für angemeldete Konten.
import type Stripe from "npm:stripe@23.1.0";
import { handle, json, HttpError, readJson, rateLimit, stripe, sql, userFrom, ensurePrice, SITE, CURRENCIES, type Currency } from "../_shared/billing.ts";
import { appSubscriptionTier } from "../../../whitelabel-policy.mjs";

async function portalConfig(): Promise<string | undefined> {
  const s = stripe();
  const list = await s.billingPortal.configurations.list({ is_default: true, active: true, limit: 1 });
  if (list.data[0]) return undefined;
  const cfg = await s.billingPortal.configurations.create({
    business_profile: { headline: "Geld-Kompass Pro" },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
    },
  }, { idempotencyKey: "gk_portal_config_v1" });
  return cfg.id;
}

// Wechsel Plus → Max: Stripe zeigt Preis und anteilige Verrechnung, abgebucht wird erst nach Bestätigung dort.
async function upgradeSession(customer: string, item: "max_monthly" | "max_yearly", returnUrl: string, locale: "de" | "en") {
  const s = stripe();
  const subs = await s.subscriptions.list({ customer, status: "all", limit: 20 });
  const sub = subs.data.find((x) => ["active", "trialing", "past_due"].includes(x.status) && appSubscriptionTier(x) === "plus");
  if (!sub) throw new HttpError(404, "no_plus_subscription");
  // Währung bleibt die des laufenden Abos.
  const price = await ensurePrice(item, s, (CURRENCIES as readonly string[]).includes(sub.currency) ? sub.currency as Currency : "eur");
  const product = (await s.prices.retrieve(price)).product as string;
  const key = "gk_upgrade_" + price;
  const known = await s.billingPortal.configurations.list({ active: true, limit: 100 });
  const config = known.data.find((c) => c.metadata?.gk_config === key) || await s.billingPortal.configurations.create({
    business_profile: { headline: "Geld-Kompass" },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_update: { enabled: true, default_allowed_updates: ["price"], proration_behavior: "always_invoice", products: [{ product, prices: [price] }] },
    },
    metadata: { gk_config: key },
  }, { idempotencyKey: key });
  const flow: Stripe.BillingPortal.SessionCreateParams.FlowData = {
    type: "subscription_update_confirm",
    subscription_update_confirm: { subscription: sub.id, items: [{ id: sub.items.data[0].id, price, quantity: 1 }] },
    after_completion: { type: "redirect", redirect: { return_url: returnUrl } },
  };
  return await s.billingPortal.sessions.create({ customer, configuration: config.id, return_url: returnUrl, locale, flow_data: flow });
}

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  await rateLimit(req, "portal", 10, 600);
  const user = await userFrom(req);
  if (!user) throw new HttpError(401, "login_required");
  const body = await readJson(req);
  const lang = body.lang === "en" ? "en" : "de";
  const returnUrl=body.returnTo==="whitelabel"?`${SITE}/${lang==="en"?"en/embed":"einbinden"}/`:`${SITE}/app/?lang=${lang}#data`;
  // White-Label: Kunde, dessen Abo die Lizenz bezahlt (auch bei Zahlung ohne Konto), sonst das Konto-Kundenkonto.
  const rows = body.returnTo === "whitelabel"
    ? await sql()`select coalesce((select stripe_customer_id from billing.whitelabel_licenses where user_id = ${user.id} and provider = 'stripe' and stripe_customer_id is not null order by updated_at desc limit 1), (select stripe_customer_id from billing.customers where user_id = ${user.id})) as stripe_customer_id`
    : await sql()`select stripe_customer_id from billing.customers where user_id = ${user.id}`;
  if (!rows[0]?.stripe_customer_id) throw new HttpError(404, "no_customer");
  if (body.upgrade === "max_monthly" || body.upgrade === "max_yearly") {
    if (Deno.env.get("MAX_ENABLED") !== "1") throw new HttpError(503, "not_available");
    const up = await upgradeSession(rows[0].stripe_customer_id as string, body.upgrade, returnUrl, lang);
    return json(req, { url: up.url });
  }
  const configuration = await portalConfig();
  const session = await stripe().billingPortal.sessions.create({ customer: rows[0].stripe_customer_id as string, return_url:returnUrl, locale: lang, ...(configuration ? { configuration } : {}) });
  return json(req, { url: session.url });
}));
