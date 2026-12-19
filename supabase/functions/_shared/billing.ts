// Geld-Kompass Pro · gemeinsame Stripe-Helfer für alle Billing-Funktionen.
// Schlüssel kommen ausschließlich aus Supabase-Secrets (STRIPE_SECRET_KEY als eingeschränkter rk_…-Schlüssel, STRIPE_WEBHOOK_SECRET).
import { isPrivatePlusSubscription, lookupTier } from "../../../whitelabel-policy.mjs";
import { whiteLabelSubscription } from "./fulfillment-policy.ts";
import Stripe from "npm:stripe@23.1.0";
import postgres from "npm:postgres@3.4.5";
import { createClient, type User } from "npm:@supabase/supabase-js@2.49.4";

export const API_VERSION = "2026-10-28.endive";
export const SITE = "https://geld-kompass.com";
const ORIGINS = [SITE, "https://www.geld-kompass.com"];

export class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

let _stripe: Stripe | null = null;
export function stripe(): Stripe {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new HttpError(503, "stripe_not_configured");
  if (!_stripe) _stripe = new Stripe(key, { apiVersion: API_VERSION as Stripe.LatestApiVersion, httpClient: Stripe.createFetchHttpClient(), appInfo: { name: "geld-kompass", url: SITE } });
  return _stripe;
}
export const cryptoProvider = Stripe.createSubtleCryptoProvider();

let _sql: ReturnType<typeof postgres> | null = null;
export function sql() {
  if (!_sql) _sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3 });
  return _sql;
}
export function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function userFrom(req: Request): Promise<User | null> {
  const h = req.headers.get("authorization") || "";
  const token = h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
  if (!token || token.split(".").length !== 3) return null;
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data?.user || data.user.is_anonymous) return null;
  return data.user;
}

/* Eingaben begrenzen: JSON-Körper höchstens 8 KB, sonst 413. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 8192) throw new HttpError(413, "too_large");
  const raw = await req.text();
  if (raw.length > 8192) throw new HttpError(413, "too_large");
  try { const j = JSON.parse(raw || "{}"); return j && typeof j === "object" && !Array.isArray(j) ? j : {}; } catch { return {}; }
}
export function catalogItem(name: unknown) {
  const k = typeof name === "string" ? name : "";
  return Object.prototype.hasOwnProperty.call(CATALOG, k) ? { key: k as keyof typeof CATALOG, c: CATALOG[k] } : null;
}

/* Rate-Limit je IP und Zeitfenster (Tabelle billing.rate_limits). IP wird nur als HMAC-Hash gespeichert (keine Klar-IP). */
async function ipHash(req: Request): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "gk"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip)));
  return Array.from(sig.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function rateLimit(req: Request, name: string, max: number, windowSec: number, extra = "") {
  const db = sql();
  const key = name + ":" + (extra || await ipHash(req));
  let hits = 0;
  try {
    const rows = await db`select billing.hit(${key}, ${windowSec}) as hits`;
    hits = Number(rows[0]?.hits) || 0;
    if (Math.random() < 0.02) await db`delete from billing.rate_limits where bucket < now() - interval '1 day'`;
  } catch (e) { console.warn("rate limit unavailable", (e as Error)?.message); return; } // fehlt die Migration, bleibt der Kauf möglich
  if (hits > max) throw new HttpError(429, "rate_limited");
}

export function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : SITE,
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}
export function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}
export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    try { return await fn(req); }
    catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.code }, e.status);
      console.error("billing error", (e as Error)?.message);
      return json(req, { error: "server_error" }, 500);
    }
  };
}

/* Katalog: eine Product-ID je Angebot, Preisvarianten (Monat/Jahr) am selben Produkt. Preise brutto (inklusive Steuer). */
/* tax_code laut Stripe-Steuercode-Liste (geprüft per Tax Codes API): Plus = SaaS privat, Arbeitsbuch = Digitales Buch mit dauerhaftem Zugriff.
   Beide Kategorien sind für Managed Payments (Stripe als Verkäufer, übernimmt EU-Umsatzsteuer) zulässig. */
