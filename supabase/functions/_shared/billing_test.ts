// Sicherheitstests der Billing-Helfer (CI: deno test). Kein Netz, keine Schlüssel nötig.
import { guestTrialDays, catalogItem, readJson, HttpError, cors, checkoutCurrency, priceOf, USD_AMOUNTS, entitlement, cryptoAmount, isMaxItem, isPassItem } from "./billing.ts";
import { appSubscriptionTier, isPrivatePlusSubscription } from "../../../whitelabel-policy.mjs";

function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg + ": " + JSON.stringify(a)); }

Deno.test("Katalog: nur eigene Einträge, keine Prototyp-Namen", () => {
  for (const bad of ["constructor", "__proto__", "toString", "hasOwnProperty", "", null, 5, {}]) eq(catalogItem(bad), null, "akzeptiert " + String(bad));
  eq(catalogItem("plus_monthly")?.c.amount, 595, "Preis Plus Monat");
  eq(catalogItem("plus_yearly")?.c.amount, 4995, "Preis Plus Jahr");
  eq(catalogItem("max_monthly")?.c.amount, 1295, "Preis Max Monat");
  eq(catalogItem("max_yearly")?.c.amount, 9995, "Preis Max Jahr");
  eq(catalogItem("plus_5y")?.c.amount, 14995, "Preis Plus 5 Jahre");
  eq(catalogItem("plus_10y")?.c.amount, 24995, "Preis Plus 10 Jahre");
  eq(catalogItem("workbook")?.c.amount, 995, "Preis Arbeitsbuch");
});

Deno.test("JSON-Körper: Größenlimit und nur Objekte", async () => {
  const big = new Request("https://x/", { method: "POST", body: "{\"a\":\"" + "x".repeat(9000) + "\"}" });
  let code = "";
  try { await readJson(big); } catch (e) { code = (e as HttpError).code; }
  eq(code, "too_large", "großer Körper");
  eq(await readJson(new Request("https://x/", { method: "POST", body: "[1,2]" })), {}, "Array");
  eq(await readJson(new Request("https://x/", { method: "POST", body: "kaputt" })), {}, "kaputt");
  eq(await readJson(new Request("https://x/", { method: "POST", body: "{\"item\":\"workbook\"}" })), { item: "workbook" }, "normal");
});

Deno.test("CORS: fremde Herkunft bekommt nie ihre eigene Origin zurück", () => {
  const h = (o: string) => cors(new Request("https://x/", { headers: { origin: o } }))["Access-Control-Allow-Origin"];
  eq(h("https://evil.example"), "https://geld-kompass.com", "fremd");
  eq(h("http://localhost:8765"), "https://geld-kompass.com", "localhost");
  eq(h("https://www.geld-kompass.com"), "https://www.geld-kompass.com", "www");
});

Deno.test('Rabatt verwendet das tatsächlich zum Preis gehörende Produkt', async () => {
  const { ensurePromo } = await import('./billing.ts');
  let targets: string[] = [];
  const fake = {
    prices: {list: async()=>({data:[{id:'price_existing',product:'prod_dashboard',currency:'eur',unit_amount:995,tax_behavior:'inclusive',recurring:null}]})},
    promotionCodes: {list:async()=>({data:[]}),create:async()=>({id:'promo_correct'})},
    coupons: {retrieve:async()=>{throw new Error('missing')},create:async(p:{applies_to:{products:string[]}})=>{targets=p.applies_to.products;return {id:'coupon_correct'}}},
    products: {retrieve:async()=>{throw new Error('Unnötiger Zugriff auf abweichendes Produkt')},create:async()=>{throw new Error('Kein zweites Produkt anlegen')}}
  };
  eq(await ensurePromo('KOMPASS20',fake as never),'promo_correct','Rabatt-ID');
  eq(targets,['prod_dashboard'],'Tatsächliches Produkt statt interner Kennung');
});

