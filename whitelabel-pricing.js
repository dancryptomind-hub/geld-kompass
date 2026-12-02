import {MARKETS,currencyForCountry} from '/whitelabel-policy.mjs';
const EN=document.documentElement.lang==='en', select=document.getElementById('wlCurrency'), box=document.getElementById('wlOffer'), note=document.getElementById('wlCountryNote');
const endpoint='https://cwznthfefbeglamnwyry.supabase.co/functions/v1/whitelabel-offer';
const publishableKey='sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc';
let currentOffer=null,manual=false,expiry;
const billing=window.GK_BILLING||{},account=window.GK_ACCOUNT_CONFIG||{};
const authClient=window.supabase&&account.url&&account.key?window.supabase.createClient(account.url,account.key,{auth:{storageKey:'gk.account.v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,flowType:'pkce'}}):null;
function money(amount,cur){return new Intl.NumberFormat(EN?'en-GB':'de-DE',{style:'currency',currency:cur,maximumFractionDigits:0}).format(amount/100);}
function render(){
 const cur=select.value;
 document.querySelectorAll('[data-wl-price]').forEach(el=>{const plan=el.dataset.wlPrice,i=['professional','business','agency'].indexOf(plan);el.textContent=(plan==='agency'?(EN?'from ':'ab '):'')+money(i<0?0:(plan==='professional'&&cur==='EUR'&&currentOffer?3900:MARKETS[cur][i]),cur);});
 document.querySelectorAll('[data-wl-inquiry]').forEach(a=>{a.href='mailto:kontakt@geld-kompass.com?subject='+encodeURIComponent('White-Label '+a.dataset.wlInquiry+' · '+cur);});
 const o=currentOffer;box.hidden=!(o&&cur==='EUR');
 if(!box.hidden)box.textContent=o.label+': '+(EN?'€39 per month for the first 12 monthly payments, then currently €79 per month. New agreements through ':'39 € pro Monat für die ersten 12 monatlichen Zahlungen, danach derzeit 79 € pro Monat. Neue Abschlüsse bis einschließlich ')+o.endDate+(EN?', 23:59 Europe/Berlin. Includes applicable indirect taxes.':', 23:59 Uhr Europe/Berlin. Einschließlich anfallender indirekter Steuern.');
}
async function refresh(){
 clearTimeout(expiry);currentOffer=null;render();
 try{
  const started=performance.now();
  const r=await fetch(endpoint,{cache:'no-store',headers:{apikey:publishableKey,Authorization:'Bearer '+publishableKey}});
  if(!r.ok)throw new Error('unavailable');const data=await r.json();
  const ttl=Date.parse(data.validUntil)-Date.parse(data.generatedAt)-(performance.now()-started);
  if(data.version!==1||ttl<=0||ttl>60000||JSON.stringify(data.prices)!==JSON.stringify(MARKETS))throw new Error('invalid_catalog');
  const o=data.offer;
  if(o&&o.currency==='EUR'&&o.plan==='professional'&&o.amount===3900&&o.regularAmount===7900&&o.monthlyPayments===12)currentOffer=o;
  render();expiry=setTimeout(()=>{currentOffer=null;render();refresh();},Math.min(ttl,45000));
 }catch{expiry=setTimeout(refresh,60000);}
}
select.addEventListener('change',()=>{manual=true;render();});
render();refresh();
// Same-origin country preselection. The response is never saved or logged.
fetch('/cdn-cgi/trace',{cache:'no-store'}).then(r=>r.ok?r.text():Promise.reject()).then(text=>{
 const country=(text.match(/^loc=([A-Z]{2})$/m)||[])[1];if(!country)return;
 if(!manual)select.value=currencyForCountry(country);
 note.textContent=EN?'Currency suggested by country; you can change it at any time. Other countries default to EUR.':'Währung nach Land vorausgewählt; jederzeit änderbar. Für andere Länder gilt EUR als Standard.';render();
}).catch(()=>{note.textContent=EN?'Default: EUR. Choose your preferred billing currency.':'Standard: EUR. Wähle deine gewünschte Abrechnungswährung.';});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});

async function token(){const r=authClient?await authClient.auth.getSession().catch(()=>null):null;return r?.data?.session?.access_token||null;}
function status(text,error=false){let el=document.getElementById('wlCheckoutStatus');if(!el){el=document.createElement('p');el.id='wlCheckoutStatus';el.setAttribute('aria-live','polite');document.getElementById('ebPricing')?.after(el);}el.textContent=text;el.dataset.error=String(error);}
// Bestellung ist gespeichert: erst Betrag und Referenz zeigen, dann zu Wise.
function wiseOrder(data){
 document.getElementById('wlWiseOrder')?.remove();status('');
 const panel=document.createElement('div');panel.id='wlWiseOrder';panel.setAttribute('role','status');
 const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;panel.append(el);return el;};
 add('h3',EN?'Your order is saved':'Deine Bestellung ist gespeichert');
 add('p',(EN?'Amount: ':'Betrag: ')+new Intl.NumberFormat(EN?'en-GB':'de-DE',{style:'currency',currency:'EUR'}).format(data.amount_eur));
 add('p',(EN?'Payment reference: ':'Zahlungsreferenz: ')+data.reference).style.fontWeight='800';
 if(data.mode==='bank_transfer')add('p',data.beneficiary+' · IBAN '+data.iban+(data.bic?' · BIC '+data.bic:''));
 add('p',EN?'Enter this reference with your payment. If Wise offers no field for it, email it to kontakt@geld-kompass.com. Your licence is activated once the payment has been received and checked.':'Gib diese Referenz bei der Zahlung an. Bietet Wise dafür kein Feld, sende sie an kontakt@geld-kompass.com. Deine Lizenz wird nach geprüftem Zahlungseingang freigeschaltet.');
 if(/^https:\/\/(wise\.com|pay\.wise\.com)\//.test(data.url||'')){const a=add('a',EN?'Continue to Wise':'Weiter zu Wise');a.className='eb-cta';a.href=data.url;a.target='_blank';a.rel='noopener noreferrer';}
 document.getElementById('ebWise').append(panel);panel.scrollIntoView({block:'nearest'});
}
async function buy(plan,provider){
 const access=await token();
 // Stripe: ohne Konto zahlen, das Konto entsteht danach. Wise braucht vorab ein Konto für die Bestellung.
 if(!access&&provider==='wise'){location.href='/konto/?lang='+(EN?'en':'de')+'&next=whitelabel';return;}
 const currency=provider==='wise'?'EUR':select.value,interval=provider==='wise'?(document.querySelector('[data-ebbill][aria-pressed="true"]')?.dataset.ebbill==='yr'?'year':'month'):'month';
 status(EN?'Opening secure checkout…':'Sichere Kasse wird geöffnet …');
 const r=await fetch((billing.functions||'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/')+(provider==='wise'?'wise-checkout':'whitelabel-checkout'),{method:'POST',headers:{apikey:billing.apikey||publishableKey,...(access?{Authorization:'Bearer '+access}:{}),'Content-Type':'application/json'},body:JSON.stringify({plan,currency,interval,lang:EN?'en':'de'})});
 const data=await r.json().catch(()=>({}));
 if(!r.ok){status(EN?'Checkout is currently unavailable. Please try again later.':'Die Kasse ist derzeit nicht verfügbar. Bitte versuche es später erneut.',true);return;}
 if(data.already){status(EN?'Your licence is already active.':'Deine Lizenz ist bereits aktiv.');return;}
 if(provider==='wise'&&data.reference){wiseOrder(data);return;}
 const url=data.url||data.paymentUrl;
 if(url&&/^https:\/\//.test(url)){location.href=url;return;}
 status(EN?'Checkout is currently unavailable.':'Die Kasse ist derzeit nicht verfügbar.',true);
}
if(billing.whitelabelCheckoutEnabled){
 document.querySelectorAll('[data-wl-inquiry="professional"],[data-wl-inquiry="business"]').forEach(a=>{a.textContent=EN?'Buy licence':'Lizenz kaufen';a.href='#ebPricing';a.addEventListener('click',e=>{e.preventDefault();buy(a.dataset.wlInquiry,'stripe');});});
}
if(billing.whitelabelWiseEnabled){
 document.addEventListener('click',e=>{const a=e.target.closest('[data-wise="offer"],[data-wise="professional"],[data-wise="business"]');if(!a)return;e.preventDefault();buy(a.dataset.wise==='business'?'business':'professional','wise');},true);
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
 if(!data.license){if(new URLSearchParams(location.search).get('wl_checkout')==='success')status(EN?'Payment received. Your licence will appear here after confirmation.':'Zahlung empfangen. Deine Lizenz erscheint hier nach der Bestätigung.');return;}
 if(!panel){panel=document.createElement('section');panel.id='wlLicensePanel';panel.className='eb-risk';document.getElementById('ebPricing')?.before(panel);}
 panel.replaceChildren();
 const heading=document.createElement('h2');heading.textContent=EN?'Your white-label licence':'Deine White-Label-Lizenz';panel.append(heading);
 const info=document.createElement('p');info.textContent=`${data.license.plan==='business'?'Business':'Professional'} · ${data.license.status} · ${data.domains.length}/${data.license.domainLimit} ${EN?'domains':'Domains'}`;panel.append(info);
 if(data.license.provider==='stripe'){
  const portal=document.createElement('button');portal.type='button';portal.className='eb-cta';portal.textContent=EN?'Manage payment and subscription':'Zahlung und Abo verwalten';portal.addEventListener('click',async()=>{portal.disabled=true;try{const r=await fetch((billing.functions||'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/')+'billing-portal',{method:'POST',headers:{apikey:billing.apikey||publishableKey,Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({lang:EN?'en':'de',returnTo:'whitelabel'})}),data=await r.json().catch(()=>({}));if(!r.ok||!/^https:\/\//.test(data.url||''))throw new Error();location.href=data.url;}catch{portal.disabled=false;status(EN?'Subscription management is currently unavailable.':'Die Abo-Verwaltung ist derzeit nicht erreichbar.',true);}});panel.append(portal);
 }
 brandFields(panel);
 const form=document.createElement('form'),input=document.createElement('input'),button=document.createElement('button');
 input.type='text';input.name='hostname';input.placeholder=EN?'company.example':'firma.de';input.required=true;input.autocomplete='url';button.type='submit';button.className='eb-cta';button.textContent=EN?'Add domain':'Domain hinzufügen';form.append(input,button);panel.append(form);
 const list=document.createElement('ul');for(const domain of data.domains){const item=document.createElement('li'),label=document.createElement('span'),remove=document.createElement('button');label.textContent=domain.hostname+' · '+domain.status;remove.type='button';remove.textContent=EN?'Remove':'Entfernen';remove.addEventListener('click',async()=>{try{licensePanel(await licenseCall(access,{action:'remove_domain',hostname:domain.hostname}),access);}catch{status(EN?'The domain could not be removed.':'Die Domain konnte nicht entfernt werden.',true);}});item.append(label,' ',remove);list.append(item);}panel.append(list);
 form.addEventListener('submit',async e=>{e.preventDefault();button.disabled=true;try{licensePanel(await licenseCall(access,{action:'add_domain',hostname:input.value}),access);status(EN?'Domain saved.':'Domain gespeichert.');}catch(err){const limit=String(err.message)==='domain_limit_reached';status(limit?(EN?'Your domain limit has been reached.':'Dein Domainlimit ist erreicht.'):(EN?'The domain could not be saved.':'Die Domain konnte nicht gespeichert werden.'),true);}finally{button.disabled=false;}});
}
// Nach der Zahlung ohne Konto: Konto mit der E-Mail-Adresse der Zahlung erstellen, dann gehört die Lizenz dazu.
function guestSuccess(){
 status(EN?'Payment received. Create your account with the email address you used for payment and your licence is attached right away.':'Zahlung empfangen. Erstelle jetzt dein Konto mit der E-Mail-Adresse deiner Zahlung, dann gehört die Lizenz direkt dazu.');
 const a=document.createElement('a');a.className='eb-cta';a.href='/konto/?lang='+(EN?'en':'de')+'&action=signup&next=whitelabel';a.textContent=EN?'Create account':'Konto erstellen';
 document.getElementById('wlCheckoutStatus')?.after(a);
}
token().then(async access=>{
 if(access)licensePanel(await licenseCall(access).catch(()=>({license:null,domains:[]})),access);
 else if(new URLSearchParams(location.search).get('wl_checkout')==='success')guestSuccess();
});
