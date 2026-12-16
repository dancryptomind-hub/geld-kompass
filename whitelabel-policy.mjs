// Jahreslizenz (Dan, 11.12.2026): nur EUR, normales Stripe-Abo mit jährlicher Abbuchung, jederzeit kündbar.
// Andere Währungen haben noch keinen Jahrespreis. Agency & Reseller wird nie automatisch verkauft.
export const ANNUAL_PRICES = Object.freeze({EUR:Object.freeze({professional:89900,business:219900})});
export const INTERVALS = Object.freeze(['month','year']);
// Confirmed fixed monthly market prices. Amounts are in currency minor units.
export const MARKETS = Object.freeze({EUR:[7900,19900,39900],GBP:[7900,19900,39900],CHF:[7900,19900,39900],USD:[8900,21900,44900],CAD:[11900,29900,59900]});
// Angebotsfenster: EIN neuer Eintrag genügt, um eine weitere Aktion (z. B. Ostern) anzuzeigen. Beginn und Ende in UTC;
// Anzeige und Ablauf richten sich nach der Zeit in Genf (Europe/Zurich, im Winter UTC+1, im Sommer UTC+2).
export const OFFER_TIMEZONE='Europe/Zurich';
export const PROFESSIONAL_EUR_OFFER_AMOUNT=3900;
export const OFFER_DISCOUNT_PAYMENTS=1;
export function annualPrepayAmount(regularAmount,firstPayment=regularAmount){
 return regularAmount*11+firstPayment;
}
export const WINDOWS = Object.freeze([
 {id:'black_friday_2026',start:'2026-11-26T23:00:00Z',end:'2026-12-07T23:00:00Z',label:'Black Friday',endDate:'07.12.2026',
  title:{de:'Black-Friday-Angebot',en:'Black Friday offer'},badge:{de:'Black Friday',en:'Black Friday'}},
 {id:'christmas_2026',start:'2026-12-19T23:00:00Z',end:'2027-01-01T23:00:00Z',label:'Christmas Special',endDate:'01.01.2027',
  title:{de:'Weihnachts-Angebot',en:'Christmas offer'},badge:{de:'Weihnachts-Edition',en:'Christmas Edition'}}
]);
export function offerAt(now) {
 const n=Number(now); if(!Number.isFinite(n)) throw new Error('invalid_time');
 return WINDOWS.find(w=>n>=Date.parse(w.start)&&n<Date.parse(w.end))||null;
}
export function currencyForCountry(country){
 return ({DE:'EUR',AT:'EUR',LU:'EUR',CH:'CHF',GB:'GBP',CA:'CAD',US:'USD',AE:'USD'})[String(country||'').toUpperCase()]||'EUR';
}
export function catalog(now=Date.now()) {
 const offer=offerAt(now);
 return {version:1,generatedAt:new Date(now).toISOString(),validUntil:new Date(Math.min(now+60000,offer?Date.parse(offer.end):Infinity)).toISOString(),prices:MARKETS,annualPrices:ANNUAL_PRICES,taxBehavior:'inclusive',checkoutEnabled:false,
 offer:offer?{...offer,currency:'EUR',plan:'professional',amount:PROFESSIONAL_EUR_OFFER_AMOUNT,regularAmount:MARKETS.EUR[0],monthlyPayments:OFFER_DISCOUNT_PAYMENTS,timezone:OFFER_TIMEZONE}:null};
}
export function quote(plan,currency,now=Date.now()) {
 if(!['professional','business','agency'].includes(plan)||!Object.hasOwn(MARKETS,currency))throw new Error('invalid_selection');
 const regular=MARKETS[currency][['professional','business','agency'].indexOf(plan)];
 const offer=plan==='professional'&&currency==='EUR'?offerAt(now):null;
 return {plan,currency,regularAmount:regular,amount:offer?PROFESSIONAL_EUR_OFFER_AMOUNT:regular,discountPayments:offer?OFFER_DISCOUNT_PAYMENTS:0,from:plan==='agency',taxBehavior:'inclusive',offer};
}
export function checkoutQuote(plan,currency,now=Date.now(),interval='month') {
 if(!['professional','business'].includes(plan)||!Object.hasOwn(MARKETS,currency)||!INTERVALS.includes(interval))throw new Error('invalid_selection');
 const yearly=interval==='year';
 if(yearly&&!ANNUAL_PRICES[currency]?.[plan])throw new Error('invalid_selection');
 // Die Aktion gilt nur für den ersten Monat eines Monatsabos, nie für die Jahreslizenz.
 const q=yearly?null:quote(plan,currency,now);
 const regularAmount=yearly?ANNUAL_PRICES[currency][plan]:q.regularAmount;
 return {plan,currency,interval,amount:yearly?regularAmount:q.amount,regularAmount,discountPayments:yearly?0:q.discountPayments,taxBehavior:'inclusive',offer:yearly?null:q.offer,domainLimit:plan==='professional'?3:10,product:`gk_whitelabel_${plan}`,lookup:`gk_whitelabel_${plan}_${yearly?'yearly':'monthly'}_${currency.toLowerCase()}`};
}
// Explicit allowlist: foreign subscriptions must never be imported into private Plus.
export function isPrivatePlusSubscription(sub){
 const items=sub?.items?.data;
 return Array.isArray(items)&&items.length===1&&['gk_plus_monthly_eur','gk_plus_yearly_eur'].includes(items[0]?.price?.lookup_key)&&
 (typeof items[0].price.product==='string'?items[0].price.product:items[0].price.product?.id)==='gk_plus';
}
