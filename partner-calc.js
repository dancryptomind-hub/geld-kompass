// Beispielrechnung der Partner-Seite: ein Regler, eine Auswahl, echte Preise, Sätze und Regeln
// (whitelabel-partner-policy.mjs, whitelabel-policy.mjs). Kein Verdienstversprechen.
import {PARTNER_POLICY,PARTNER_TIERS,PLUS_PRICES_EUR,WHITELABEL_MIN_TIER_INDEX,tierForCustomerRank,partnerStageNumber,calculateCommissionMinor,commissionBasisMinor,extractInvoiceNetMinor} from '/whitelabel-partner-policy.mjs';
import {MARKETS,ANNUAL_PRICES} from '/whitelabel-policy.mjs';
const root=document.getElementById('pcApp'),EN=document.getElementById('partnerCalc')?.dataset.lang==='en';
if(root){
 const T=EN?{
  q:'How many customers do you win in 12 months?',unit:'customers',mix:'What do you recommend?',app:'App plan only',wl:'App plan + White-Label',
  lock:'White-Label is unlocked from tier 3 (51 confirmed customers). Choose 51 or more customers to try it.',
  big:'Example commission from these customers',stage:'With {n} customers you reach tier {k} ({r}). Every customer counts at the tier of his or her rank: customers 1–25 at 10%, 26–50 at 12%, 51–100 at 15%, 101–250 at 18%, from 251 at 20%.',avg:'about {x} per month on average over 12 months',zero:'Choose a number of customers to see an example.',
  assume:'Change assumptions',asm:'Assumptions',yearly:'Share of annual plans (%)',wlShare:'Share of White-Label among customers from number 51 (%)',
  asmNote:'Customers are won evenly over 12 months. White-Label: 80% Professional, 20% Business. Regular prices, no promotions.',
  ladder:'Your growth ladder',tier:'Tier',left:'{n} more customers to tier {t}',reached:'reached',here:'you are here',wlTag:'White-Label unlocked',
  chart:'Commission by month of payment',after:'later',month:'Month',
  note:'Example calculation, not a promise of income. Net amounts excluding VAT. Commission is released after a 30-day review and counts for the first 3 monthly invoices or the first annual invoice per customer. The rate follows your number of confirmed customers, deal by deal, never retroactively.'
 }:{
  q:'Wie viele Kunden gewinnst du in 12 Monaten?',unit:'Kunden',mix:'Was empfiehlst du?',app:'Nur App-Abo',wl:'App-Abo + White-Label',
  lock:'White-Label wird ab Stufe 3 freigeschaltet (51 bestätigte Kunden). Wähle 51 oder mehr Kunden, um es auszuprobieren.',
  big:'Beispiel-Provision aus diesen Kunden',stage:'Mit {n} Kunden erreichst du Stufe {k} ({r}). Jeder Kunde zählt mit der Stufe seines Rangs: Kunde 1–25 mit 10 %, 26–50 mit 12 %, 51–100 mit 15 %, 101–250 mit 18 %, ab 251 mit 20 %.',avg:'im Schnitt etwa {x} pro Monat über 12 Monate',zero:'Wähle eine Kundenzahl, dann siehst du ein Beispiel.',
  assume:'Annahmen ändern',asm:'Annahmen',yearly:'Anteil Jahresabos (%)',wlShare:'Anteil White-Label an den Kunden ab Nummer 51 (%)',
  asmNote:'Die Kunden kommen gleichmäßig über 12 Monate. White-Label: 80 % Professional, 20 % Business. Reguläre Preise, keine Aktionen.',
  ladder:'Deine Wachstumsleiter',tier:'Stufe',left:'noch {n} Kunden bis Stufe {t}',reached:'erreicht',here:'hier bist du',wlTag:'White-Label frei',
  chart:'Provision nach Zahlungsmonat',after:'später',month:'Monat',
  note:'Beispielrechnung, kein Einkommensversprechen. Nettobeträge ohne Umsatzsteuer. Die Provision wird nach 30 Tagen Prüfung freigegeben und zählt für die ersten 3 Monatsrechnungen oder die erste Jahresrechnung je Kunde. Dein Satz folgt der Zahl deiner bestätigten Kunden, Abschluss für Abschluss, nie rückwirkend.'
 };
 const fmt=new Intl.NumberFormat(EN?'en-GB':'de-DE',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2});
 const fmt0=new Intl.NumberFormat(EN?'en-GB':'de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:0});
 const money=c=>Math.abs(c)>=10000?fmt0.format(c/100):fmt.format(c/100);
 const P={appM:PLUS_PRICES_EUR.month,appY:PLUS_PRICES_EUR.year,proM:MARKETS.EUR[0],proY:ANNUAL_PRICES.EUR.professional,bizM:MARKETS.EUR[1],bizY:ANNUAL_PRICES.EUR.business};
 const state={n:100,mix:'app',yearly:30,wlShare:20};
 const WL_FROM=PARTNER_TIERS[WHITELABEL_MIN_TIER_INDEX-1].minCustomers; // erster Kunde der Stufe 3
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 // Rechenkern: Kunde k bekommt seinen Satz nach Rang k; Monat = gleichmäßig über 12 Monate verteilt.
 function compute(s){
  const n=s.n,months=new Array(14).fill(0);let total=0;
  const y=s.yearly/100,w=s.wlShare/100;let wlIdx=0;
  for(let k=1;k<=n;k++){
   const rate=tierForCustomerRank(k).rateBps;
   const yearly=Math.floor(k*y)>Math.floor((k-1)*y);
   let price,interval;
   if(s.mix==='wl'&&k>=WL_FROM&&Math.floor((k-WL_FROM+1)*w)>Math.floor((k-WL_FROM)*w)){
    wlIdx++;const biz=Math.floor(wlIdx*0.2)>Math.floor((wlIdx-1)*0.2);
    price=biz?(yearly?P.bizY:P.bizM):(yearly?P.proY:P.proM);
   }else price=yearly?P.appY:P.appM;
   interval=yearly?'year':'month';
   const net=extractInvoiceNetMinor({status:'paid',amount_paid:price}).netMinor;
   const per=calculateCommissionMinor(commissionBasisMinor(net,interval),rate);
   const count=PARTNER_POLICY.maxPaidPayments[interval];
   const m0=Math.ceil(k*12/n);
   for(let i=0;i<count;i++){const m=m0+(interval==='month'?i:0);if(i>0&&interval==='year')break;months[m>12?13:m]+=per;total+=per;}
  }
  return {total,months};
 }
 // ---- Aufbau ----
 const wrap=el('div','eb-pc');root.append(wrap);
 const qLab=el('label','eb-pc-q',T.q);qLab.htmlFor='pcN';
 const big=el('div','eb-pc-big');
 const num=el('input','eb-pc-num');num.type='number';num.id='pcNnum';num.min=0;num.max=300;num.step=1;num.inputMode='numeric';num.setAttribute('aria-label',T.q);
 big.append(num,el('span','eb-pc-unit',T.unit));
 const range=el('input','eb-pc-range');range.type='range';range.id='pcN';range.min=0;range.max=300;range.step=1;
 const chips=el('div','eb-pc-chips');chips.setAttribute('role','group');
 for(const v of [10,25,50,100,250]){const b=el('button','eb-pc-chip',String(v));b.type='button';b.addEventListener('click',()=>{state.n=v;sync();});chips.append(b);}
 const mixLab=el('div','eb-pc-q',T.mix);mixLab.id='pcMixLab';
 const seg=el('div','eb-pc-seg');seg.setAttribute('role','radiogroup');seg.setAttribute('aria-labelledby','pcMixLab');
 const bApp=el('button','eb-pc-segb gk-i gk-i-phone',T.app),bWl=el('button','eb-pc-segb gk-i gk-i-shield',T.wl);
 for(const [b,v] of [[bApp,'app'],[bWl,'wl']]){b.type='button';b.setAttribute('role','radio');b.dataset.mix=v;b.addEventListener('click',()=>{if(b.disabled)return;state.mix=v;sync();});seg.append(b);}
 const lockNote=el('p','eb-pc-hint');lockNote.id='pcLock';lockNote.textContent=T.lock;
 const det=el('details','eb-pc-det');const sum=el('summary',null,T.assume);det.append(sum);
 const fields=el('div','eb-pc-fields');
 const mkField=(id,label,key)=>{const l=el('label',null,label);l.htmlFor=id;const i=el('input');i.type='number';i.id=id;i.min=0;i.max=100;i.step=1;i.inputMode='numeric';i.addEventListener('input',()=>{state[key]=Math.max(0,Math.min(100,Number(i.value)||0));render();});fields.append(l,i);return i;};
 const iY=mkField('pcYearly',T.yearly,'yearly'),iW=mkField('pcWlShare',T.wlShare,'wlShare');
 det.append(fields,el('p','eb-pc-note',T.asmNote));
 const out=el('div','eb-pc-out');out.setAttribute('aria-live','polite');
 wrap.append(qLab,big,range,chips,mixLab,seg,lockNote,det,out);
 const note=el('p','eb-pc-note',T.note);note.id='pcNote';root.append(note);
 num.addEventListener('input',()=>{state.n=Math.max(0,Math.min(300,Math.floor(Number(num.value)||0)));range.value=state.n;render();});
 range.addEventListener('input',()=>{state.n=Number(range.value);num.value=state.n;render();});
 function sync(){num.value=state.n;range.value=state.n;iY.value=state.yearly;iW.value=state.wlShare;render();}
 function render(){
  const wlOk=state.n>=WL_FROM;
  if(!wlOk&&state.mix==='wl')state.mix='app';
  bWl.disabled=!wlOk;bWl.setAttribute('aria-disabled',String(!wlOk));lockNote.hidden=wlOk;iW.disabled=state.mix!=='wl';
  for(const b of [bApp,bWl])b.setAttribute('aria-checked',String(state.mix===b.dataset.mix));
  const r=compute(state);
  out.replaceChildren();
  out.dataset.totalMinor=String(r.total);out.dataset.monthlyMinor=String(Math.round(r.total/12));
  const head=el('div','eb-pc-result');
  head.append(el('div','eb-pc-rl gk-i gk-i-coins',T.big));
  const tot=el('div','eb-pc-total',state.n?money(r.total):money(0));tot.id='pcTotal';tot.dataset.minor=String(r.total);head.append(tot);
  head.append(el('div','eb-pc-avg',state.n?T.avg.replace('{x}',money(Math.round(r.total/12))):T.zero));
  if(state.n){const st=el('div','eb-pc-stage',T.stage.replace('{n}',String(state.n)).replace('{k}',String(partnerStageNumber(state.n))).replace('{r}',(tierForCustomerRank(state.n).rateBps/100).toLocaleString(EN?'en-GB':'de-DE')+(EN?'%':' %')));st.id='pcStageNote';head.append(st);}
  out.append(head);
  // Wachstumsleiter
  const stage=partnerStageNumber(Math.max(1,state.n));
  out.append(el('h3','eb-pc-h',T.ladder));
  const ladder=el('ol','eb-pc-ladder');ladder.id='pcLadder';
  PARTNER_TIERS.forEach((t,i)=>{
   const idx=i+1,reached=state.n>=t.minCustomers,cur=state.n>0&&idx===stage;
   const li=el('li','eb-pc-step '+(cur?'cur':reached?'on':'off'));li.dataset.tier=String(idx);
   const top=el('div','eb-pc-stept');top.append(el('b',null,T.tier+' '+idx),el('span',null,(t.rateBps/100)+(EN?'%':' %')));
   const bar=el('div','eb-pc-bar');const fill=el('i');
   const span=t.maxCustomers===null?50:t.maxCustomers-t.minCustomers+1;
   fill.style.width=(reached?Math.min(100,Math.round((state.n-t.minCustomers+1)/span*100)):0)+'%';bar.append(fill);
   const sub=el('small',null,(t.maxCustomers===null?t.minCustomers+'+':t.minCustomers+'–'+t.maxCustomers)+' '+T.unit+' · '+(cur?T.here:reached?T.reached:T.left.replace('{n}',String(t.minCustomers-state.n)).replace('{t}',String(idx)))+(idx===WHITELABEL_MIN_TIER_INDEX?' · '+T.wlTag:''));
   li.append(top,bar,sub);ladder.append(li);
  });
  out.append(ladder);
  // Verlauf nach Zahlungsmonat
  if(state.n>0&&r.total>0){
   out.append(el('h3','eb-pc-h',T.chart));
   const ch=el('div','eb-pc-chart');ch.id='pcChart';const max=Math.max(1,...r.months);
   for(let m=1;m<=13;m++){
    const col=el('div','eb-pc-col');const bar=el('i');bar.style.height=Math.max(r.months[m]?4:0,Math.round(r.months[m]/max*100))+'%';bar.title=(m===13?T.after:T.month+' '+m)+': '+money(r.months[m]);
    col.append(bar,el('span',null,m===13?'+':String(m)));ch.append(col);
   }
   out.append(ch);
  }
 }
 sync();
}
