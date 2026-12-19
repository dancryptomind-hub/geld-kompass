// POST { item: "workbook"|"report"|"plus_yearly"|"max_yearly"|"max_5y"|"max_10y"|"plus_5y"|"plus_10y" | plan:"professional"|"business", interval:"month"|"year",
//        asset:"BTC"|"USDT"|"USDC", network, lang?, email? }
// → Bestellung mit exaktem Betrag, Adresse, QR-Code und Ablaufzeit. Freischaltung erst nach bestätigtem Eingang (crypto-watch / crypto-status).
import { isOneTimeItem } from "../../../whitelabel-partner-policy.mjs";
import { resolveOneTimePartner } from "../_shared/partner-attribution.ts";
import { normalizeCampaign } from "../../../whitelabel-partner-policy.mjs";
import QRCode from "npm:qrcode@1.5.4";
import { handle, json, HttpError, readJson, rateLimit, sql, userFrom, CATALOG, checkoutCurrency, cryptoAmount, isMaxItem } from "../_shared/billing.ts";
import { whiteLabelWiseItem } from "../_shared/wise.ts";
import { addressFor, buildCryptoReference, decimalsFor, assetRate, formatUnits, NETWORKS, paymentUri, quoteUnits, WINDOW_MIN, type Asset, type Network } from "../_shared/crypto.ts";
import { latestBlock } from "../_shared/crypto-chain.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";
import { cryptoPartnerProduct } from "../_shared/crypto-partner.ts";

