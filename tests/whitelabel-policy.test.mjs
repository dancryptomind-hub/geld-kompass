import {strict as a} from 'node:assert';
import * as policy from '../whitelabel-policy.mjs';
const {offerAt,currencyForCountry,quote,catalog,isPrivatePlusSubscription}=policy;
const at=s=>Date.parse(s);
for(const [time,expected] of [
 ['2026-11-26T22:59:59.999Z',null],['2026-11-26T23:00:00.000Z','black_friday_2026'],
 ['2026-12-07T22:59:59.999Z','black_friday_2026'],['2026-12-07T23:00:00.000Z',null],
 ['2026-12-19T22:59:59.999Z',null],['2026-12-19T23:00:00.000Z',null],
 ['2027-01-01T22:59:59.999Z',null],['2027-01-01T23:00:00.000Z',null]])a.equal(offerAt(at(time))?.id||null,expected,time);
// Dan, 19.12.2026: EU = EUR, UK = GBP, Schweiz = CHF, alle anderen (auch Kanada und unbekannt) = USD.
for(const [cc,c] of Object.entries({DE:'EUR',AT:'EUR',LU:'EUR',FR:'EUR',IE:'EUR',PL:'EUR',SE:'EUR',CH:'CHF',GB:'GBP',CA:'USD',US:'USD',AE:'USD',TH:'USD',NO:'USD',GE:'USD'}))a.equal(currencyForCountry(cc),c,cc);
a.equal(currencyForCountry(undefined),'USD','unbekannt');
const expected={EUR:[7995,19995,39995],GBP:[7995,19995,39995],CHF:[7995,19995,39995],USD:[8995,21995,44995]};
for(const [c,prices] of Object.entries(expected))for(const [i,p] of ['professional','business','agency'].entries()){
 a.equal(quote(p,c,at('2026-12-10T00:00:00Z')).amount,prices[i]);
 const q=quote(p,c,at('2026-11-28T12:00:00Z'));a.equal(q.amount,c==='EUR'&&i===0?3900:prices[i]);a.equal(q.discountPayments,c==='EUR'&&i===0?1:0);a.equal(q.from,i===2);
}
a.throws(()=>quote('professional','AUD'));a.throws(()=>quote('__proto__','EUR'));a.throws(()=>offerAt(NaN));
const wrap=(product,lookup)=>({items:{data:[{price:{product,lookup_key:lookup}}]}});
a.equal(isPrivatePlusSubscription(wrap('gk_plus','gk_plus_monthly_eur')),true);
a.equal(isPrivatePlusSubscription(wrap('gk_plus','gk_plus_monthly_v2_eur')),true);
a.equal(isPrivatePlusSubscription(wrap('gk_plus','gk_plus_yearly_v2_eur')),true);
a.equal(isPrivatePlusSubscription(wrap('gk_plus','gk_plus_yearly_eur')),true);
a.equal(isPrivatePlusSubscription(wrap('gk_max','gk_max_yearly_usd')),true);
a.equal(isPrivatePlusSubscription(wrap('gk_plus','gk_max_yearly_usd')),false);
a.equal(isPrivatePlusSubscription(wrap('gk_whitelabel_professional','gk_plus_monthly_eur')),false);
a.equal(isPrivatePlusSubscription(wrap('gk_whitelabel_business','gk_whitelabel_business_monthly_eur')),false);

