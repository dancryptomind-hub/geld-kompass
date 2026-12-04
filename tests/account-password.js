/* Konto anlegen: Die Passwort-Regeln stehen sichtbar unter dem Feld und haken sich live ab (genau die Server-Regel:
   10 Zeichen, ein Buchstabe a–z/A–Z, eine Ziffer 0–9). Lehnt der Server ab, nennt die Seite den genauen Grund statt
   einer Pauschalmeldung. Anlass: 03.12.2026, sechs Ablehnungen „characters“ bei einem echten Gastkauf. */
const assert=require('node:assert/strict');
const browserType=require(process.env.PLAYWRIGHT_MODULE||'playwright')[process.env.GK_BROWSER||'chromium'];
const BASE=process.env.BASE||'http://localhost:8765';
module.exports=(async()=>{const b=await browserType.launch();try{for(const lang of ['de','en']){
 const c=await b.newContext({viewport:{width:390,height:900},serviceWorkers:'block'}),p=await c.newPage(),errors=[],signups=[];p.on('pageerror',e=>errors.push(e.message));
 await c.route('**/*',async r=>{const url=r.request().url();
  if(url===BASE+'/konto/config.js')return r.fulfill({contentType:'application/javascript',body:'window.GK_ACCOUNT_CONFIG={url:"https://cwznthfefbeglamnwyry.supabase.co",key:"sb_publishable_fixture",registrationOpen:true};'});
  if(url.startsWith('https://cwznthfefbeglamnwyry.supabase.co/')){const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});
   if(url.includes('/signup')){signups.push(1);return r.fulfill({status:422,headers:h,json:{code:'weak_password',error_code:'weak_password',msg:'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789.',weak_password:{reasons:['characters']}}});}
   return r.fulfill({status:401,headers:h,json:{}});}
  return url.startsWith(BASE)?r.continue():r.abort();});
 await p.goto(BASE+'/konto/?lang='+lang,{waitUntil:'load'});await p.waitForTimeout(300);
 const de=lang==='de',rules=()=>p.$$eval('#pwRules li',l=>l.map(x=>x.getAttribute('data-rule')+':'+(x.classList.contains('met')?1:0)).join(' '));
 assert.equal(await p.locator('#pwRules').isVisible(),false,lang+': Regeln beim Anmelden sichtbar');
 await p.locator('#switch').click();
 assert.equal(await p.locator('#pwRules').isVisible(),true,lang+': Regeln beim Konto-Anlegen fehlen');
 assert.match(await p.locator('#pwRules').innerText(),de?/10 Zeichen[\s\S]*Buchstabe[\s\S]*Ziffer 0–9/:/10 characters[\s\S]*letter[\s\S]*digit 0–9/,lang+': Regeltexte');
 assert.equal(await rules(),'len:0 letter:0 digit:0');
 await p.locator('#password').fill('abcdefghij');assert.equal(await rules(),'len:1 letter:1 digit:0',lang+': nur Buchstaben');
 await p.locator('#password').fill('abcdefghi๑');assert.equal(await rules(),'len:1 letter:1 digit:0',lang+': Thai-Ziffer darf nicht zählen');
 await p.locator('#password').fill('üäöß-1234567');assert.equal(await rules(),'len:1 letter:0 digit:1',lang+': Umlaute zählen nicht als a–z');
 await p.locator('#password').fill('abcdefghi1');assert.equal(await rules(),'len:1 letter:1 digit:1',lang+': gültiges Passwort');
 const shown=await p.$$eval('#pwRules li',l=>l.map(x=>x.getBoundingClientRect().height>0&&getComputedStyle(x).display!=='none'&&x.innerText.trim().length>0));assert.deepEqual(shown,[true,true,true],lang+': erfüllte Regeln unsichtbar '+JSON.stringify(shown));
 await p.locator('#pwShow').click();assert.equal(await p.locator('#password').getAttribute('type'),'text',lang+': Anzeigen-Knopf');
 assert.match(await p.locator('#pwShow').innerText(),de?/verbergen/:/Hide/);await p.locator('#pwShow').click();assert.equal(await p.locator('#password').getAttribute('type'),'password');
 await p.locator('#email').fill('kunde@example.com');await p.locator('#submit').click();
 await p.locator('#status[data-error="true"]').waitFor();const msg=await p.locator('#status').innerText();
 assert.equal(signups.length,1,lang+': Server nicht gefragt');
 assert.match(msg,de?/normale Ziffer \(0–9\)/:/plain digit \(0–9\)/,lang+': genauer Grund fehlt: '+msg);
 assert.doesNotMatch(msg,de?/mindestens 10 Zeichen mit Buchstaben und Zahlen/:/use at least 10 characters with letters and digits/,lang+': alte Pauschalmeldung');
 await p.locator('#switch').click();assert.equal(await p.locator('#pwRules').isVisible(),false,lang+': Regeln nach Zurück noch sichtbar');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,lang+': Seite zu breit');
 assert.deepEqual(errors,[],lang+': JS-Fehler');await c.close();}
 console.log('Account password: rules visible and live-checked, exact server reason shown (DE/EN).');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