const PRODUCTS = ["workbook", "report", "plus_yearly", "max_yearly", "max_5y", "max_10y", "plus_5y", "plus_10y"] as const;

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  if (Deno.env.get("CRYPTO_ENABLED") !== "1") throw new HttpError(503, "crypto_not_enabled");
  const body = await readJson(req);
  const asset = String(body.asset || "") as Asset, network = String(body.network || "") as Network;
  const decimals = decimalsFor(asset, network);
  if (decimals === null) throw new HttpError(400, "invalid_coin");
  const lang = body.lang === "en" ? "en" : "de";
  const requested = checkoutCurrency(body.currency);
  if (requested !== "eur" && requested !== "usd") throw new HttpError(409, "currency_unavailable"); // Krypto nur in Euro und Dollar (Kraken-Kurse)
  const currency: "eur" | "usd" = requested;
  await rateLimit(req, "crypto_checkout", 10, 600);
  const user = await userFrom(req);
  const confirmed = !!user?.email_confirmed_at;

  let item: string, amountCents: number, plan: string | null = null, interval: string | null = null, offerId: string | null = null, domainLimit = 0;
  if (typeof body.plan === "string") {
    if (!confirmed) throw new HttpError(401, "login_required");
    if (currency !== "eur") throw new HttpError(409, "currency_unavailable"); // White-Label per Krypto nur in Euro
    interval = body.interval === "year" ? "year" : "month";
    try {
      const r = whiteLabelWiseItem(String(body.plan), interval, Date.now());
      item = r.key; amountCents = r.item.amountCents; plan = String(body.plan); offerId = r.offerId; domainLimit = r.domainLimit;
    } catch { throw new HttpError(400, "invalid_selection"); }
    const live = await sql()`select plan,provider from billing.whitelabel_licenses where user_id=${user!.id} and status in('active','past_due') and (current_period_end is null or current_period_end>now()) order by current_period_end desc nulls last limit 1`;
    if (live[0] && (live[0].provider !== "crypto" || live[0].plan !== plan)) return json(req, { already: true, plan: live[0].plan });
  } else {
    item = String(body.item || "");
    if (!(PRODUCTS as readonly string[]).includes(item)) throw new HttpError(400, "unknown_item");
    amountCents = cryptoAmount(item, currency);
    if (isMaxItem(item)) {
      if (Deno.env.get("MAX_ENABLED") === "0") throw new HttpError(503, "not_available");
      if (!confirmed) throw new HttpError(401, "login_required");
      // Laufendes Stripe-Abo: Wechsel nur im Kundenportal. Ein Plus-Pass darf zusätzlich Max kaufen.
      const active = await sql()`select 1 from billing.subscriptions where user_id=${user!.id} and status in('active','trialing','past_due') and current_period_end>now()
        union all select 1 from billing.plus_checkouts where user_id=${user!.id} and item in('max_yearly','max_5y','max_10y') and state='complete' and blocked_status is null and access_until>now() limit 1`;
      if (active[0]) return json(req, { already: true });
    }
    if (item.startsWith("plus_")) {
      if (!confirmed) throw new HttpError(401, "login_required");
      const active = await sql()`select 1 from billing.subscriptions where user_id=${user!.id} and status in('active','trialing','past_due') and current_period_end>now()
        union all select 1 from billing.plus_checkouts where user_id=${user!.id} and state='complete' and blocked_status is null and access_until>now() limit 1`;
      if (active[0]) return json(req, { already: true });
      if (item === "plus_10y") {
        const used = await sql()`select (select count(*) from billing.plus_checkouts where item='plus_10y' and state in('reserved','pending','complete'))
          + (select count(*) from billing.crypto_payments where item='plus_10y' and status in('pending','detected')) as n`;
        if (Number(used[0].n) >= 100) throw new HttpError(409, "founders_sold_out");
      }
    }
  }
  // Partner-Programm: Empfehlungscode nur für Plus-Jahr und White-Label; ein ungültiger Code ändert den Kauf nicht.
  let partnerCode: string | null = null;
  const product = cryptoPartnerProduct({ item, plan, interval });
  if (product && isOneTimeItem(item)) {
    partnerCode = await resolveOneTimePartner(body.partner_ref, user && user.email_confirmed_at ? { id: user.id, email: user.email } : null).catch(() => null);
  } else if (product && body.partner_ref && user) {
    const store = pgPartnerStore();
    if (await isPartnerPilotActive(store).catch(() => false)) {
      const validated = await new PartnerPilotEngine(store, isPartnerSandboxAllowed())
        .validateCheckoutReferral({ rawPartnerCode: body.partner_ref, buyerUser: { id: user.id, email: user.email }, plan: product.plan }).catch(() => null);
      if (validated) partnerCode = validated.partnerCode;
    }
  }
  const email = confirmed ? user!.email!.toLowerCase() : String(body.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) throw new HttpError(400, "email_required");
  if (user) await rateLimit(req, "crypto_checkout_user", 20, 3600, user.id);

  let rate: number;
  try { rate = await assetRate(asset, currency); } catch { throw new HttpError(503, "rate_unavailable"); }
  const address = addressFor(network);
  let scanFrom: number | null = null;
  if (network !== "bitcoin" && network !== "solana") {
    try { scanFrom = await latestBlock(network); } catch { throw new HttpError(503, "network_unavailable"); }
  }
  const reference = buildCryptoReference();
  const expires = new Date(Date.now() + WINDOW_MIN[asset] * 60_000);

  let checkoutId: string | null = null;
  if (plan) {
    const regular = plan === "professional" ? (interval === "year" ? 89995 : 7995) : (interval === "year" ? 219995 : 19995);
    const co = await sql()`insert into billing.whitelabel_checkouts(user_id,provider,plan,currency,amount_cents,regular_amount_cents,domain_limit,offer_id,state,provider_reference)
      values(${user!.id},'crypto',${plan},'EUR',${amountCents},${regular},${domainLimit},${offerId},'pending',${reference}) returning id`;
    checkoutId = co[0].id as string;
  }

  // Freie Kennung suchen: der Betrag muss je Netz und Münze unter den offenen Bestellungen eindeutig sein.
  const maxTag = asset === "BTC" ? 199 : 99;
  for (let attempt = 0; attempt < 12; attempt++) {
    const tag = 1 + Math.floor(Math.random() * maxTag);
    const units = quoteUnits(asset, decimals, amountCents, rate, tag);
    const amountText = formatUnits(units, decimals);
    try {
      await sql()`insert into billing.crypto_payments(reference,user_id,email,item,amount_cents,asset,network,address,amount_units,decimals,amount_text,rate_eur,scan_from,lang,plan,interval,whitelabel_checkout_id,expires_at,partner_code,partner_campaign,currency)
        values(${reference},${user?.id ?? null},${email},${item},${amountCents},${asset},${network},${address},${units.toString()},${decimals},${amountText},${rate},${scanFrom},${lang},${plan},${interval},${checkoutId},${expires},${partnerCode},${partnerCode ? normalizeCampaign(body.partner_campaign) : null},${currency})`;
    } catch (e) {
      if (String((e as Error).message).includes("crypto_payments_open_amount_idx")) continue;
      throw e;
    }
    const uri = paymentUri(asset, network, address, amountText);
    const qr = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return json(req, {
      reference, asset, network, network_label: NETWORKS[network].label, address, amount: amountText,
      amount_fiat: amountCents / 100, currency, ...(currency === "eur" ? { amount_eur: amountCents / 100 } : {}), expires_at: expires.toISOString(), uri, qr_svg: qr,
    });
  }
  throw new HttpError(503, "busy_try_again");
}));
