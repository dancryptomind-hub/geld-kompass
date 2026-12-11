// Beispielrechnung der Partner-Seite: rechnet ausschließlich mit den echten Regeln und Preisen
// (whitelabel-partner-policy.mjs, whitelabel-policy.mjs). Kein Verdienstversprechen.
import {PARTNER_POLICY,PLUS_PRICES_EUR,tierForCustomerRank,calculateCommissionMinor,commissionBasisMinor,extractInvoiceNetMinor,canReferWhiteLabel} from '/whitelabel-partner-policy.mjs';
import {MARKETS,ANNUAL_PRICES} from '/whitelabel-policy.mjs';
const root=document.getElementById('pcApp'),EN=document.getElementById('partnerCalc')?.dataset.lang==='en';
if(root){
 const money=c=>new Intl.NumberFormat(EN?'en-GB':'de-DE',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2}).format(c/100);
 const L=EN?{start:'New customers already confirmed',am:'App plan · monthly',ay:'App plan · annual',wlLocked:'White-label unlocks from tier 3 (51 confirmed customers). Move the sliders above to see it open up.',pm:'Professional · monthly',py:'Professional · annual',bm:'Business · monthly',by:'Business · annual',referrals:'referrals',
  total:'Example total',per:'Rate',pay:'paid invoices',note:'Example calculation, not a promise of income. Assumes the paid amount equals the net amount (no VAT deducted), regular prices without promotions, and every referral stays confirmed after the 30-day review. Your rate follows your number of confirmed new customers, deal by deal, never retroactively. Commission is released after 30 days and paid out monthly.',plus:'',inv:'invoice',invs:'invoices'}
  :{start:'Bereits bestätigte Neukunden',am:'App-Abo · monatlich',ay:'App-Abo · jährlich',wlLocked:'White-Label wird ab Stufe 3 freigeschaltet (51 bestätigte Kunden). Bewege die Regler oben, dann öffnet es sich.',pm:'Professional · monatlich',py:'Professional · jährlich',bm:'Business · monatlich',by:'Business · jährlich',referrals:'Empfehlungen',
  total:'Beispiel-Summe',per:'Satz',pay:'bezahlte Rechnungen',note:'Beispielrechnung, kein Einkommensversprechen. Annahme: Der bezahlte Betrag entspricht dem Nettobetrag (keine Umsatzsteuer abgezogen), reguläre Preise ohne Aktionen, und jede Empfehlung bleibt nach der 30-Tage-Prüfung bestätigt. Dein Satz richtet sich nach der Zahl deiner bestätigten Neukunden, Abschluss für Abschluss, nie rückwirkend. Die Provision wird nach 30 Tagen freigegeben und monatlich ausgezahlt.',plus:'',inv:'Rechnung',invs:'Rechnungen'};
 const products=[
  {id:'am',label:L.am,interval:'month',price:PLUS_PRICES_EUR.month,app:true},
  {id:'ay',label:L.ay,interval:'year',price:PLUS_PRICES_EUR.year,app:true},
  {id:'pm',label:L.pm,interval:'month',price:MARKETS.EUR[0]},
  {id:'py',label:L.py,interval:'year',price:ANNUAL_PRICES.EUR.professional},
  {id:'bm',label:L.bm,interval:'month',price:MARKETS.EUR[1]},
  {id:'by',label:L.by,interval:'year',price:ANNUAL_PRICES.EUR.business}];
 const state={start:0,am:2,ay:0,pm:0,py:0,bm:0,by:0};
 const inputs={};
 const out=document.createElement('div');out.setAttribute('aria-live','polite');
 const rows=[['start',L.start,0,260],...products.map(p=>[p.id,p.label+' · '+money(p.price),0,p.app?60:10])];
 for(const [id,label,min,max] of rows){
  const row=document.createElement('div');row.className='eb-pc-row';
  const lab=document.createElement('label');lab.htmlFor='pc-'+id;lab.textContent=label;
  const inp=document.createElement('input');inp.type='range';inp.id='pc-'+id;inp.min=min;inp.max=max;inp.value=state[id];inp.step=1;
  const val=document.createElement('output');val.htmlFor='pc-'+id;val.id='pcv-'+id;val.textContent=state[id];
  inp.addEventListener('input',()=>{state[id]=Number(inp.value);val.textContent=inp.value;render();});
  row.append(lab,inp,val);root.append(row);inputs[id]=inp;
 }
 root.append(out);
 const note=document.createElement('p');note.className='eb-pt-note';note.id='pcNote';note.textContent=L.note+' '+L.plus;root.append(note);
 // Reihenfolge der Abschlüsse: wie aufgelistet; jeder Abschluss bekommt den Satz seines Ranges.
 function compute(){
  let rank=state.start;const lines=[];let total=0;
  const appCount=state.am+state.ay;
  const wlOpen=canReferWhiteLabel({confirmedCustomersCount:state.start+appCount});
  for(const p of products){
   if(!p.app&&!wlOpen){lines.push({id:p.id,label:p.label,count:0,payments:PARTNER_POLICY.maxPaidPayments[p.interval],minor:0,rates:[],locked:true});continue;}
   let sum=0,rates=[];const payments=PARTNER_POLICY.maxPaidPayments[p.interval];
   const net=extractInvoiceNetMinor({status:'paid',amount_paid:p.price}).netMinor;
   for(let i=0;i<state[p.id];i++){
    rank+=1;const rate=tierForCustomerRank(rank).rateBps;rates.push(rate);
    sum+=payments*calculateCommissionMinor(commissionBasisMinor(net,p.interval),rate);
   }
   lines.push({id:p.id,label:p.label,count:state[p.id],payments,minor:sum,rates});total+=sum;
  }
  return {lines,total,wlOpen};
 }
 function render(){
  const {lines,total,wlOpen}=compute();
  for(const p of products)if(!p.app)inputs[p.id].disabled=!wlOpen;
  const max=Math.max(1,...lines.map(l=>l.minor));
  out.replaceChildren();
  const t=document.createElement('div');t.className='eb-pc-total';t.id='pcTotal';t.textContent=L.total+': '+money(total);out.append(t);
  const bars=document.createElement('div');bars.className='eb-pc-bars';
  for(const l of lines){
   const row=document.createElement('div');row.className='eb-pc-bar';row.dataset.id=l.id;
   if(l.locked){continue;}
   const a=document.createElement('span');
   const rateTxt=l.rates.length?(' · '+[...new Set(l.rates)].map(r=>(r/100)+(EN?'%':' %')).join('/')):'';
   a.textContent=l.label+' ('+l.count+' '+L.referrals+', '+l.payments+' '+(l.payments===1?L.inv:L.invs)+')'+rateTxt;
   const b=document.createElement('span');const i=document.createElement('i');i.style.width=Math.round(l.minor/max*100)+'%';b.append(i);
   const c=document.createElement('span');c.textContent=money(l.minor);
   row.append(a,b,c);bars.append(row);
  }
  out.append(bars);
  if(!wlOpen){const w=document.createElement('p');w.className='eb-pt-note';w.id='pcLocked';w.textContent=L.wlLocked;out.append(w);}
 }
 render();
}