a.equal(typeof policy.checkoutQuote,'function','server checkout quote must exist');
const checkoutExpected={
 professional:{limit:3,product:'gk_whitelabel_professional',EUR:7995,GBP:7995,CHF:7995,USD:8995},
 business:{limit:10,product:'gk_whitelabel_business',EUR:19995,GBP:19995,CHF:19995,USD:21995}
};
for(const [plan,rule] of Object.entries(checkoutExpected))for(const currency of ['EUR','GBP','CHF','USD']){
 const q=policy.checkoutQuote(plan,currency,Date.parse('2026-12-10T12:00:00Z'));
 a.deepEqual(q,{plan,currency,interval:'month',amount:rule[currency],regularAmount:rule[currency],discountPayments:0,taxBehavior:'inclusive',offer:null,domainLimit:rule.limit,product:rule.product,lookup:`gk_whitelabel_${plan}_monthly_${currency.toLowerCase()}`});
}
a.throws(()=>policy.checkoutQuote('agency','EUR',Date.now()),/invalid_selection/);
const seasonal=policy.checkoutQuote('professional','EUR',Date.parse('2026-11-30T12:00:00Z'));
a.equal(seasonal.amount,3900);a.equal(seasonal.regularAmount,7995);a.equal(seasonal.discountPayments,1);a.equal(seasonal.domainLimit,3);
a.equal(isPrivatePlusSubscription({metadata:{gk_user:'spoofed'},items:{data:[]}}),false);
const near=catalog(at('2026-12-07T22:59:50Z'));a.equal(near.validUntil,'2026-12-07T23:00:00.000Z');a.equal(near.checkoutEnabled,false);
// Jahreslizenz (Dan, 11.12.2026): 899,95 EUR / 2.199,95 EUR, nur EUR, nie Aktion, Agency nie automatisch.
for(const [plan,amount,limit] of [['professional',89995,3],['business',219995,10]]){
 for(const when of ['2026-12-10T12:00:00Z','2026-11-30T12:00:00Z','2026-12-25T12:00:00Z']){
  const y=policy.checkoutQuote(plan,'EUR',Date.parse(when),'year');
  a.deepEqual(y,{plan,currency:'EUR',interval:'year',amount,regularAmount:amount,discountPayments:0,taxBehavior:'inclusive',offer:null,domainLimit:limit,product:`gk_whitelabel_${plan}`,lookup:`gk_whitelabel_${plan}_yearly_eur`},when);
 }
 // Pfund und Franken (19.12.2026): dieselbe Zahl wie Euro. Kanadische Dollar gibt es nicht mehr.
 for(const currency of ['GBP','CHF'])a.equal(policy.checkoutQuote(plan,currency,Date.now(),'year').lookup,`gk_whitelabel_${plan}_yearly_${currency.toLowerCase()}`,currency+' Jahr');
 for(const currency of ['GBP','CHF'])a.equal(policy.checkoutQuote(plan,currency,Date.now(),'year').amount,amount,currency+' Jahr Betrag');
 a.throws(()=>policy.checkoutQuote(plan,'CAD',Date.now(),'year'),/invalid_selection/,'CAD gibt es nicht mehr');
 a.throws(()=>policy.checkoutQuote(plan,'CAD',Date.now(),'month'),/invalid_selection/,'CAD gibt es nicht mehr');
 // Dollar-Jahreslizenz (14.12.2026); der Server gibt sie nur mit dem Dollar-Schalter frei.
 a.equal(policy.checkoutQuote(plan,'USD',Date.now(),'year').amount,plan==='professional'?99995:239995,'USD Jahr');
}
a.throws(()=>policy.checkoutQuote('agency','EUR',Date.now(),'year'),/invalid_selection/);
a.throws(()=>policy.checkoutQuote('professional','EUR',Date.now(),'five_years'),/invalid_selection/);
a.equal(policy.checkoutQuote('professional','EUR',Date.parse('2026-12-25T12:00:00Z')).amount,7995,'Keine Weihnachtsaktion mehr (Dan, 19.12.2026)');
a.equal(policy.checkoutQuote('professional','EUR',Date.parse('2026-12-25T12:00:00Z'),'year').amount,89995,'Aktion nie auf der Jahreslizenz');
a.equal(policy.checkoutQuote('professional','EUR',Date.parse('2026-12-10T12:00:00Z')).amount,7995,'Aktion nie Normalpreis');
a.equal(policy.quote('agency','EUR').from,true);a.equal(policy.quote('agency','EUR').amount,39995);
console.log('Policy: 8 time boundaries, 10 countries, 30 price/promotion cases, 5 product isolation cases passed. No Stripe billing simulation.');

// Angebotsfenster: Zeitzone Genf, jedes Fenster mit eigenen Texten (DE/EN), keine Überschneidung.
{
 const { WINDOWS, catalog } = await import('../whitelabel-policy.mjs');
 const ids = new Set();
 let previousEnd = 0;
 for (const w of [...WINDOWS].sort((x, y) => Date.parse(x.start) - Date.parse(y.start))) {
  a.ok(!ids.has(w.id), 'unique window id ' + w.id); ids.add(w.id);
  a.ok(Date.parse(w.start) < Date.parse(w.end), w.id + ' starts before it ends');
  a.ok(Date.parse(w.start) >= previousEnd, w.id + ' must not overlap');
  previousEnd = Date.parse(w.end);
  for (const field of ['title', 'badge']) for (const lang of ['de', 'en']) a.ok(String(w[field]?.[lang] || '').length > 2, w.id + ' ' + field + ' ' + lang);
 }
 const live = catalog(Date.parse('2026-12-01T12:00:00Z')).offer;
 a.equal(live.timezone, 'Europe/Zurich');
 a.equal(live.badge.en, 'Black Friday');
 a.equal(catalog(Date.parse('2026-12-10T12:00:00Z')).offer, null);
}
