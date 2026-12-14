import {strict as assert} from 'node:assert';
import {readFileSync,existsSync} from 'node:fs';
import {PARTNER_TIERS,PARTNER_POLICY,PLUS_PRICES_EUR} from '../whitelabel-partner-policy.mjs';

// Öffentliche Partner-Seite: jede Zahl auf der Seite muss zur Regel im Programm passen.
const pages={de:'partner/index.html',en:'en/partner/index.html'};
for(const [lang,file] of Object.entries(pages)){
 assert.ok(existsSync(file),file+' fehlt');
 const html=readFileSync(file,'utf8'),text=html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,' ').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ');
 const pct=bps=>lang==='de'?`${bps/100} %`:`${bps/100}%`;
 for(const t of PARTNER_TIERS)assert.ok(text.includes(pct(t.rateBps)),`${file}: Satz ${pct(t.rateBps)} fehlt`);
 const tableRates=[...html.matchAll(/<td class="num">(\d+) ?%<\/td>/g)].map(m=>Number(m[1])*100).slice(0,PARTNER_TIERS.length);
 assert.deepEqual(tableRates,PARTNER_TIERS.map(t=>t.rateBps),file+': Staffel weicht vom Programm ab');
 const ranges=[...html.matchAll(/<td>(?:Stufe|Tier) \d · ([^<]+)<\/td>/g)].map(m=>m[1]);
 assert.deepEqual(ranges,PARTNER_TIERS.map(t=>t.maxCustomers===null?(lang==='de'?`ab ${t.minCustomers}`:`${t.minCustomers}+`):`${t.minCustomers}–${t.maxCustomers}`),file+': Stufen-Grenzen weichen vom Programm ab');
 assert.ok(text.includes(String(PARTNER_POLICY.reviewHoldDays)),file+': Prüffrist fehlt');
 assert.ok(text.includes(String(PARTNER_POLICY.maxPaidPayments.month)+(lang==='de'?' bezahlten Monatsrechnungen':' paid monthly invoices')),file+': Monatsregel weicht ab');
 assert.equal(PARTNER_POLICY.maxPaidPayments.year,1);
 assert.equal(PARTNER_POLICY.yearlyCommissionBasisMonths,12);
 // Rechenbeispiele nachrechnen: Stufe 3 (15 %), ehrlich gekennzeichnet; Netto = bezahlter Betrag, je Zahlung gerundet
 const T3=PARTNER_TIERS[2];assert.equal(T3.rateBps,1500,'Stufe 3 ist 15 %');
 const fmt=c=>new Intl.NumberFormat(lang==='de'?'de-DE':'en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}).format(c/100);
 const per=amt=>Math.round(amt*T3.rateBps/10000);
 for(const c of [3*per(PLUS_PRICES_EUR.month),per(PLUS_PRICES_EUR.year),3*per(7900),per(89900),3*per(19900),per(219900)])assert.ok(text.includes(fmt(c)),`${file}: Beispiel ${fmt(c)} fehlt`);
 assert.ok(lang==='de'?/Beispiele bei Stufe 3 \(15 %, ab dem 51\. bestätigten Kunden\)/.test(text):/Examples at tier 3 \(15%, from the 51st confirmed customer\)/.test(text),file+': Beispiele müssen die Stufe nennen');
 assert.ok(lang==='de'?/kein Einkommensversprechen/.test(text):/not an income promise/.test(text),file+': Hinweis kein Einkommensversprechen');
 assert.ok(!/10 bis 20|10 to 20|10–20/.test(text),file+': nie "10 bis 20" (es gilt: bis zu 20 %)');
 assert.ok(lang==='de'?/Bis zu 20 % Provision/.test(text):/Up to 20% commission/.test(text),file+': "bis zu 20 %" fehlt');
 assert.ok(!/Beispiele mit 10|Examples at 10/.test(text),file+': alte 10-%-Beispiele');
 // Bewerbungsformular statt E-Mail-Programm
 assert.ok(!/mailto:kontakt@geld-kompass\.com\?subject=White-Label%20Partner/.test(html),file+': Bewerbung darf kein mailto mehr sein');
 for(const id of ['apForm','apName','apEmail','apCountry','apLang','apSocial','apWebsite','apPitch','apTrap','apConsent','apSend'])assert.ok(html.includes(`id="${id}"`),file+': Formularfeld '+id);
 const chans=[...html.matchAll(/name="channels" value="([a-z]+)"/g)].map(m=>m[1]);
 const ts=readFileSync('supabase/functions/_shared/partner-application.ts','utf8');
 const tsChans=[...ts.match(/export const CHANNELS = \[([^\]]*)\]/)[1].matchAll(/"([a-z]+)"/g)].map(m=>m[1]);
 assert.deepEqual(chans,tsChans,file+': Kanäle der Seite = Kanäle des Servers');
 assert.equal(html.split('href="#apply"').length-1,2,file+': beide Bewerben-Knöpfe führen zum Formular');
 assert.ok(/<input id="apConsent"[^>]*required/.test(html),file+': Zustimmung Pflicht');
 assert.ok(/class="eb-ap-trap" aria-hidden="true"/.test(html),file+': Honeypot vorhanden');
 // Links
 assert.match(html,/href="\/partner-bedingungen\/(\?lang=en)?"/,file+': Link zu den Bedingungen fehlt');
 assert.match(html,/hreflang="de" href="https:\/\/geld-kompass\.com\/partner\/"/);
 assert.match(html,/hreflang="en" href="https:\/\/geld-kompass\.com\/en\/partner\/"/);
 assert.match(html,/application\/ld\+json/);
 // Produktsprache: nichts an Dan, keine Werkstatt, keine Wise-/Krypto-Preise, keine Sandbox
 for(const bad of [/\bDan\b/,/Platzhalter|placeholder/i,/Sandbox|Download|Doppelklick|Ehrlich gesagt|andere Quellen/i,/\bWise\b/,/TODO|lorem/i])assert.doesNotMatch(text,bad,`${file}: ${bad}`);
 // „Lebenslang“ steht nicht öffentlich auf der Seite (nur als interner Schalter im Programm)
 assert.doesNotMatch(text,/lebenslang|lifetime|Anspruch besteht|no entitlement/i,file+': Lebenslang darf nicht auf der Seite stehen');
 // Zwei Produkte; Plus-Preise aus der Billing-Konfiguration
 const cfg=readFileSync('billing-config.js','utf8');
 assert.equal(PLUS_PRICES_EUR.month,Math.round(Number(cfg.match(/plus_monthly:\s*([\d.]+)/)[1])*100));assert.equal(PLUS_PRICES_EUR.year,Math.round(Number(cfg.match(/plus_yearly:\s*([\d.]+)/)[1])*100));
 const kasse=readFileSync('supabase/functions/_shared/billing.ts','utf8');assert.match(kasse,new RegExp('plus_monthly:[^}]*amount: '+PLUS_PRICES_EUR.month));assert.match(kasse,new RegExp('plus_yearly:[^}]*amount: '+PLUS_PRICES_EUR.year));
 const plusM=Number(cfg.match(/plus_monthly:\s*([\d.]+)/)[1]),plusY=Number(cfg.match(/plus_yearly:\s*([\d.]+)/)[1]);
 const eur=n=>lang==='de'?n.toLocaleString('de-DE',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2}):n.toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
 assert.ok(text.includes(lang==='de'?`${eur(plusM)} € pro Monat oder ${eur(plusY)} € pro Jahr`:`€${eur(plusM)} per month or €${eur(plusY)} per year`),file+': Plus-Preise weichen von der Konfiguration ab');
 assert.ok(text.includes(lang==='de'?'Geld-Kompass Plus':'Money Compass Plus')&&text.includes(lang==='de'?'White-Label-Rechner':'White-label calculators'),file+': beide Produkte müssen stehen');
 assert.match(text,lang==='de'?/Vorwissen/:/experience/,file+': Einsteiger-Ansprache fehlt');
 assert.match(text,lang==='de'?/ab Stufe 3/:/from tier 3/,file+': White-Label erst ab Stufe 3');
 assert.doesNotMatch(text,/Konditionen|We discuss terms/,file+': keine offenen Konditionen');
 assert.doesNotMatch(text,/Unternehmen und Selbstständige \(B2B\)|businesses and self-employed/,file+': Zielgruppe nicht nur Unternehmen');
 assert.match(html,/id="partnerCalc"/);assert.match(html,/partner-calc\.js/);
 assert.doesNotMatch(html,/<script src="\/(whitelabel-pricing|billing-config|crypto-pay)/,file+': Kaufskripte gehören nicht auf diese Seite');
}
// Verlinkt von den Embed-Seiten
assert.match(readFileSync('einbinden/index.html','utf8'),/href="\/partner\/"/);
assert.match(readFileSync('en/embed/index.html','utf8'),/href="\/en\/partner\/"/);
console.log('Partner-Seite: Staffel, Monats-/Jahresregel, Beispielrechnungen, Links DE/EN und Produktsprache stimmen mit dem Programm überein.');