Deno.test('Vorhandener Arbeitsbuch-Preis muss 9,99 EUR inklusive Steuer sein', async () => {
 const {ensurePrice}=await import('./billing.ts');
 const base={id:'price_existing',product:'prod_dashboard',currency:'eur',unit_amount:995,tax_behavior:'inclusive',recurring:null};
 const fake=(p:unknown)=>({prices:{list:async()=>({data:[p]})}} as never);
 eq(await ensurePrice('workbook',fake(base)),'price_existing','korrekter Preis');
 for(const p of [{...base,currency:'usd'},{...base,unit_amount:1999},{...base,tax_behavior:'exclusive'},{...base,recurring:{interval:'month'}}]){
  let rejected=false;
  try{await ensurePrice('workbook',fake(p));}catch(e){rejected=(e as HttpError).code==='price_configuration_mismatch';}
  eq(rejected,true,'falschen gespeicherten Preis sperren');
 }
});

Deno.test('Managed Payments verwendet ausschließlich die Standardtexte von Link', async () => {
 const { checkoutText } = await import('./billing.ts');
 eq(checkoutText(true, 'Eigener Text'), {}, 'Keine nicht unterstützten Zusatztexte');
 eq(checkoutText(false, 'Kündbar'), {custom_text:{submit:{message:'Kündbar'}}}, 'Standard-Checkout behält seinen Text');
});

Deno.test('White-Label-Checkout akzeptiert ausschließlich den bestätigten aktiven Monats-Preis', async () => {
 const module=await import('./billing.ts') as Record<string,unknown>;
 const candidate=module.ensureWhiteLabelPrice;
 eq(typeof candidate,'function','White-Label-Preisprüfung vorhanden');
 const ensureWhiteLabelPrice=candidate as (quote:Record<string,unknown>,stripe:unknown)=>Promise<string>;
 const quote={lookup:'gk_whitelabel_professional_monthly_eur',product:'gk_whitelabel_professional',currency:'EUR',regularAmount:7900};
 const base={id:'price_wl',active:true,product:'gk_whitelabel_professional',currency:'eur',unit_amount:7900,tax_behavior:'inclusive',recurring:{interval:'month',interval_count:1}};
 const fake=(price:unknown)=>({prices:{list:async()=>({data:price?[price]:[]})}});
 eq(await ensureWhiteLabelPrice(quote,fake(base)),'price_wl','richtiger Preis');
 for(const price of [null,{...base,active:false},{...base,product:'gk_plus'},{...base,currency:'usd'},{...base,unit_amount:3900},{...base,tax_behavior:'exclusive'},{...base,recurring:null},{...base,recurring:{interval:'year',interval_count:1}},{...base,recurring:{interval:'month',interval_count:2}}]){
  let code='';try{await ensureWhiteLabelPrice(quote,fake(price));}catch(e){code=(e as HttpError).code;}
  eq(code,'price_configuration_mismatch','falsche White-Label-Preisdefinition gesperrt');
 }
});

Deno.test('White-Label-Aktion wird serverseitig auf die erste EUR-Monatszahlung begrenzt', async () => {
 const module=await import('./billing.ts') as Record<string,unknown>;
 const candidate=module.ensureWhiteLabelOfferCoupon;eq(typeof candidate,'function','Aktionsprüfung vorhanden');
 const ensure=candidate as (quote:Record<string,unknown>,stripe:unknown)=>Promise<string|null>;
 const regular={plan:'professional',currency:'EUR',regularAmount:7900,amount:7900,discountPayments:0,product:'gk_whitelabel_professional',offer:null};
 eq(await ensure(regular,{}),null,'ohne Aktion kein Gutschein');
 let created:Record<string,unknown>|null=null;
 const fake={coupons:{retrieve:async()=>{throw new Error('missing')},create:async(p:Record<string,unknown>)=>{created=p;return{id:'gk_wl_professional_first_month_eur_2026'}}}};
 const offer={...regular,amount:3900,discountPayments:1,offer:{id:'black_friday_2026'}};
 eq(await ensure(offer,fake),'gk_wl_professional_first_month_eur_2026','Gutschein-ID');
 eq(created,{id:'gk_wl_professional_first_month_eur_2026',name:'White-Label Pro: 40 EUR erster Monat',amount_off:4000,currency:'eur',duration:'once',applies_to:{products:['gk_whitelabel_professional']}},'exakt einmalig 40 EUR Nachlass');
 eq(String((created as Record<string,unknown>|null)?.name??'').length<=40,true,'Gutscheinname muss Stripe-Limit einhalten');
 const stored={valid:true,amount_off:4000,currency:'eur',duration:'once'};
 eq(await ensure(offer,{coupons:{retrieve:async()=>stored}}),'gk_wl_professional_first_month_eur_2026','vorhandenen einmaligen Gutschein nutzen');
 let oldCode='';try{await ensure(offer,{coupons:{retrieve:async()=>({...stored,duration:'repeating',duration_in_months:12})}});}catch(e){oldCode=(e as HttpError).code;}
 eq(oldCode,'offer_configuration_mismatch','wiederkehrenden Gutschein gesperrt');
 for(const bad of [{...offer,plan:'business'},{...offer,currency:'USD'},{...offer,amount:3800},{...offer,discountPayments:12},{...offer,regularAmount:7800}]){
  let code='';try{await ensure(bad,fake);}catch(e){code=(e as HttpError).code;}eq(code,'offer_configuration_mismatch','falsche Aktion gesperrt');
 }
});