export const PRODUCTS: Record<string, { name: string; description: string; tax_code?: string }> = {
  gk_plus: { name: "Geld-Kompass Plus", description: "Alle Plus-Funktionen: Verhaltens-Audit, Nomaden-Modus, Kursalarme, eigene Schnellleiste.", tax_code: "txcd_10103000" },
  gk_max: { name: "Geld-Kompass Max", description: "Alles aus Plus, dazu Freiheits-Report, Stresstest, Entnahmeplan, Steuer-Cockpit und Dividendenkalender.", tax_code: "txcd_10103000" },
  gk_max_pass: { name: "Geld-Kompass Max · Einmal-Pass", description: "Voller Zugang zu allen Max-Funktionen für den gewählten Zeitraum ohne automatische Verlängerung.", tax_code: "txcd_10103000" },
  gk_plus_pass: { name: "Geld-Kompass Plus · Einmal-Pass", description: "Voller Zugang zu allen Plus-Funktionen für den gewählten Zeitraum ohne automatische Verlängerung.", tax_code: "txcd_10103000" },
  gk_workbook_de: { name: "Arbeitsbuch „Der einfache Weg zur Finanziellen Freiheit“ (PDF)", description: "71 Seiten Übungen zu allen 16 Kapiteln, digital zum Ausdrucken oder Beschriften.", tax_code: "txcd_10302000" },
  gk_freedom_report: { name: "Freiheits-Report (PDF)", description: "Dein persönlicher Report aus deinen Geld-Kompass-Zahlen, erstellt auf deinem Gerät.", tax_code: "txcd_10701411" },
};
export const CATALOG: Record<string, { lookup: string; product: string; amount: number; interval?: "month" | "year"; mode: "subscription" | "payment"; needsUser: boolean; enabledEnv?: string }> = {
  plus_monthly: { lookup: "gk_plus_monthly_v2_eur", product: "gk_plus", amount: 595, interval: "month", mode: "subscription", needsUser: true },
  plus_yearly: { lookup: "gk_plus_yearly_v2_eur", product: "gk_plus", amount: 4995, interval: "year", mode: "subscription", needsUser: true },
  max_monthly: { lookup: "gk_max_monthly_eur", product: "gk_max", amount: 1295, interval: "month", mode: "subscription", needsUser: true },
  max_yearly: { lookup: "gk_max_yearly_eur", product: "gk_max", amount: 9995, interval: "year", mode: "subscription", needsUser: true },
  plus_5y: { lookup: "gk_plus_5y_eur", product: "gk_plus_pass", amount: 14995, mode: "payment", needsUser: true },
  plus_10y: { lookup: "gk_plus_10y_eur", product: "gk_plus_pass", amount: 24995, mode: "payment", needsUser: true },
  // Max 5 und 10 Jahre (Dan, 19.12.2026): auch per Karte, Krypto ist nur eine Alternative.
  max_5y: { lookup: "gk_max_5y_eur", product: "gk_max_pass", amount: 29995, mode: "payment", needsUser: true },
  max_10y: { lookup: "gk_max_10y_eur", product: "gk_max_pass", amount: 49995, mode: "payment", needsUser: true },
  workbook: { lookup: "gk_workbook_de_eur", product: "gk_workbook_de", amount: 995, mode: "payment", needsUser: false },
  report: { lookup: "gk_freedom_report_eur", product: "gk_freedom_report", amount: 1495, mode: "payment", needsUser: false },
};

/* Preise je Währung (Dan, 19.12.2026): Euro für EU, Deutschland und Österreich, Pfund für UK, Franken für die Schweiz, Dollar für alle anderen.
   Pfund und Franken haben dieselbe Zahl wie Euro. Je Währung ein eigener Stripe-Preis (Schlüssel endet auf _gbp, _chf, _usd); die Euro-Preise bleiben unverändert.
   Seit 19.12.2026 (Dan: "live schalten") standardmäßig an; REGIONAL_PRICES_ENABLED=0 (oder USD_PRICES_ENABLED=0) schaltet zurück auf nur Euro. */