// Symbole: jede benutzte Klasse hat eine Zeichnung, und es gibt keine Emojis.
{
  const iconCss = readFileSync('wl-icons.css', 'utf8');
  for (const f of ['einbinden/index.html', 'en/embed/index.html', 'partner/index.html', 'en/partner/index.html', 'app/index.html']) {
    const html = readFileSync(f, 'utf8');
    assert.ok(html.includes('/wl-icons.css'), f + ' lädt wl-icons.css');
    const used = new Set([...html.matchAll(/gk-(?:i|chip)-([a-z]+)/g)].map((m) => m[1]));
    assert.ok(used.size >= 2, f + ' nutzt Symbole');
    for (const n of used) assert.ok(iconCss.includes('.gk-i-' + n + '{'), f + ': Symbol ' + n + ' fehlt in wl-icons.css');
    if (f !== 'app/index.html') assert.ok(!/\p{Extended_Pictographic}/u.test(html.replace(/[©®™]/g, '')), f + ' ohne Emojis');
  }
  assert.ok(!/\p{Extended_Pictographic}/u.test(iconCss), 'wl-icons.css ohne Emojis');
}

// partner-apply.js nutzt dieselben öffentlichen Werte wie billing-config.js
{
  const cfg=readFileSync('billing-config.js','utf8'),js=readFileSync('partner-apply.js','utf8');
  assert.ok(js.includes(cfg.match(/functions:\s*"([^"]+)"/)[1]),'Funktions-Adresse gleich');
  assert.ok(js.includes(cfg.match(/apikey:\s*"([^"]+)"/)[1]),'öffentlicher Schlüssel gleich');
}

// Dan 13.12.2026: keine Zusage zu manueller Auszahlung, Ländern oder Währungen; Werbehinweis nur in Bedingungen und Akademie.
{
  const { readFileSync } = await import('node:fs');
  const assertM = (await import('node:assert/strict')).default;
  const terms = readFileSync('partner-bedingungen/index.html', 'utf8');
  const pages = ['partner/index.html', 'en/partner/index.html'].map((f) => readFileSync(f, 'utf8'));
  for (const bad of [/Banküberweisung/, /per Überweisung/, /nur auf Anfrage/, /bank transfer/i, /on request only/i, /werden derzeit nicht ausgezahlt/, /not paid out/])
    assertM.doesNotMatch(terms, bad, `Bedingungen: ${bad}`);
  for (const p of pages) {
    assertM.doesNotMatch(p, /kennzeichne Werbung|label advertising/i, 'Werbehinweis gehört nicht auf die Partnerseite');
    assertM.doesNotMatch(p, /in EUR, GBP oder USD|in EUR, GBP or USD|nicht in jedes Land|not possible in every country/i, 'Partnerseite: keine Zusage zu Währungen/Ländern');
  }
  assertM.match(terms, /Werbehinweis/, 'Werbehinweis bleibt in den Bedingungen (DE)');
  assertM.match(terms, /advertising disclosure/, 'Werbehinweis bleibt in den Bedingungen (EN)');
}

// Dan 13.12.2026: Arbeitsbuch und Report schicken den Partnercode mit zur Kasse (Karte, Wise; Krypto macht crypto-pay.js).
{
  const { readFileSync } = await import('node:fs');
  const assertM = (await import('node:assert/strict')).default;
  for (const f of ['arbeitsbuch/index.html', 'en/workbook/index.html']) {
    const h = readFileSync(f, 'utf8');
    assertM.match(h, /<script src="\/partner-ref\.js" defer><\/script>/, `${f}: Code aus dem Link wird gemerkt`);
    assertM.match(h, /GK_billingCall\('billing-checkout',\{body:Object\.assign\(\{item:'workbook'[^)]*\},gkp\(\)\)\}\)/, `${f}: Stripe-Aufruf schickt partner_ref`);
    assertM.match(h, /GK_billingCall\('wise-checkout',\{body:Object\.assign\(\{item:'workbook'[^)]*\},gkp\(\)\)\}\)/, `${f}: Wise-Aufruf schickt partner_ref`);
  }
  assertM.match(readFileSync('app/index.html', 'utf8'), /item:"report"[\s\S]{0,120}\(function\(\)\{try\{var v=String\(localStorage\.getItem\("gk-wl-partner-ref"\)/, 'App: Report-Kauf schickt partner_ref');
}

// Dan 13.12.2026 (Korrektur): Arbeitsbuch und Report zählen nicht für die Stufe.
{
  const { readFileSync } = await import('node:fs');
  const assertM = (await import('node:assert/strict')).default;
  const terms = readFileSync('partner-bedingungen/index.html', 'utf8');
  assertM.match(terms, /zählen aber nicht für die Stufe/, 'Bedingungen DE: kein Stufenpunkt für Arbeitsbuch/Report');
  assertM.match(terms, /do not count towards the tier/, 'Bedingungen EN: kein Stufenpunkt für Arbeitsbuch/Report');
  assertM.doesNotMatch(terms, /Verkäufe aller Produkte zählen zusammen|all products together/, 'alte Zählregel darf nicht mehr stehen');
  const { countsForTier } = await import('../whitelabel-partner-policy.mjs');
  assertM.deepEqual(['workbook', 'report', 'plus_5y', 'plus_10y', 'plus_yearly'].map(countsForTier), [false, false, true, true, true]);
}

// Widerspruch 13.12.2026: was Provision bringt, darf nirgends gleichzeitig ausgeschlossen sein.
{
  const { readFileSync } = await import('node:fs');
  const assertM = (await import('node:assert/strict')).default;
  const files = ['partner-bedingungen/index.html', 'partner/index.html', 'en/partner/index.html', 'konto/partner-pilot.js', 'supabase/functions/_shared/whitelabel-email.ts'];
  // Ein Satz schließt aus UND nennt ein provisionsfähiges Produkt = Widerspruch.
  const exclusion = /nicht provisionsfähig|keine Provisionen für|no commissions? on|expressly excluded/i;
  const product = /Einmal-Pässe|Arbeitsbuch|Freiheits-Report|\bBuch\b|\bReport\b|one-time|Workbook|Freedom Report|5[- ]|10[- ]/i;
  for (const f of files) {
    const text = readFileSync(f, 'utf8').replace(/<\/(p|li|h2)>/g, '\n').replace(/<[^>]+>/g, '');
    for (const sentence of text.split(/\n|(?<=[a-zäöü\)]\.)\s+(?=[A-ZÄÖÜ])/)) {
      assertM.ok(!(exclusion.test(sentence) && product.test(sentence)), `${f}: Ausschluss widerspricht der Provision: ${sentence.slice(0, 200)}`);
    }
  }
  const terms = readFileSync('partner-bedingungen/index.html', 'utf8');
  for (const [lang, must] of [['DE', /<p>1\. Provisionsfähig sind[^\n]*5- und 10-Jahres-Pakete[^\n]*Arbeitsbuch[^\n]*Freiheits-Report/], ['EN', /<p>1\. Commission applies[^\n]*5- and 10-year packages[^\n]*Workbook[^\n]*Freedom Report/]])
    assertM.match(terms, must, `Bedingungen ${lang} § 2 Abs. 1 nennt alle provisionsfähigen Produkte`);
  const mail = readFileSync('supabase/functions/_shared/whitelabel-email.ts', 'utf8');
  assertM.doesNotMatch(mail, /Gilt ausschließlich für neue B2B-White-Label-Lizenzen|Applies exclusively to new B2B White-Label/, 'Einladungsmail: alte Beschränkung auf White-Label');
  assertM.doesNotMatch(readFileSync('konto/partner-pilot.js', 'utf8'), /manuelle monatliche Abrechnung|manual monthly settlement(?!s)/i, 'Portal: alte Abrechnungsformulierung' /* Admin-Rückfall „record manual monthly settlements“ bleibt */);
}
