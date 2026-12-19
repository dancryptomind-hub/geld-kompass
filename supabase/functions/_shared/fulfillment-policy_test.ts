import { purchaseProduct } from './fulfillment-policy.ts';
import * as fulfillment from './fulfillment-policy.ts';
function eq(a:unknown,b:unknown){if(a!==b)throw new Error(`${a} != ${b}`);}
Deno.test('Einbettungs-Domain passt mit und ohne www, Unsinn nicht',()=>{
 eq(JSON.stringify(fulfillment.embedHosts('www.Firma.de')),JSON.stringify(['www.firma.de','firma.de']));
 eq(JSON.stringify(fulfillment.embedHosts('firma.de')),JSON.stringify(['firma.de','www.firma.de']));
 eq(JSON.stringify(fulfillment.embedHosts("x'; drop")),'[]');
 eq(JSON.stringify(fulfillment.embedHosts(null)),'[]');
});
Deno.test('Nur bestätigte eigene Einmalprodukte erhalten einen Download',()=>{
 const s={mode:'payment',payment_status:'paid',metadata:{gk_item:'workbook'}};
 eq(purchaseProduct(s),'gk_workbook_de');
 eq(purchaseProduct({...s,metadata:{gk_item:'report'}}),'gk_freedom_report');
 for(const metadata of [null,{}, {gk_item:'other'}, {gk_item:'plus_monthly'}])eq(purchaseProduct({...s,metadata}),null);
 for(const payment_status of ['unpaid','unknown',''])eq(purchaseProduct({...s,payment_status}),null);
 eq(purchaseProduct({...s,mode:'subscription'}),null);
 eq(purchaseProduct({...s,payment_status:'no_payment_required'}),'gk_workbook_de');
});

Deno.test('Nur eigene Professional- und Business-Abos werden als White-Label-Lizenz erkannt',()=>{
 const candidate=(fulfillment as Record<string,unknown>).whiteLabelSubscription;
 eq(typeof candidate,'function');
 const whiteLabelSubscription=candidate as (subscription:Record<string,unknown>)=>Record<string,unknown>|null;
 const subscription=(plan:string,status='active')=>({
  id:'sub_fixture',status,customer:'cus_fixture',cancel_at_period_end:false,
  metadata:{gk_scope:'whitelabel',gk_plan:plan,gk_user:'11111111-1111-4111-8111-111111111111'},
  items:{data:[{current_period_end:1800000000,price:{currency:'eur',lookup_key:`gk_whitelabel_${plan}_monthly_eur`,product:`gk_whitelabel_${plan}`}}]},
 });
 eq(JSON.stringify(whiteLabelSubscription(subscription('professional'))),JSON.stringify({plan:'professional',interval:'month',userId:'11111111-1111-4111-8111-111111111111',domainLimit:3,status:'active',currency:'EUR',lookup:'gk_whitelabel_professional_monthly_eur',currentPeriodEnd:1800000000,cancelAtPeriodEnd:false}));
 eq(JSON.stringify(whiteLabelSubscription(subscription('business','past_due'))),JSON.stringify({plan:'business',interval:'month',userId:'11111111-1111-4111-8111-111111111111',domainLimit:10,status:'past_due',currency:'EUR',lookup:'gk_whitelabel_business_monthly_eur',currentPeriodEnd:1800000000,cancelAtPeriodEnd:false}));
 for(const status of ['trialing','paused','canceled','unpaid','incomplete','incomplete_expired']){
  const expected={trialing:'active',paused:'suspended',canceled:'cancelled',unpaid:'past_due',incomplete:'pending',incomplete_expired:'cancelled'}[status];
  eq(whiteLabelSubscription(subscription('professional',status))?.status,expected);
 }
 eq(whiteLabelSubscription(subscription('agency')),null);
 const foreign=subscription('professional');foreign.metadata.gk_scope='plus';eq(whiteLabelSubscription(foreign),null);
 const wrongProduct=subscription('professional');wrongProduct.items.data[0].price.product='gk_plus';eq(whiteLabelSubscription(wrongProduct),null);
 const wrongLookup=subscription('business');wrongLookup.items.data[0].price.lookup_key='gk_whitelabel_professional_monthly_eur';eq(whiteLabelSubscription(wrongLookup),null);
 const missingUser=subscription('professional');missingUser.metadata.gk_user='spoofed';eq(whiteLabelSubscription(missingUser),null);
});