Deno.test('White-Label-Jahrespreis: nur der bestätigte Jahrestakt wird akzeptiert, Monatspreis nie für Jahr und umgekehrt', async () => {
 const module=await import('./billing.ts') as Record<string,unknown>;
 const ensureWhiteLabelPrice=module.ensureWhiteLabelPrice as (quote:Record<string,unknown>,stripe:unknown)=>Promise<string>;
 const quote={lookup:'gk_whitelabel_business_yearly_eur',product:'gk_whitelabel_business',currency:'EUR',regularAmount:219995,interval:'year'};
 const base={id:'price_wl_y',active:true,product:'gk_whitelabel_business',currency:'eur',unit_amount:219995,tax_behavior:'inclusive',recurring:{interval:'year',interval_count:1}};
 const fake=(price:unknown)=>({prices:{list:async()=>({data:price?[price]:[]})}});
 eq(await ensureWhiteLabelPrice(quote,fake(base)),'price_wl_y','richtiger Jahrespreis');
 for(const price of [null,{...base,unit_amount:199900},{...base,recurring:{interval:'month',interval_count:1}},{...base,recurring:{interval:'year',interval_count:5}},{...base,recurring:null},{...base,currency:'gbp'}]){
  let code='';try{await ensureWhiteLabelPrice(quote,fake(price));}catch(e){code=(e as HttpError).code;}
  eq(code,'price_configuration_mismatch','falscher Jahrespreis gesperrt');
 }
 // Ohne Angabe bleibt es der Monatspreis (bisheriges Verhalten).
 let code='';try{await ensureWhiteLabelPrice({...quote,interval:undefined},fake(base));}catch(e){code=(e as HttpError).code;}
 eq(code,'price_configuration_mismatch','Jahrespreis nie als Monatspreis');
});