export const USD_AMOUNTS: Record<string, number> = { plus_monthly: 695, plus_yearly: 5495, max_monthly: 1495, max_yearly: 10995, plus_5y: 16995, plus_10y: 27995, max_5y: 32995, max_10y: 54995, workbook: 1195, report: 1795 };
export const CURRENCIES = ["eur", "gbp", "chf", "usd"] as const;
export type Currency = typeof CURRENCIES[number];
export const isMaxItem = (item: string) => item.startsWith("max_");
export const isPassItem = (item: string) => /^(plus|max)_(5y|10y)$/.test(item);
export const regionalPricesEnabled = () => Deno.env.get("REGIONAL_PRICES_ENABLED") !== "0" && Deno.env.get("USD_PRICES_ENABLED") !== "0";
export const usdPricesEnabled = regionalPricesEnabled;
// Was angezeigt wurde, muss auch berechnet werden: eine andere Währung wird nie still in Euro umgewandelt.
export function checkoutCurrency(requested: unknown): Currency {
  if (requested === undefined || requested === null || requested === "eur") return "eur";
  if ((CURRENCIES as readonly string[]).includes(String(requested)) && regionalPricesEnabled()) return requested as Currency;
  throw new HttpError(409, "currency_unavailable");
}
// Testtage gibt es nur für Plus (Monat, Jahr). Max hat nie einen Test, auch nicht als Gast.
export function guestTrialDays(item: string): number { return item === "plus_monthly" || item === "plus_yearly" ? 7 : 0; }
export function priceOf(item: keyof typeof CATALOG, currency: Currency) {
  const c = CATALOG[item];
  if (currency === "eur") return { amount: c.amount, lookup: c.lookup };
  return { amount: currency === "usd" ? USD_AMOUNTS[item as string] : c.amount, lookup: c.lookup.replace(/_eur$/, "_" + currency) };
}

// Betrag einer Krypto-Bestellung in Cent: derselbe Preis wie per Karte. Krypto gibt es nur in Euro und Dollar (Kurse von Kraken).
export function cryptoAmount(item: string, currency: Currency): number {
  if (currency !== "eur" && currency !== "usd") throw new HttpError(409, "currency_unavailable");
  return priceOf(item as keyof typeof CATALOG, currency).amount;
}
export async function ensurePrice(item: keyof typeof CATALOG, s: Stripe = stripe(), currency: Currency = "eur"): Promise<string> {
  const c = CATALOG[item], { amount, lookup } = priceOf(item, currency);
  const found = await s.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  if (found.data[0]) {
    const p = found.data[0];
    if (p.currency !== currency || p.unit_amount !== amount || p.tax_behavior !== "inclusive" ||
        (c.interval ? p.recurring?.interval !== c.interval || p.recurring.interval_count !== 1 : !!p.recurring)) {
      throw new HttpError(503, "price_configuration_mismatch");
    }
    return p.id;
  }
  await ensureProduct(c.product);
  const p = await s.prices.create({
    product: c.product, currency, unit_amount: amount, lookup_key: lookup, tax_behavior: "inclusive",
    ...(c.interval ? { recurring: { interval: c.interval } } : {}),
  }, { idempotencyKey: "price_" + lookup });
  return p.id;
}

export async function ensureWhiteLabelPrice(
  quote: {lookup: unknown;product: unknown;currency: unknown;regularAmount: unknown;interval?: unknown},
  s: Stripe = stripe(),
): Promise<string> {
  const lookup=String(quote.lookup||''),currency=String(quote.currency||'').toLowerCase(),product=String(quote.product||'');
  const amount=Number(quote.regularAmount),interval=quote.interval==='year'?'year':'month';
  const found=await s.prices.list({lookup_keys:[lookup],active:true,limit:1});
  const p=found.data[0],actualProduct=typeof p?.product==='string'?p.product:p?.product?.id;
  if(!p||p.active===false||actualProduct!==product||p.currency!==currency||p.unit_amount!==amount||p.tax_behavior!=="inclusive"||p.recurring?.interval!==interval||p.recurring.interval_count!==1){
    throw new HttpError(503,"price_configuration_mismatch");
  }
  return p.id;
}