Deno.test('White-Label-Domains werden eindeutig normalisiert und unsichere Eingaben abgewiesen',()=>{
 const candidate=(fulfillment as Record<string,unknown>).normalizeWhiteLabelDomain;eq(typeof candidate,'function');
 const normalize=candidate as (value:unknown)=>string|null;
 for(const [raw,want] of [['Example.COM.','example.com'],['  app.example.co.uk  ','app.example.co.uk'],['xn--bcher-kva.example','xn--bcher-kva.example']])eq(normalize(raw),want);
 for(const raw of ['',null,'localhost','https://example.com','*.example.com','example.com/path','-bad.example','bad-.example','two..example.com','example'])eq(normalize(raw),null);
});

Deno.test('Gast-Abo ohne Konto wird mit userId null als White-Label-Lizenz erkannt',()=>{
 const whiteLabelSubscription=(fulfillment as Record<string,unknown>).whiteLabelSubscription as (subscription:Record<string,unknown>)=>Record<string,unknown>|null;
 const guest=(metadata:Record<string,string>)=>({status:'active',cancel_at_period_end:false,metadata,
  items:{data:[{current_period_end:1800000000,price:{currency:'eur',lookup_key:'gk_whitelabel_professional_monthly_eur',product:'gk_whitelabel_professional'}}]}});
 const ok=whiteLabelSubscription(guest({gk_scope:'whitelabel',gk_plan:'professional',gk_guest:'1'}));
 eq(ok?.userId,null);eq(ok?.plan,'professional');eq(ok?.domainLimit,3);
 eq(whiteLabelSubscription(guest({gk_scope:'whitelabel',gk_plan:'professional'})),null);
 eq(whiteLabelSubscription(guest({gk_scope:'whitelabel',gk_plan:'professional',gk_guest:'1',gk_user:'kein-uuid'}))?.userId,null);
 eq(whiteLabelSubscription(guest({gk_scope:'other',gk_plan:'professional',gk_guest:'1'})),null);
});

Deno.test("White-Label in Pfund: Live-Preise £79/£199 ergeben die richtige Lizenz (Gast und Konto)", () => {
  for (const [plan, limit] of [["professional", 3], ["business", 10]] as const) {
    const price = { currency: "gbp", lookup_key: `gk_whitelabel_${plan}_monthly_gbp`, product: `gk_whitelabel_${plan}` };
    const guest = fulfillment.whiteLabelSubscription({ status: "active", metadata: { gk_scope: "whitelabel", gk_plan: plan, gk_guest: "1" }, items: { data: [{ current_period_end: 1799000000, price }] } });
    if (!guest || guest.plan !== plan || guest.currency !== "GBP" || guest.domainLimit !== limit || guest.status !== "active" || guest.userId !== null || guest.lookup !== price.lookup_key) throw new Error("Gast GBP " + plan + ": " + JSON.stringify(guest));
    const user = fulfillment.whiteLabelSubscription({ status: "active", metadata: { gk_scope: "whitelabel", gk_plan: plan, gk_user: "1b97e93d-858c-4588-8660-62a2d587db58" }, items: { data: [{ price }] } });
    if (!user || user.userId !== "1b97e93d-858c-4588-8660-62a2d587db58" || user.currency !== "GBP") throw new Error("Konto GBP " + plan + ": " + JSON.stringify(user));
    // Gegenprobe: Pfund-Betrag mit Euro-Preisschlüssel darf keine Lizenz ergeben.
    if (fulfillment.whiteLabelSubscription({ status: "active", metadata: { gk_scope: "whitelabel", gk_plan: plan, gk_guest: "1" }, items: { data: [{ price: { ...price, lookup_key: `gk_whitelabel_${plan}_monthly_eur` } }] } }) !== null) throw new Error("falscher Preisschlüssel akzeptiert");
  }
});