Deno.test("Dollar-Preise: bestätigte Beträge, eigener Preis-Schlüssel, Euro unverändert, Schalter standardmäßig an, =0 nur Euro", () => {
  eq(Object.entries(USD_AMOUNTS).map(([k, v]) => `${k}:${v}`).join(" "), "plus_monthly:695 plus_yearly:5495 max_monthly:1495 max_yearly:10995 plus_5y:16995 plus_10y:27995 max_5y:32995 max_10y:54995 workbook:1195 report:1795", "Dan 14./18./19.12.2026");
  eq(priceOf("plus_yearly", "usd").lookup, "gk_plus_yearly_v2_usd", "Schlüssel");
  eq(priceOf("plus_yearly", "eur").amount, 4995, "Euro unverändert");
  eq(priceOf("workbook", "eur").lookup, "gk_workbook_de_eur", "Euro-Schlüssel unverändert");
  Deno.env.delete("USD_PRICES_ENABLED"); Deno.env.delete("REGIONAL_PRICES_ENABLED");
  eq(checkoutCurrency(undefined), "eur", "Standard");
  eq(checkoutCurrency("usd"), "usd", "ohne Schalter an (seit 19.12.2026)");
  let code = "";
  Deno.env.set("REGIONAL_PRICES_ENABLED", "0");
  try { checkoutCurrency("usd"); } catch (e) { code = (e as Error).message; }
  eq(code, "currency_unavailable", "mit Schalter 0 abgelehnt, nie still Euro");
  Deno.env.delete("REGIONAL_PRICES_ENABLED");
  Deno.env.set("USD_PRICES_ENABLED", "1");
  eq(checkoutCurrency("usd"), "usd", "mit Schalter");
  eq(checkoutCurrency("gbp"), "gbp", "Pfund mit Schalter (19.12.2026)");
  eq(checkoutCurrency("chf"), "chf", "Franken mit Schalter (19.12.2026)");
  try { code = ""; checkoutCurrency("jpy"); } catch (e) { code = (e as Error).message; }
  eq(code, "currency_unavailable", "andere Währung");
  try { code = ""; checkoutCurrency("cad"); } catch (e) { code = (e as Error).message; }
  eq(code, "currency_unavailable", "kanadische Dollar entfallen");
  Deno.env.delete("USD_PRICES_ENABLED");
});

const aboSub = (lookup: string, product: string) => ({ items: { data: [{ price: { lookup_key: lookup, product } }] } });

Deno.test("Stufen: jeder Katalog-Preis eines Abos wird als Abo seiner Stufe erkannt (Euro und Dollar), Fremdes nicht", () => {
  for (const item of ["plus_monthly", "plus_yearly", "max_monthly", "max_yearly"]) {
    for (const cur of ["eur", "usd"] as const) {
      const tier = item.startsWith("max") ? "max" : "plus";
      eq(appSubscriptionTier(aboSub(priceOf(item, cur).lookup, "gk_" + tier)), tier, item + " " + cur);
    }
  }
  eq(appSubscriptionTier(aboSub("gk_plus_monthly_eur", "gk_plus")), "plus", "altes Plus-Abo bleibt Plus");
  eq(appSubscriptionTier(aboSub("gk_max_monthly_eur", "gk_plus")), null, "Schlüssel und Produkt passen nicht");
  eq(appSubscriptionTier(aboSub("gk_whitelabel_business_yearly_eur", "gk_whitelabel_business")), null, "White-Label bleibt getrennt");
  eq(isPrivatePlusSubscription(aboSub("fremd", "gk_plus")), false, "fremder Schlüssel");
});

Deno.test("Stufen: höchste bezahlte Stufe gilt, Max-Jahr schlägt Plus-Abo, ohne Zahlung Free", () => {
  const end = new Date(Date.now() + 864e5), sub = (key: string) => ({ price_lookup_key: key, status: "active", interval: "month", current_period_end: end });
  const pass = (item: string) => ({ item, access_until: end });
  const tier = (l: Record<string, unknown>[], p: Record<string, unknown>[]) => { const e = entitlement(l, p); return `${e.active}:${e.tier}`; };
  eq(tier([sub("gk_plus_monthly_v2_eur")], []), "true:plus", "Plus-Abo");
  eq(tier([sub("gk_plus_monthly_v2_eur"), sub("gk_max_yearly_usd")], []), "true:max", "Max neben Plus");
  eq(tier([sub("gk_plus_yearly_v2_eur")], [pass("max_yearly")]), "true:max", "Max-Jahr");
  eq(tier([], [pass("plus_10y")]), "true:plus", "Plus-Pass");
  eq(tier([sub("gk_max_monthly_eur")], [pass("plus_10y")]), "true:max", "Max-Abo neben Pass");
  eq(tier([], []), "false:free", "nichts bezahlt");
});

