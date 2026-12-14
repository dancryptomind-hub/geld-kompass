// Separater White-Label-Checkout. Bestehende Plus-/PDF-Checkouts werden nicht berührt.
import { normalizeCampaign } from "../../../whitelabel-partner-policy.mjs";
import { checkoutQuote } from "../../../whitelabel-policy.mjs";
import { claimHashFrom } from "../_shared/claim.ts";
import { whiteLabelInvoiceFooter } from "../_shared/fulfillment-policy.ts";
import { handle,json,HttpError,readJson,rateLimit,userFrom,sql,stripe,customerFor,ensureWhiteLabelPrice,ensureWhiteLabelOfferCoupon,usdPricesEnabled,SITE } from "../_shared/billing.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

Deno.serve(handle(async(req)=>{
 if(req.method!=="POST")throw new HttpError(405,"method_not_allowed");
 if(Deno.env.get("WHITELABEL_CHECKOUT_ENABLED")!=="1")throw new HttpError(503,"whitelabel_checkout_not_enabled");
 const body=await readJson(req),plan=String(body.plan||""),currency=String(body.currency||"").toUpperCase(),lang=body.lang==="en"?"en":"de";
 // Nur Monat oder Jahr; jede andere Laufzeit (z. B. eine 5-Jahres-Lizenz) wird abgelehnt, nicht stillschweigend ersetzt.
 if(body.interval!==undefined&&body.interval!=="month"&&body.interval!=="year")throw new HttpError(400,"invalid_selection");
 const interval:"month"|"year"=body.interval==="year"?"year":"month";
 const offerRevision='first_month_2026';
 let quote;
 try{quote=checkoutQuote(plan,currency,Date.now(),interval);}catch{throw new HttpError(400,"invalid_selection");}
 // Jahreslizenz in Dollar erst mit dem Dollar-Schalter (die Monatslizenz in Dollar gibt es schon).
 if(interval==="year"&&currency==="USD"&&!usdPricesEnabled())throw new HttpError(409,"currency_unavailable");
 const user=await userFrom(req);
 // Ohne Konto zahlen: Die Lizenz gehört nach der Zahlung der E-Mail-Adresse, die Stripe erfasst.
 const guest=!user||!user.email_confirmed_at;
 if(guest&&req.headers.get("authorization")&&user&&!user.email_confirmed_at)throw new HttpError(401,"email_not_confirmed");
 await rateLimit(req,"whitelabel_checkout",10,600,user?.id);
 const live=guest?[]:await sql()`select id,plan,status from billing.whitelabel_licenses where user_id=${user!.id} and status in('active','past_due') and (current_period_end is null or current_period_end>now()) order by current_period_end desc nulls last limit 1`;
 if(live[0])return json(req,{already:true,plan:live[0].plan});
 const previous=guest?[]:await sql()`select id,plan,currency,billing_interval,offer_id,checkout_session_id from billing.whitelabel_checkouts where user_id=${user!.id} and provider='stripe' and state in('reserved','pending') order by created_at desc limit 1`;
 if(previous[0]?.checkout_session_id){
  const existing=await stripe().checkout.sessions.retrieve(previous[0].checkout_session_id as string).catch(()=>null);
  if(existing?.status==="open"&&previous[0].plan===plan&&previous[0].currency===currency&&(previous[0].billing_interval||'month')===interval&&(previous[0].offer_id||null)===(quote.offer?.id||null)&&(!quote.offer||existing.metadata?.gk_wl_offer_revision===offerRevision)&&existing.url)return json(req,{url:existing.url});
  if(existing?.status==="open")await stripe().checkout.sessions.expire(existing.id).catch(()=>null);
  await sql()`update billing.whitelabel_checkouts set state='expired',updated_at=now() where id=${previous[0].id}::uuid and state in('reserved','pending')`;
 }
 const rows=await sql()`insert into billing.whitelabel_checkouts(user_id,provider,plan,currency,billing_interval,amount_cents,regular_amount_cents,domain_limit,offer_id,state) values(${guest?null:user!.id},'stripe',${plan},${currency},${interval},${quote.amount},${quote.regularAmount},${quote.domainLimit},${quote.offer?.id||null},'reserved') returning id`;
 const intent=String(rows[0].id),price=await ensureWhiteLabelPrice(quote),coupon=await ensureWhiteLabelOfferCoupon(quote),customer=guest?null:await customerFor(user!);
 // Optionaler B2B-Partnerpilot: nur aktiv, wenn serverseitig freigeschaltet. Niemals Auswirkung auf Preise oder bestehende Checkouts.
 let partnerCode:string|null=null;
 const partnerStore=body.partner_ref?pgPartnerStore():null;
 if(partnerStore&&await isPartnerPilotActive(partnerStore)){
  const partnerEngine=new PartnerPilotEngine(partnerStore,isPartnerSandboxAllowed());
  const validated=await partnerEngine.validateCheckoutReferral({rawPartnerCode:body.partner_ref,buyerUser:guest?null:{id:user!.id,email:user!.email},buyerStripeCustomerId:customer,plan:plan as "professional"|"business"}).catch(()=>null);
  if(validated){
   partnerCode=validated.partnerCode;
   await sql()`update billing.whitelabel_checkouts set partner_code=${partnerCode} where id=${intent}::uuid`.catch(()=>{});
  }
 }
 const integrationSuffix=intent.replace(/[^a-f]/gi,'').slice(-8).padStart(8,'a').toLowerCase();
 try{
  const session=await stripe().checkout.sessions.create({
   mode:"subscription",...(customer?{customer}:{}),line_items:[{price,quantity:1}],...(guest?{}:{client_reference_id:user!.id}),locale:lang,
   integration_identifier:`geldkompass_whitelabel_${integrationSuffix}`,
   success_url:`${SITE}/${lang==='en'?'en/embed':'einbinden'}/?wl_checkout=success&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${SITE}/${lang==='en'?'en/embed':'einbinden'}/?wl_checkout=cancelled`,
   billing_address_collection:"required",...(customer?{customer_update:{address:"auto",name:"auto"}}:{}),
   ...(coupon?{discounts:[{coupon}]}:{}),
   ...(!coupon?{allow_promotion_codes:false}:{}),
   // Keine Pflicht-Zustimmung: Stripe verlangt dafür eine AGB-Adresse in den Geschäftsdaten, die es noch nicht gibt. Der Umfang steht vor dem Kauf auf der Kasse.
   custom_text:{submit:{message:lang==='en'?'Digital licence for 11 embeddable calculators on your registered company domains (Professional: up to 3, Business: up to 10). No client websites or reseller rights. Cancel any time at the end of the billing period in the customer portal.':'Digitale Lizenz für 11 einbettbare Rechner auf deinen eingetragenen Unternehmensdomains (Professional: bis zu 3, Business: bis zu 10). Keine Kundenwebsites oder Reseller-Rechte. Zum Ende des Abrechnungszeitraums jederzeit im Kundenportal kündbar.'}},
   tax_id_collection:{enabled:true},
   subscription_data:{invoice_settings:{footer:whiteLabelInvoiceFooter(lang)},metadata:{gk_scope:"whitelabel",gk_plan:plan,gk_interval:interval,...(quote.offer?{gk_wl_offer_revision:offerRevision}:{}),...(guest?{gk_guest:"1"}:{gk_user:user!.id}),...(partnerCode?{gk_partner_ref:partnerCode,...(normalizeCampaign(body.partner_campaign)?{gk_partner_campaign:normalizeCampaign(body.partner_campaign)!}:{})}:{}),gk_lang:lang,gk_wl_intent:intent}},
   metadata:{gk_scope:"whitelabel",gk_plan:plan,gk_interval:interval,...(quote.offer?{gk_wl_offer_revision:offerRevision}:{}),...(guest?{gk_guest:"1",...(claimHashFrom(body)?{gk_claim_hash:claimHashFrom(body)!}:{})}:{gk_user:user!.id}),...(partnerCode?{gk_partner_ref:partnerCode,...(normalizeCampaign(body.partner_campaign)?{gk_partner_campaign:normalizeCampaign(body.partner_campaign)!}:{})}:{}),gk_lang:lang,gk_wl_intent:intent},
  },{idempotencyKey:"gk-wl-"+intent});
  await sql()`update billing.whitelabel_checkouts set state='pending',checkout_session_id=${session.id},updated_at=now() where id=${intent}::uuid`;
  return json(req,{url:session.url});
 }catch(e){
  await sql()`update billing.whitelabel_checkouts set state='failed',updated_at=now() where id=${intent}::uuid and state='reserved'`.catch(()=>{});
  throw e;
 }
}));
