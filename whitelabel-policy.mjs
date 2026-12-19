// Jahreslizenz (Dan, 11.12.2026): EUR, dazu USD hinter dem Dollar-Schalter (14.12.2026), normales Stripe-Abo mit jährlicher Abbuchung, jederzeit kündbar.
// Pfund und Franken (Dan, 19.12.2026): dieselbe Zahl wie Euro. Agency & Reseller wird nie automatisch verkauft.
export const ANNUAL_PRICES = Object.freeze({EUR:Object.freeze({professional:89900,business:219900}),GBP:Object.freeze({professional:89900,business:219900}),CHF:Object.freeze({professional:89900,business:219900}),USD:Object.freeze({professional:99900,business:239900})});
export const INTERVALS = Object.freeze(['month','year']);
// Confirmed fixed monthly market prices. Amounts are in currency minor units.
// Kanada zahlt seit 19.12.2026 in US-Dollar (Dan); kanadische Dollar entfallen.
export const MARKETS = Object.freeze({EUR:[7900,19900,39900],GBP:[7900,19900,39900],CHF:[7900,19900,39900],USD:[8900,21900,44900]});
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
// Währung nach Land (Dan, 19.12.2026): Euro für die EU (dazu Deutschland und Österreich), Pfund für UK, Franken für die Schweiz, Dollar für alle anderen.
export const EU_COUNTRIES = Object.freeze(['AT','BE','BG','CY','CZ','DE','DK','EE','ES','FI','FR','GR','HR','HU','IE','IT','LT','LU','LV','MT','NL','PL','PT','RO','SE','SI','SK']);
export function currencyForCountry(country){
 const c=String(country||'').toUpperCase();
 return c==='GB'?'GBP':c==='CH'?'CHF':EU_COUNTRIES.includes(c)?'EUR':'USD';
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
// Explicit allowlist: foreign subscriptions must never be imported into private Plus/Max.
// Preis-Schlüssel je Stufe. Die alten Plus-Schlüssel (4,99 € / 39 €) bleiben gültig, damit laufende Abos Plus behalten.
export const APP_SUB_LOOKUPS = Object.freeze({
 plus:Object.freeze(['gk_plus_monthly_eur','gk_plus_yearly_eur',...['eur','gbp','chf','usd'].flatMap(c=>['gk_plus_monthly_v2_'+c,'gk_plus_yearly_v2_'+c])]),
 max:Object.freeze(['eur','gbp','chf','usd'].flatMap(c=>['gk_max_monthly_'+c,'gk_max_yearly_'+c]))
});
export const lookupTier = (lookup) => APP_SUB_LOOKUPS.max.includes(lookup) ? 'max' : APP_SUB_LOOKUPS.plus.includes(lookup) ? 'plus' : null;
export function appSubscriptionTier(sub){
 const items=sub?.items?.data;
 if(!Array.isArray(items)||items.length!==1)return null;
 const tier=lookupTier(items[0]?.price?.lookup_key);
 const product=typeof items[0]?.price?.product==='string'?items[0].price.product:items[0]?.price?.product?.id;
 return tier&&product===(tier==='max'?'gk_max':'gk_plus')?tier:null;
}
// Name aus der Zeit vor Max: meint jedes private App-Abo (Plus oder Max).
export const isPrivatePlusSubscription = (sub) => appSubscriptionTier(sub)!==null;
