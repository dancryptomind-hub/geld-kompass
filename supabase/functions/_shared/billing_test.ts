// Sicherheitstests der Billing-Helfer (CI: deno test). Kein Netz, keine Schlüssel nötig.
import { catalogItem, readJson, HttpError, cors, checkoutCurrency, priceOf, USD_AMOUNTS } from "./billing.ts";

function eq(a: unknown, b: unknown, msg: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg + ": " + JSON.stringify(a)); }

Deno.test("Katalog: nur eigene Einträge, keine Prototyp-Namen", () => {
  for (const bad of ["constructor", "__proto__", "toString", "hasOwnProperty", "", null, 5, {}]) eq(catalogItem(bad), null, "akzeptiert " + String(bad));
  eq(catalogItem("plus_monthly")?.c.amount, 499, "Preis Plus Monat");
  eq(catalogItem("plus_yearly")?.c.amount, 3900, "Preis Plus Jahr");
  eq(catalogItem("plus_5y")?.c.amount, 14900, "Preis Plus 5 Jahre");
  eq(catalogItem("plus_10y")?.c.amount, 24900, "Preis Plus 10 Jahre");
  eq(catalogItem("workbook")?.c.amount, 999, "Preis Arbeitsbuch");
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
    prices: {list: async()=>({data:[{id:'price_existing',product:'prod_dashboard',currency:'eur',unit_amount:999,tax_behavior:'inclusive',recurring:null}]})},
    promotionCodes: {list:async()=>({data:[]}),create:async()=>({id:'promo_correct'})},
    coupons: {retrieve:async()=>{throw new Error('missing')},create:async(p:{applies_to:{products:string[]}})=>{targets=p.applies_to.products;return {id:'coupon_correct'}}},
    products: {retrieve:async()=>{throw new Error('Unnötiger Zugriff auf abweichendes Produkt')},create:async()=>{throw new Error('Kein zweites Produkt anlegen')}}
  };
  eq(await ensurePromo('KOMPASS20',fake as never),'promo_correct','Rabatt-ID');
  eq(targets,['prod_dashboard'],'Tatsächliches Produkt statt interner Kennung');
});

Deno.test('Vorhandener Arbeitsbuch-Preis muss 9,99 EUR inklusive Steuer sein', async () => {
 const {ensurePrice}=await import('./billing.ts');
 const base={id:'price_existing',product:'prod_dashboard',currency:'eur',unit_amount:999,tax_behavior:'inclusive',recurring:null};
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
 const quote={lookup:'gk_whitelabel_business_yearly_eur',product:'gk_whitelabel_business',currency:'EUR',regularAmount:219900,interval:'year'};
 const base={id:'price_wl_y',active:true,product:'gk_whitelabel_business',currency:'eur',unit_amount:219900,tax_behavior:'inclusive',recurring:{interval:'year',interval_count:1}};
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

Deno.test("Dollar-Preise: bestätigte Beträge, eigener Preis-Schlüssel, Euro unverändert, ohne Schalter keine Dollar-Abrechnung", () => {
  eq(Object.entries(USD_AMOUNTS).map(([k, v]) => `${k}:${v}`).join(" "), "plus_monthly:599 plus_yearly:4499 plus_5y:16900 plus_10y:27900 workbook:1199 report:1799", "Dan 14.12.2026");
  eq(priceOf("plus_yearly", "usd").lookup, "gk_plus_yearly_usd", "Schlüssel");
  eq(priceOf("plus_yearly", "eur").amount, 3900, "Euro unverändert");
  eq(priceOf("workbook", "eur").lookup, "gk_workbook_de_eur", "Euro-Schlüssel unverändert");
  Deno.env.delete("USD_PRICES_ENABLED");
  eq(checkoutCurrency(undefined), "eur", "Standard");
  let code = "";
  try { checkoutCurrency("usd"); } catch (e) { code = (e as Error).message; }
  eq(code, "currency_unavailable", "ohne Schalter abgelehnt, nie still Euro");
  Deno.env.set("USD_PRICES_ENABLED", "1");
  eq(checkoutCurrency("usd"), "usd", "mit Schalter");
  try { code = ""; checkoutCurrency("chf"); } catch (e) { code = (e as Error).message; }
  eq(code, "currency_unavailable", "andere Währung");
  Deno.env.delete("USD_PRICES_ENABLED");
});
