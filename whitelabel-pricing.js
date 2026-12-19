import {MARKETS,ANNUAL_PRICES,currencyForCountry,OFFER_TIMEZONE,PROFESSIONAL_EUR_OFFER_AMOUNT,OFFER_DISCOUNT_PAYMENTS} from '/whitelabel-policy.mjs';
const EN=document.documentElement.lang==='en', select=document.getElementById('wlCurrency'), box=document.getElementById('wlOffer'), note=document.getElementById('wlCountryNote');
const endpoint='https://cwznthfefbeglamnwyry.supabase.co/functions/v1/whitelabel-offer';
const publishableKey='sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc';
let currentOffer=null,manual=false,expiry,interval='month';
const intervalButtons=[...document.querySelectorAll('[data-wl-interval]')],intervalNote=document.getElementById('wlIntervalNote');
const billing=window.GK_BILLING||{},account=window.GK_ACCOUNT_CONFIG||{};
const PARTNER_REF_KEY='gk-wl-partner-ref';
function partnerCampaignCode(){try{const v=String(localStorage.getItem('gk-wl-partner-campaign')||'').trim().toLowerCase();return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(v)?v:null;}catch{return null;}}
function partnerRefCode(){
 if(!billing.whitelabelPartnerPilotEnabled)return null;
 const valid=v=>{const s=String(v||'').trim().toLowerCase();return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(s)?s:null;};
 try{
  const existing=valid(localStorage.getItem(PARTNER_REF_KEY));
  if(existing)return existing; // Erste gültige Empfehlung behalten, keine stille Überschreibung.
  const incoming=valid(new URLSearchParams(location.search).get('ref'));
  if(incoming){localStorage.setItem(PARTNER_REF_KEY,incoming);return incoming;}
 }catch{}
 return null;
}
partnerRefCode();
const authClient=window.supabase&&account.url&&account.key?window.supabase.createClient(account.url,account.key,{auth:{storageKey:'gk.account.v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,flowType:'pkce'}}):null;
function money(amount,cur){const d=amount%100?2:0;return new Intl.NumberFormat(EN?'en-GB':'de-DE',{style:'currency',currency:cur,minimumFractionDigits:d,maximumFractionDigits:d}).format(amount/100);}
// Letzte gültige Minute des Fensters in Genfer Zeit, z. B. „7. Dezember 2026, 23:59 Uhr“.
function offerEnd(o){const d=new Date(Date.parse(o.end)-60000);return new Intl.DateTimeFormat(EN?'en-GB':'de-DE',{timeZone:OFFER_TIMEZONE,day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(d).replace(',',EN?' at':',')+(EN?'':' Uhr');}
function offerTexts(o){
 const end=offerEnd(o),zone=EN?'Geneva time':'Genfer Zeit';
 return {title:o.title[EN?'en':'de'],badge:o.badge[EN?'en':'de'],
  banner:o.title[EN?'en':'de']+': '+(EN?'€39 for the first month only, then currently €79 per month. Valid until '+end+' ('+zone+'). Includes applicable indirect taxes.':'39 € nur im ersten Monat, danach derzeit 79 € pro Monat. Gültig bis '+end+' ('+zone+'). Einschließlich anfallender indirekter Steuern.')};
}
// Jahreslizenz gibt es nur in Währungen mit festgelegtem Jahrespreis (derzeit EUR); die Aktion gilt nie für Jahreslizenzen.
function yearlyPrice(plan,cur){return cur!=='EUR'&&!billing.usdEnabled?0:ANNUAL_PRICES[cur]?.[plan]||0;}
function render(){
 const cur=select.value,yearlyOk=!!yearlyPrice('professional',cur);
 if(!yearlyOk)interval='month';
 const yearly=interval==='year',o=currentOffer,live=!!(o&&cur==='EUR'&&!yearly);
 intervalButtons.forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.wlInterval===interval));if(b.dataset.wlInterval==='year')b.disabled=!yearlyOk;});
 if(intervalNote)intervalNote.textContent=yearly?(EN?'Annual licence: one subscription, billed once a year. Cancel any time at the end of the billing period.':'Jahreslizenz: ein Abo, einmal pro Jahr abgerechnet. Zum Ende des Abrechnungszeitraums jederzeit kündbar.'):(yearlyOk?'':(EN?'Annual licences are currently available in EUR.':'Jahreslizenzen gibt es derzeit in EUR.'));
 document.querySelectorAll('[data-wl-price]').forEach(el=>{const plan=el.dataset.wlPrice,i=['professional','business','agency'].indexOf(plan);
  const useYear=yearly&&yearlyPrice(plan,cur)>0;
  const regular=money(i<0?0:(useYear?yearlyPrice(plan,cur):MARKETS[cur][i]),cur);
  const card=el.parentElement;card.querySelector('.eb-offer-badge')?.remove();card.querySelector('.eb-offer-note')?.remove();card.querySelector('.eb-sale')?.remove();card.querySelector('.eb-year-note')?.remove();card.classList.remove('eb-on-sale');
  const sub=card.querySelector('.eb-subprice[data-sub-month]');if(sub)sub.textContent=useYear?sub.dataset.subYear:sub.dataset.subMonth;
  if(plan==='professional'&&live){
   const t=offerTexts(o);el.textContent='';const old=document.createElement('s');old.textContent=regular;const now=document.createElement('strong');now.textContent=money(o.amount,cur);el.append(old,' ',now);
   const badge=document.createElement('span');badge.className='eb-offer-badge';badge.textContent=t.badge;card.prepend(badge);const pct=Math.round((1-o.amount/o.regularAmount)*100),sale=document.createElement('div');sale.className='eb-sale';sale.setAttribute('aria-hidden','true');sale.innerHTML='<b>SALE</b><span>−'+pct+' %</span>';card.append(sale);card.classList.add('eb-on-sale');
   const note=document.createElement('p');note.className='eb-offer-note';note.textContent=EN?'for the first month only, then '+regular+' per month':'nur im ersten Monat, danach '+regular+' pro Monat';el.after(note);
  }else{
   el.textContent=(plan==='agency'?(EN?'from ':'ab '):'')+regular;
   if(useYear){
    const perYear=yearlyPrice(plan,cur),perMonth=MARKETS[cur][i],saved=perMonth*12-perYear,note=document.createElement('p');note.className='eb-year-note eb-offer-note';
    note.textContent=EN?'About '+money(Math.round(perYear/12),cur)+' per month · '+money(saved,cur)+' less than twelve monthly payments':'Rund '+money(Math.round(perYear/12),cur)+' pro Monat · '+money(saved,cur)+' weniger als zwölf Monatszahlungen';el.after(note);
   }
  }});
 document.querySelectorAll('a[data-wl-inquiry]').forEach(a=>{a.href='mailto:kontakt@geld-kompass.com?subject='+encodeURIComponent('White-Label '+a.dataset.wlInquiry+' · '+cur+(yearly&&a.dataset.wlInquiry!=='agency'?' · '+(EN?'annual':'jährlich'):''));});
 box.hidden=!live;
 if(live)box.textContent=offerTexts(o).banner;
}
intervalButtons.forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return;interval=b.dataset.wlInterval==='year'?'year':'month';render();}));
async function refresh(){
 clearTimeout(expiry);currentOffer=null;render();
 try{
  const started=performance.now();
  const r=await fetch(endpoint,{cache:'no-store',headers:{apikey:publishableKey,Authorization:'Bearer '+publishableKey}});
  if(!r.ok)throw new Error('unavailable');const data=await r.json();
  const ttl=Date.parse(data.validUntil)-Date.parse(data.generatedAt)-(performance.now()-started);
  if(data.version!==1||ttl<=0||ttl>60000||JSON.stringify(data.prices)!==JSON.stringify(MARKETS))throw new Error('invalid_catalog');
  const o=data.offer;
  if(o&&o.currency==='EUR'&&o.plan==='professional'&&o.amount===PROFESSIONAL_EUR_OFFER_AMOUNT&&o.regularAmount===MARKETS.EUR[0]&&o.monthlyPayments===OFFER_DISCOUNT_PAYMENTS)currentOffer=o;
  render();expiry=setTimeout(()=>{currentOffer=null;render();refresh();},Math.min(ttl,45000));
 }catch{expiry=setTimeout(refresh,60000);}
}
select.addEventListener('change',()=>{manual=true;render();});
render();refresh();
// Country preselection from the browser's own time zone (no request, nothing stored). The site runs on GitHub Pages, so there is no server-side country.
const ZONES={'Europe/London':'GB','Europe/Belfast':'GB','Europe/Guernsey':'GB','Europe/Jersey':'GB','Europe/Isle_of_Man':'GB','Europe/Zurich':'CH','Europe/Berlin':'DE','Europe/Busingen':'DE','Europe/Vienna':'AT','Europe/Luxembourg':'LU','Europe/Paris':'FR','Europe/Madrid':'ES','Africa/Ceuta':'ES','Atlantic/Canary':'ES','Europe/Rome':'IT','Europe/Amsterdam':'NL','Europe/Brussels':'BE','Europe/Dublin':'IE','Europe/Lisbon':'PT','Atlantic/Madeira':'PT','Atlantic/Azores':'PT','Europe/Warsaw':'PL','Europe/Prague':'CZ','Europe/Bratislava':'SK','Europe/Budapest':'HU','Europe/Ljubljana':'SI','Europe/Zagreb':'HR','Europe/Bucharest':'RO','Europe/Sofia':'BG','Europe/Athens':'GR','Asia/Nicosia':'CY','Asia/Famagusta':'CY','Europe/Nicosia':'CY','Europe/Valletta':'MT','Europe/Copenhagen':'DK','Europe/Stockholm':'SE','Europe/Helsinki':'FI','Europe/Mariehamn':'FI','Europe/Tallinn':'EE','Europe/Riga':'LV','Europe/Vilnius':'LT'};
let zone='';try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch{}
const country=ZONES[zone]; // Unbekannte Zone = „alle anderen“ = USD (Dan, 19.12.2026)
if(!manual)select.value=currencyForCountry(country);
note.textContent=EN?'Currency suggested by your region (EUR in the EU, GBP in the UK, CHF in Switzerland, USD elsewhere); you can change it at any time.':'Währung nach Region vorausgewählt (EUR in der EU, GBP in UK, CHF in der Schweiz, sonst USD); jederzeit änderbar.';render();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});