export async function ensureWhiteLabelOfferCoupon(
  quote: {plan?: unknown;currency?: unknown;regularAmount?: unknown;amount?: unknown;discountPayments?: unknown;product?: unknown;offer?: unknown},
  s: Stripe = stripe(),
): Promise<string|null> {
  if(!quote.offer)return null;
  if(quote.plan!=="professional"||quote.currency!=="EUR"||quote.regularAmount!==7900||quote.amount!==3900||quote.discountPayments!==1||quote.product!=="gk_whitelabel_professional"){
    throw new HttpError(503,"offer_configuration_mismatch");
  }
  const id="gk_wl_professional_first_month_eur_2026";
  try{
    const c=await s.coupons.retrieve(id);
    if(c.valid&&c.amount_off===4000&&c.currency==="eur"&&c.duration==="once")return id;
    throw new HttpError(503,"offer_configuration_mismatch");
  }catch(e){
    if(e instanceof HttpError)throw e;
    const c=await s.coupons.create({id,name:"White-Label Pro: 40 EUR erster Monat",amount_off:4000,currency:"eur",duration:"once",applies_to:{products:["gk_whitelabel_professional"]}},{idempotencyKey:"coupon_"+id});
    return c.id;
  }
}

export async function ensureProduct(id: string) {
  const s = stripe(), P = PRODUCTS[id];
  try {
    const prod = await s.products.retrieve(id);
    const tc = typeof prod.tax_code === "string" ? prod.tax_code : prod.tax_code?.id;
    if (P.tax_code && tc !== P.tax_code) await s.products.update(id, { tax_code: P.tax_code });
  } catch {
    await s.products.create({ id, name: P.name, description: P.description, ...(P.tax_code ? { tax_code: P.tax_code } : {}) }, { idempotencyKey: "prod_" + id + "_v2" });
  }
}

/* Aktionscodes: werden beim ersten Bedarf in Stripe angelegt (Gutschein + Kundencode). KOMPASS20 = -20 % einmalig aufs Arbeitsbuch, einmal pro Kunde. */
export const PROMOS: Record<string, { coupon: string; percent_off: number; products: string[]; name: string }> = {
  KOMPASS20: { coupon: "gk_kompass20", percent_off: 20, products: ["gk_workbook_de"], name: "Kompass -20 %" },
};
export async function ensurePromo(code: string, s: Stripe = stripe()): Promise<string | null> {
  const P = PROMOS[code.toUpperCase()];
  if (!P) return null;
  // Dashboard-Produkte besitzen prod_…-IDs. Interne Katalognamen sind keine Stripe-Produkt-IDs.
  const products: string[] = [];
  for (const logical of P.products) {
    const c = Object.values(CATALOG).find((entry) => entry.product === logical);
    if (!c) throw new HttpError(503, "promo_product_missing");
    const prices = await s.prices.list({ lookup_keys: [c.lookup], active: true, limit: 1 });
    const product = prices.data[0]?.product;
    if (!product) throw new HttpError(503, "promo_price_missing");
    products.push(typeof product === "string" ? product : product.id);
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(products.slice().sort().join("|"))));
  const suffix = Array.from(digest.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
  const couponId = P.coupon + "_" + suffix;
  const found = await s.promotionCodes.list({ code: code.toUpperCase(), active: true, limit: 1 });
  if (found.data[0]) {
    const coupon = found.data[0].promotion?.coupon;
    if ((typeof coupon === "string" ? coupon : coupon?.id) === couponId) return found.data[0].id;
    // Alten Code mit falscher Produktbindung nicht weiter an Käufer ausgeben.
    await s.promotionCodes.update(found.data[0].id, { active: false });
  }
  try { await s.coupons.retrieve(couponId); }
  catch { await s.coupons.create({ id: couponId, name: P.name, percent_off: P.percent_off, duration: "once", applies_to: { products } }, { idempotencyKey: "coupon_" + couponId }); }
  const pc = await s.promotionCodes.create({ promotion: { type: "coupon", coupon: couponId }, code: code.toUpperCase(), restrictions: { first_time_transaction: true } }, { idempotencyKey: "promo_" + code.toUpperCase() + "_" + suffix });
  return pc.id;
}
export const managedPayments = () => Deno.env.get("MANAGED_PAYMENTS") === "1";