Deno.test("Testtage: nur Plus, nie Max, nie Pässe, Arbeitsbuch oder Report", () => {
  eq(guestTrialDays("plus_monthly"), 7, "Plus Monat");
  eq(guestTrialDays("plus_yearly"), 7, "Plus Jahr");
  for (const item of ["max_monthly", "max_yearly", "plus_5y", "plus_10y", "workbook", "report", "", "constructor"]) eq(guestTrialDays(item), 0, "kein Test: " + item);
});
Deno.test("Kasse: Gast-Test hängt allein an guestTrialDays, und Max läuft nie über die Plus-Reservierung", async () => {
  const src = await Deno.readTextFile(new URL("../billing-checkout/index.ts", import.meta.url));
  if (!src.includes("trialDays = guestTrialDays(item)")) throw new Error("Gast-Test nicht an guestTrialDays gebunden");
  if (!/if \(\(isPlus \|\| isPassItem\(item\)\) && user && !guestPlus\) \{/.test(src)) throw new Error("Reservierung nur für Plus-Abos und Pässe");
  if (!src.includes("MAX_ENABLED")) throw new Error("Max-Schalter fehlt");
});

Deno.test("Preise je Währung (Dan, 19.12.2026): Pfund und Franken wie Euro, eigener Schlüssel, Max 5/10 Jahre auch per Karte", () => {
  for (const cur of ["gbp", "chf"] as const) {
    eq(priceOf("plus_monthly", cur).amount, 595, cur + " Plus Monat");
    eq(priceOf("plus_monthly", cur).lookup, "gk_plus_monthly_v2_" + cur, cur + " Schlüssel");
    eq(priceOf("max_10y", cur).amount, 49995, cur + " Max 10 Jahre");
    eq(priceOf("workbook", cur).lookup, "gk_workbook_de_" + cur, cur + " Arbeitsbuch");
  }
  eq(priceOf("max_5y", "eur").lookup, "gk_max_5y_eur", "Max 5 Jahre EUR");
  eq(priceOf("max_5y", "usd").amount, 32995, "Max 5 Jahre USD");
  if (catalogItem("max_5y") === null || catalogItem("max_10y") === null) throw new Error("Max-Pässe müssen per Karte kaufbar sein");
  eq(catalogItem("max_10y")!.c.product, "gk_max_pass", "eigenes Produkt");
  eq(["plus_5y", "plus_10y", "max_5y", "max_10y", "max_yearly", "plus_monthly", ""].map(isPassItem), [true, true, true, true, false, false, false], "Pass-Erkennung");
});

Deno.test("Krypto: gleicher Preis wie per Karte, nur Euro und Dollar", () => {
  eq(cryptoAmount("max_5y", "eur"), 29995, "Max 5 Jahre EUR");
  eq(cryptoAmount("max_10y", "eur"), 49995, "Max 10 Jahre EUR");
  eq(cryptoAmount("max_5y", "usd"), 32995, "Max 5 Jahre USD");
  eq(cryptoAmount("max_10y", "usd"), 54995, "Max 10 Jahre USD");
  eq(cryptoAmount("max_yearly", "eur"), 9995, "Max Jahr EUR unverändert");
  eq(cryptoAmount("plus_5y", "usd"), 16995, "Plus 5 Jahre USD unverändert");
  let code = "";
  try { cryptoAmount("plus_5y", "gbp"); } catch (e) { code = (e as Error).message; }
  eq(code, "currency_unavailable", "Krypto nicht in Pfund");
  eq(["max_yearly", "max_5y", "max_10y", "plus_5y", "max_monthly", ""].map(isMaxItem), [true, true, true, false, true, false], "Max-Erkennung");
});
Deno.test("Stufen: Max-Pass 5 und 10 Jahre gilt als Max mit richtiger Laufzeit", () => {
  const end = new Date(Date.now() + 864e5);
  const e5 = entitlement([], [{ item: "max_5y", access_until: end }]), e10 = entitlement([], [{ item: "max_10y", access_until: end }]);
  eq([e5.tier, e5.interval, e10.tier, e10.interval], ["max", "5y", "max", "10y"], "Max-Pässe");
  const mix = entitlement([], [{ item: "plus_10y", access_until: end }, { item: "max_5y", access_until: end }]);
  eq([mix.tier, mix.interval], ["max", "5y"], "Max schlägt Plus-Pass");
});
