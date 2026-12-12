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
 // Rechenbeispiele nachrechnen (10 %, Netto = bezahlter Betrag)
 const fmt=c=>new Intl.NumberFormat(lang==='de'?'de-DE':'en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}).format(c/100);
 for(const c of [3*Math.round(PLUS_PRICES_EUR.month*0.1),Math.round(PLUS_PRICES_EUR.year*0.1),3*7900*0.1,89900*0.1,3*19900*0.1,219900*0.1])assert.ok(text.includes(fmt(Math.round(c))),`${file}: Beispiel ${fmt(Math.round(c))} fehlt`);
 // Links
 assert.match(html,/href="\/partner-bedingungen\/(\?lang=en)?"/,file+': Link zu den Bedingungen fehlt');
 assert.match(html,/mailto:kontakt@geld-kompass\.com\?subject=White-Label%20Partner/,file+': Bewerbung fehlt');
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