export async function customerFor(user: User): Promise<string> {
  const db = sql();
  const rows = await db`select stripe_customer_id from billing.customers where user_id = ${user.id}`;
  if (rows[0]) return rows[0].stripe_customer_id as string;
  const c = await stripe().customers.create({ email: user.email || undefined, metadata: { gk_user: user.id } }, { idempotencyKey: "cust_" + user.id });
  await db`insert into billing.customers (user_id, stripe_customer_id) values (${user.id}, ${c.id}) on conflict (user_id) do nothing`;
  const again = await db`select stripe_customer_id from billing.customers where user_id = ${user.id}`;
  return again[0].stripe_customer_id as string;
}

/* Abo-Zustand aus Stripe lesen, speichern und als app_metadata.gk_plus am Konto setzen (nur Server darf app_metadata schreiben). */
export async function syncSubscription(subId: string) {
  const s = stripe(), db = sql();
  const sub = await s.subscriptions.retrieve(subId);
  if (!isPrivatePlusSubscription(sub)) return; // White-label and all foreign products are isolated.
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const owner = await db`select user_id from billing.customers where stripe_customer_id = ${customerId}`;
  let userId: string | null = (owner[0]?.user_id as string) || (sub.metadata?.gk_user as string) || null;
  let claimEmail: string | null = null;
  if (!userId) {
    // Ohne Konto bezahlt: Die Adresse der Zahlung entscheidet, wem das Abo gehört.
    const customer = await s.customers.retrieve(customerId).catch(() => null);
    const mail = customer && !("deleted" in customer && customer.deleted) ? customer.email : null;
    if (!mail) throw new Error("guest_subscription_without_email");
    claimEmail = mail.trim().toLowerCase();
    const known = await db`select id from auth.users where lower(email) = ${claimEmail} and email_confirmed_at is not null limit 1`;
    userId = (known[0]?.id as string) || null;
    if (userId) await db`insert into billing.customers (user_id, stripe_customer_id) values (${userId}, ${customerId}) on conflict (user_id) do nothing`;
  }
  const item = sub.items.data[0];
  const end = item?.current_period_end ? new Date(item.current_period_end * 1000) : null;
  const lookup = item?.price?.lookup_key || null, interval = item?.price?.recurring?.interval || null;
  await db`insert into billing.subscriptions (stripe_subscription_id, user_id, claim_email, stripe_customer_id, status, price_lookup_key, interval, current_period_end, cancel_at_period_end, updated_at)
    values (${sub.id}, ${userId}, ${claimEmail}, ${customerId}, ${sub.status}, ${lookup}, ${interval}, ${end}, ${!!sub.cancel_at_period_end}, now())
    on conflict (stripe_subscription_id) do update set user_id = coalesce(billing.subscriptions.user_id, excluded.user_id), claim_email = coalesce(billing.subscriptions.claim_email, excluded.claim_email), status = excluded.status, price_lookup_key = excluded.price_lookup_key,
      interval = excluded.interval, current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end, updated_at = now()`;
  if (userId) await refreshEntitlement(userId);
}
export async function syncWhiteLabelSubscription(subId: string) {
  const sub=await stripe().subscriptions.retrieve(subId);
  const wl=whiteLabelSubscription(sub);
  if(!wl)return false;
  const period=wl.currentPeriodEnd?new Date(wl.currentPeriodEnd*1000):null,lang=sub.metadata?.gk_lang==='en'?'en':'de';
  let userId=wl.userId;
  if(userId)await sql()`select billing.sync_whitelabel_stripe(${userId}::uuid,${sub.id},${wl.plan},${wl.status},${wl.currency},${wl.domainLimit},${period},${wl.cancelAtPeriodEnd},${lang})`;
  else{
   // Ohne Konto bezahlt: Adresse und Kunde kommen von Stripe.
   const customerId=typeof sub.customer==='string'?sub.customer:sub.customer?.id||null;
   const customer=customerId?await stripe().customers.retrieve(customerId).catch(()=>null):null;
   const email=customer&&!('deleted' in customer&&customer.deleted)?customer.email:null;
   if(!email)throw new Error('guest_subscription_without_email');
   const rows=await sql()`select billing.sync_whitelabel_stripe_guest(${sub.id},${email},${customerId},${wl.plan},${wl.status},${wl.currency},${wl.domainLimit},${period},${wl.cancelAtPeriodEnd},${lang}) as id`;
   const owner=await sql()`select user_id from billing.whitelabel_licenses where id=${rows[0].id}::uuid`;
   userId=(owner[0]?.user_id as string|null)||null;
  }
  // Laufzeit der Lizenz (Monat oder Jahr) kommt aus dem bezahlten Stripe-Preis.
  await sql()`update billing.whitelabel_licenses set billing_interval=${wl.interval} where provider='stripe' and provider_reference=${sub.id} and billing_interval is distinct from ${wl.interval}`;
  const intent=sub.metadata?.gk_wl_intent||'';
  if(/^[0-9a-f-]{36}$/i.test(intent))await sql()`update billing.whitelabel_checkouts set state='complete',updated_at=now() where id=${intent}::uuid and provider='stripe'`;
  if(userId)await refreshWhiteLabelEntitlement(userId);
  return true;
}
export async function refreshWhiteLabelEntitlement(userId:string){
  const rows=await sql()`select id,plan,status,domain_limit,current_period_end,grace_until,cancel_at_period_end from billing.whitelabel_licenses where user_id=${userId} order by case status when 'active' then 0 when 'past_due' then 1 else 2 end,current_period_end desc nulls last limit 1`;
  const r=rows[0];
  const now=Date.now(),period=r?.current_period_end?new Date(r.current_period_end as Date).getTime():0,grace=r?.grace_until?new Date(r.grace_until as Date).getTime():0;
  const active=!!r&&(r.status==='active'&&period>now||r.status==='past_due'&&grace>now);
  const gk_whitelabel=r?{active,status:r.status,plan:r.plan,domain_limit:r.domain_limit,until:period,grace_until:grace,cancel_at_period_end:!!r.cancel_at_period_end}:{active:false,status:'none',until:0};
  const {data}=await admin().auth.admin.getUserById(userId);
  await admin().auth.admin.updateUserById(userId,{app_metadata:{...(data?.user?.app_metadata||{}),gk_whitelabel}});
}
// Höchste Stufe zuerst: Max-Abo, Max-Jahr (Krypto), Plus-Abo, Plus-Pass. "active" gilt für beide Stufen, "tier" trennt sie.
export function entitlement(live: readonly Record<string, unknown>[], passes: readonly Record<string, unknown>[], lastStatus?: string) {
  const maxSub = live.find((r) => lookupTier(r.price_lookup_key as string) === "max");
  const maxPass = passes.find((p) => typeof p.item === "string" && isMaxItem(p.item));
  const sub = maxSub || (maxPass ? undefined : live[0]);
  if (sub) {
    const until = sub.current_period_end ? new Date(sub.current_period_end as Date).getTime() + 3 * 864e5 : 0; // 3 Tage Kulanz für Zahlungswiederholungen
    return { active: true, tier: maxSub ? "max" : "plus", status: sub.status, interval: sub.interval, until, cancel_at_period_end: !!sub.cancel_at_period_end };
  }
  const pass = maxPass || passes[0];
  if (pass) return { active: true, tier: maxPass ? "max" : "plus", status: "active", interval: /_10y$/.test(String(pass.item)) ? "10y" : /_5y$/.test(String(pass.item)) ? "5y" : "1y", until: new Date(pass.access_until as Date).getTime(), cancel_at_period_end: true };
  return { active: false, tier: "free", status: lastStatus || "none", until: 0 };
}
export async function refreshEntitlement(userId: string) {
  const rows = await sql()`select status, interval, price_lookup_key, current_period_end, cancel_at_period_end from billing.subscriptions where user_id = ${userId} order by current_period_end desc nulls last`;
  const live = rows.filter((r) => ["active", "trialing", "past_due"].includes(r.status as string));
  const passes = await sql()`select item, access_until from billing.plus_checkouts where user_id = ${userId} and state = 'complete' and blocked_status is null and access_until > now() order by access_until desc`;
  const gk_plus = entitlement(live, passes, rows[0]?.status as string | undefined);
  const { data } = await admin().auth.admin.getUserById(userId);
  const meta = { ...(data?.user?.app_metadata || {}), gk_plus };
  await admin().auth.admin.updateUserById(userId, { app_metadata: meta });
}

// Managed Payments controls the purchase text; custom_text is rejected by Stripe.
export function checkoutText(managed: boolean, message: string) {
 return managed ? {} : { custom_text: { submit: { message } } };
}