async function token(){const r=authClient?await authClient.auth.getSession().catch(()=>null):null;return r?.data?.session?.access_token||null;}
function status(text,error=false){let el=document.getElementById('wlCheckoutStatus');if(!el){el=document.createElement('p');el.id='wlCheckoutStatus';el.setAttribute('aria-live','polite');document.getElementById('ebPricing')?.after(el);}el.textContent=text;el.dataset.error=String(error);}
async function buy(plan){
 const access=await token();
 // Ohne Konto zahlen: das Konto entsteht danach.
 const currency=select.value;
 status(EN?'Opening secure checkout…':'Sichere Kasse wird geöffnet …');
 const partnerRef=partnerRefCode();
 const r=await fetch((billing.functions||'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/')+'whitelabel-checkout',{method:'POST',headers:{apikey:billing.apikey||publishableKey,...(access?{Authorization:'Bearer '+access}:{}),'Content-Type':'application/json'},body:JSON.stringify({plan,currency,interval,lang:EN?'en':'de',...(!access?{claim_hash:await claimHash()}:{}),...(partnerRef?{partner_ref:partnerRef,partner_campaign:partnerCampaignCode()}:{})})});
 const data=await r.json().catch(()=>({}));
 if(!r.ok){status(EN?'Checkout is currently unavailable. Please try again later.':'Die Kasse ist derzeit nicht verfügbar. Bitte versuche es später erneut.',true);return;}
 if(data.already){status(EN?'Your licence is already active.':'Deine Lizenz ist bereits aktiv.');return;}
 const url=data.url;
 if(url&&/^https:\/\//.test(url)){location.href=url;return;}
 status(EN?'Checkout is currently unavailable.':'Die Kasse ist derzeit nicht verfügbar.',true);
}
if(billing.whitelabelCheckoutEnabled){
 document.querySelectorAll('[data-wl-inquiry="professional"],[data-wl-inquiry="business"]').forEach(a=>{
  const button=document.createElement('button');button.type='button';button.className=a.className;button.dataset.wlInquiry=a.dataset.wlInquiry;
  button.textContent=EN?'Buy licence':'Lizenz kaufen';a.replaceWith(button);
  button.addEventListener('click',async()=>{button.disabled=true;try{await buy(button.dataset.wlInquiry);}catch{status(EN?'Checkout is currently unavailable. Please try again later.':'Die Kasse ist derzeit nicht verfügbar. Bitte versuche es später erneut.',true);}finally{button.disabled=false;}});
 });
}

async function licenseCall(access,body){
 const r=await fetch((billing.functions||'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/')+'whitelabel-license',{method:body?'POST':'GET',headers:{apikey:billing.apikey||publishableKey,Authorization:'Bearer '+access,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||'request_failed');return data;
}
// Eigene Marke: Die Angaben wandern in den Einbettungscode oben auf der Seite.
function brandFields(panel){
 const note=document.createElement('p');note.textContent=EN?'1. Add your domain. 2. Enter your brand. 3. Copy the embed code at the top of this page to your website.':'1. Domain hinzufügen. 2. Marke eintragen. 3. Einbettungscode oben auf der Seite kopieren und auf deiner Website einfügen.';panel.append(note);
 const brand=window.__gkBrand||(window.__gkBrand={});
 for(const [key,type,label] of [['name','text',EN?'Company name':'Firmenname'],['logo','url',EN?'Logo address (https://…)':'Logo-Adresse (https://…)'],['accent','color',EN?'Accent colour':'Akzentfarbe']]){
  const wrap=document.createElement('label'),field=document.createElement('input');wrap.textContent=label+' ';field.type=type;field.name='wl-'+key;field.value=brand[key]||(type==='color'?'#b8862f':'');
  field.addEventListener('input',()=>{brand[key]=field.value.trim();document.getElementById('ebCalc')?.dispatchEvent(new Event('change',{bubbles:true}));});
  wrap.style.display='block';wrap.append(field);panel.append(wrap);
 }
}
function licensePanel(data,access){
 let panel=document.getElementById('wlLicensePanel');
 if(!data.license){if(new URLSearchParams(location.search).get('wl_checkout')==='success')status(EN?'Thank you. Your licence will appear here as soon as your payment is confirmed.':'Danke. Deine Lizenz erscheint hier, sobald deine Zahlung bestätigt ist.');return;}
 if(!panel){panel=document.createElement('section');panel.id='wlLicensePanel';panel.className='eb-risk';document.getElementById('ebPricing')?.before(panel);}
 panel.replaceChildren();
 const heading=document.createElement('h2');heading.textContent=EN?'Your white-label licence':'Deine White-Label-Lizenz';panel.append(heading);
 const info=document.createElement('p');info.textContent=`${data.license.plan==='business'?'Business':'Professional'} · ${data.license.status} · ${data.license.currency} · ${data.domains.length}/${data.license.domainLimit} ${EN?'domains':'Domains'}`;panel.append(info);
 const end=data.license.currentPeriodEnd?new Date(data.license.currentPeriodEnd):null;
 if(end&&!Number.isNaN(end.getTime())){const when=document.createElement('p'),day=new Intl.DateTimeFormat(EN?'en-GB':'de-DE',{day:'numeric',month:'long',year:'numeric'}).format(end);when.id='wlLicenseTerm';const term=data.license.interval==='year'?(EN?'Annual licence':'Jahreslizenz'):(EN?'Monthly licence':'Monatslizenz');when.textContent=term+' · '+(data.license.cancelAtPeriodEnd?(EN?'ends on '+day:'endet am '+day):(EN?'renews on '+day:'verlängert sich am '+day));panel.append(when);}
 if(data.license.provider==='stripe'){
  const portal=document.createElement('button');portal.type='button';portal.className='eb-cta';portal.textContent=EN?'Manage payment and subscription':'Zahlung und Abo verwalten';portal.addEventListener('click',async()=>{portal.disabled=true;try{const r=await fetch((billing.functions||'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/')+'billing-portal',{method:'POST',headers:{apikey:billing.apikey||publishableKey,Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({lang:EN?'en':'de',returnTo:'whitelabel'})}),data=await r.json().catch(()=>({}));if(!r.ok||!/^https:\/\//.test(data.url||''))throw new Error();location.href=data.url;}catch{portal.disabled=false;status(EN?'Subscription management is currently unavailable.':'Die Abo-Verwaltung ist derzeit nicht erreichbar.',true);}});panel.append(portal);
 }
 brandFields(panel);
 const form=document.createElement('form'),input=document.createElement('input'),button=document.createElement('button');
 input.type='text';input.name='hostname';input.placeholder=EN?'company.example':'firma.de';input.required=true;input.autocomplete='url';button.type='submit';button.className='eb-cta';button.textContent=EN?'Add domain':'Domain hinzufügen';form.append(input,button);panel.append(form);
 const list=document.createElement('ul');for(const domain of data.domains){const item=document.createElement('li'),label=document.createElement('span'),remove=document.createElement('button');label.textContent=domain.hostname+' · '+domain.status;remove.type='button';remove.textContent=EN?'Remove':'Entfernen';remove.addEventListener('click',async()=>{try{licensePanel(await licenseCall(access,{action:'remove_domain',hostname:domain.hostname}),access);}catch{status(EN?'The domain could not be removed.':'Die Domain konnte nicht entfernt werden.',true);}});item.append(label,' ',remove);list.append(item);}panel.append(list);
 form.addEventListener('submit',async e=>{e.preventDefault();button.disabled=true;try{licensePanel(await licenseCall(access,{action:'add_domain',hostname:input.value}),access);status(EN?'Domain saved.':'Domain gespeichert.');}catch(err){const limit=String(err.message)==='domain_limit_reached';status(limit?(EN?'Your domain limit has been reached.':'Dein Domainlimit ist erreicht.'):(EN?'The domain could not be saved.':'Die Domain konnte nicht gespeichert werden.'),true);}finally{button.disabled=false;}});
}
// Kaufnachweis für Gastkäufe: Das Geheimnis bleibt in diesem Browser, zur Kasse geht nur sein Hash.
async function claimHash(){try{const a=new Uint8Array(32);crypto.getRandomValues(a);const sec=[...a].map(b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem('gk-wl-secret',sec);const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sec));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');}catch(e){return undefined;}}
// Nach der Zahlung ohne Konto: deutlicher letzter Schritt — Konto anlegen oder anmelden, dann gehört die Lizenz dazu.
// Vor „Zahlung erhalten“ den echten Kassenstatus fragen: Die Adresse allein ist kein Zahlungsnachweis.
async function checkoutState(sid){
 if(!/^cs_(live|test)_[A-Za-z0-9]{20,}$/.test(sid))return '';
 try{const r=await fetch((billing.functions||'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/')+'billing-status?session_id='+encodeURIComponent(sid),{headers:{apikey:billing.apikey||''},cache:'no-store'});
  const j=await r.json().catch(()=>({}));return r.ok&&j.kind==='whitelabel'&&typeof j.status==='string'?j.status:'';}catch(e){return '';}
}
async function guestSuccess(){
 const sid=new URLSearchParams(location.search).get('session_id')||'';
 let state=await checkoutState(sid);
 const lg=EN?'en':'de',signup='/konto/?lang='+lg+'&action=signup&next=whitelabel';
 if(state==='pending'){
  status(EN?'Stripe is confirming your payment. Please do not pay again.':'Stripe bestätigt deine Zahlung. Bitte nicht erneut bezahlen.');
  for(let attempt=0;attempt<5&&state==='pending';attempt++){
   await new Promise(resolve=>setTimeout(resolve,1800));state=await checkoutState(sid)||'pending';
  }
  if(state==='pending')return;
 }
 if(state==='open'||state==='expired'){
  status(EN?'Your payment has not been completed. If you have just paid, reload this page in a few minutes. Otherwise you can choose a licence again below.':'Deine Zahlung ist noch nicht abgeschlossen. Wenn du gerade bezahlt hast, lade diese Seite in ein paar Minuten neu. Sonst kannst du unten erneut eine Lizenz wählen.');
  return;
 }
 if(state==='paid'){
  try{localStorage.setItem('gk-wl-claim',sid);sessionStorage.setItem('gk-wl-return','1');}catch(e){}
  location.replace(signup);
  return;
 }
 status('');
 const box=document.createElement('section');box.id='wlGuestNext';box.className='eb-guest-next';box.setAttribute('role','status');
 const h=document.createElement('h2');h.textContent=EN?'Check your licence status':'Status deiner Lizenz prüfen';
 const p=document.createElement('p');p.textContent=EN?'We could not confirm payment here. If you received a receipt, create an account or sign in with that email address to check your licence. Please do not pay again.':'Hier konnte deine Zahlung nicht bestätigt werden. Wenn du einen Beleg erhalten hast, lege ein Konto an oder melde dich mit dieser E-Mail-Adresse an, um deine Lizenz zu prüfen. Bitte nicht erneut bezahlen.';
 const a=document.createElement('a');a.className='eb-cta';a.href=signup;a.textContent=EN?'Create account':'Konto anlegen';
 const b=document.createElement('a');b.className='eb-guest-login';b.href='/konto/?lang='+lg+'&next=whitelabel';b.textContent=EN?'Sign in':'Anmelden';
 const small=document.createElement('small');small.textContent=EN?'Easiest in this browser. Otherwise, use the email address your payment receipt was sent to.':'Am einfachsten in diesem Browser. Sonst mit der E-Mail-Adresse, an die dein Zahlungsbeleg ging.';
 box.append(h,p,a,b,small);
 const anchor=document.getElementById('ebPricing')||document.querySelector('main')||document.body;anchor.before(box);
 if(!document.getElementById('wlGuestNextCss')){const st=document.createElement('style');st.id='wlGuestNextCss';st.textContent='.eb-guest-next{max-width:760px;margin:18px auto;padding:18px 20px;border:1px solid var(--gold,#e3b55a);border-radius:16px;background:rgba(227,181,90,.08);text-align:center}.eb-guest-next h2{margin:0 0 8px}.eb-guest-next p{margin:0 0 14px}.eb-guest-next .eb-guest-login{display:inline-block;margin-left:14px;font-weight:600;color:var(--gold,#e3b55a)}.eb-guest-next small{display:block;margin-top:12px;opacity:.8}';document.head.append(st);}
 box.scrollIntoView({block:'center'});
}
token().then(async access=>{
 if(access){
  const returning=new URLSearchParams(location.search).get('wl_checkout')==='success';
  let sid='',sec='';try{sid=localStorage.getItem('gk-wl-claim')||'';sec=localStorage.getItem('gk-wl-secret')||'';}catch(e){}
  if(returning||sid)status(EN?'Checking your licence. Please do not pay again.':'Deine Lizenz wird geprüft. Bitte nicht erneut bezahlen.');
  for(let attempt=0;attempt<(returning||sid?6:1);attempt++){
   if(sid&&sec){const c=await licenseCall(access,{action:'claim',session_id:sid,secret:sec}).catch(()=>null);if(c?.claimed>0){try{localStorage.removeItem('gk-wl-claim');localStorage.removeItem('gk-wl-secret');}catch(e){}sid='';}}
   const data=await licenseCall(access).catch(()=>null);
   if(data?.license?.status==='active'||(!(returning||sid)&&data)){status('');licensePanel(data,access);return;}
   if(attempt<5&&(returning||sid))await new Promise(resolve=>setTimeout(resolve,1800));
  }
  if(returning||sid)status(EN?'Your licence is not visible yet. Keep your receipt and reload this page to check again. Please do not pay again.':'Deine Lizenz ist noch nicht sichtbar. Behalte deinen Beleg und lade diese Seite zum Prüfen neu. Bitte nicht erneut bezahlen.');
 }
 else if(new URLSearchParams(location.search).get('wl_checkout')==='success')guestSuccess();
});