Deno.test("White-Label-Rechnung trägt den Reverse-Charge-Hinweis (DE/EN, Stripe-Grenze 5000 Zeichen)", () => {
  const de = fulfillment.whiteLabelInvoiceFooter("de"), en = fulfillment.whiteLabelInvoiceFooter("en");
  if (!/Reverse Charge/.test(de) || !/schuldet der Kunde/.test(de)) throw new Error("DE-Hinweis fehlt: " + de);
  if (!/^Reverse charge/.test(en) || !/customer is liable/.test(en)) throw new Error("EN-Hinweis fehlt: " + en);
  if (de.length > 5000 || en.length > 5000) throw new Error("Fußzeile zu lang");
});
Deno.test("White-Label-Kasse fragt die Steuernummer ab und setzt die Rechnungs-Fußzeile", async () => {
  const src = await Deno.readTextFile(new URL("../whitelabel-checkout/index.ts", import.meta.url));
  if (!/tax_id_collection:\{enabled:true\}/.test(src)) throw new Error("tax_id_collection fehlt");
  if (!/invoice_settings:\{footer:whiteLabelInvoiceFooter\(lang\)\}/.test(src)) throw new Error("Fußzeile fehlt");
});

Deno.test("Jahreslizenz: Stripe-Preis mit Jahrestakt wird erkannt, falscher Lookup oder Fremdwährung nicht",async()=>{
 const fulfillment=await import("./fulfillment-policy.ts");
 const sub=(plan:string,lookup:string,interval:string,currency='eur',count=1)=>({status:'active',metadata:{gk_scope:'whitelabel',gk_plan:plan,gk_user:'11111111-1111-4111-8111-111111111111'},
  items:{data:[{current_period_end:1830000000,price:{currency,lookup_key:lookup,product:`gk_whitelabel_${plan}`,recurring:{interval,interval_count:count}}}]}});
 const y=fulfillment.whiteLabelSubscription(sub('professional','gk_whitelabel_professional_yearly_eur','year'));
 eq(y?.interval,'year');eq(y?.lookup,'gk_whitelabel_professional_yearly_eur');eq(y?.currentPeriodEnd,1830000000);
 eq(fulfillment.whiteLabelSubscription(sub('business','gk_whitelabel_business_yearly_eur','year'))?.interval,'year');
 // Takt und Lookup-Key müssen zusammenpassen.
 eq(fulfillment.whiteLabelSubscription(sub('professional','gk_whitelabel_professional_monthly_eur','year')),null);
 eq(fulfillment.whiteLabelSubscription(sub('professional','gk_whitelabel_professional_yearly_eur','month')),null);
 eq(fulfillment.whiteLabelSubscription(sub('professional','gk_whitelabel_professional_yearly_eur','year','eur',2)),null);
 eq(fulfillment.whiteLabelSubscription(sub('professional','gk_whitelabel_professional_yearly_gbp','year','gbp')),null);
 eq(fulfillment.whiteLabelSubscription(sub('professional','gk_whitelabel_professional_monthly_gbp','month','gbp'))?.interval,'month');
});

Deno.test("White-Label-Kasse lehnt jede andere Laufzeit als Monat oder Jahr ab (keine 5-Jahres-Lizenz)", async () => {
  const src = await Deno.readTextFile(new URL("../whitelabel-checkout/index.ts", import.meta.url));
  if (!src.includes('body.interval!=="month"&&body.interval!=="year"')) throw new Error("Laufzeit-Prüfung fehlt");
  if (/five|5y|5_year|fuenf/i.test(src)) throw new Error("5-Jahres-Lizenz darf in der Kasse nicht vorkommen");
});

Deno.test('Zahlungsmarker nur für bezahlte White-Label-Abos mit gültiger Zuordnung',()=>{
 const intentId='11111111-1111-4111-8111-111111111111';
 const s={mode:'subscription',payment_status:'paid',subscription:'sub_synthetic',metadata:{gk_wl_intent:intentId}};
 eq(JSON.stringify(fulfillment.paidWhiteLabelCheckout(s)),JSON.stringify({intentId,subscriptionId:'sub_synthetic'}));
 eq(fulfillment.paidWhiteLabelCheckout({...s,subscription:{id:'sub_expanded'}})?.subscriptionId,'sub_expanded');
 for(const payment_status of ['unpaid','no_payment_required','unknown'])eq(fulfillment.paidWhiteLabelCheckout({...s,payment_status}),null);
 for(const metadata of [null,{}, {gk_wl_intent:'------------------------------------'}, {gk_plus_intent:intentId}])eq(fulfillment.paidWhiteLabelCheckout({...s,metadata}),null);
 eq(fulfillment.paidWhiteLabelCheckout({...s,subscription:null}),null);
 eq(fulfillment.paidWhiteLabelCheckout({...s,mode:'payment'}),null);
});
