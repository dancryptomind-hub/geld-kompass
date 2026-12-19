// POST { item: "workbook"|"report"|"plus_yearly"|"max_yearly"|"plus_5y"|"plus_10y"|"whitelabel_...", lang?: "de"|"en" }
// → Wise Business Zahlungsanweisung (Payment Link oder Banküberweisung mit eindeutiger Referenz).
// Stripe (billing-checkout) bleibt vollständig unverändert erhalten.
import { handle, json, HttpError, readJson, rateLimit, sql, userFrom } from "../_shared/billing.ts";
import { isOneTimeItem, normalizeCampaign } from "../../../whitelabel-partner-policy.mjs";
import { resolveOneTimePartner } from "../_shared/partner-attribution.ts";
import { buildWiseReference, resolveWiseInstruction, wiseCatalogItem, wiseEnabledError, whiteLabelWiseItem } from "../_shared/wise.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const env = {
    WISE_ENABLED: Deno.env.get("WISE_ENABLED"),
    WISE_PAYMENT_LINKS_JSON: Deno.env.get("WISE_PAYMENT_LINKS_JSON"),
    WISE_ACCOUNT_IBAN: Deno.env.get("WISE_ACCOUNT_IBAN"),
    WISE_ACCOUNT_HOLDER: Deno.env.get("WISE_ACCOUNT_HOLDER"),
    WISE_ACCOUNT_BIC: Deno.env.get("WISE_ACCOUNT_BIC"),
  };
  const disabled = wiseEnabledError(env);
  if (disabled) throw new HttpError(503, disabled);

  const body = await readJson(req);
  const isWhiteLabel=typeof body.plan==="string";
  let found,wl:null|{offerId:string|null;domainLimit:number;interval:string}=null;
  if(isWhiteLabel){
    try{
      const interval=body.interval==="year"?"year":"month",resolved=whiteLabelWiseItem(String(body.plan),interval,Date.now());
      found={key:resolved.key,item:resolved.item};wl={offerId:resolved.offerId,domainLimit:resolved.domainLimit,interval};
    }catch{throw new HttpError(400,"invalid_selection");}
  }else found=wiseCatalogItem(body.item);
  if (!found) throw new HttpError(400, "unknown_item");
  if (found.key.startsWith("max_") && Deno.env.get("MAX_ENABLED") === "0") throw new HttpError(503, "not_available");

  await rateLimit(req, "wise_checkout", 10, 600);
  const lang = body.lang === "en" ? "en" : "de";
  const user = await userFrom(req);
  if (found.item.needsUser && (!user || !user.email_confirmed_at)) {
    throw new HttpError(401, "login_required");
  }
  if (user) await rateLimit(req, "wise_checkout_user", 20, 3600, user.id);

  if(wl&&user){
    const live=await sql()`select plan,provider from billing.whitelabel_licenses where user_id=${user.id} and status in('active','past_due') and (current_period_end is null or current_period_end>now()) order by current_period_end desc nulls last limit 1`;
    if(live[0]&&(live[0].provider!=='wise'||live[0].plan!==body.plan))return json(req,{already:true,plan:live[0].plan});
  }

  // Partner-Programm: Empfehlungscode für Einmalprodukte (Pässe, Arbeitsbuch, Report); ein ungültiger Code ändert den Kauf nicht.
  let partnerCode: string | null = null;
  const partnerCampaign = normalizeCampaign(body.partner_campaign) || null;
  if (!wl && isOneTimeItem(found.key)) {
    partnerCode = await resolveOneTimePartner(body.partner_ref, user && user.email_confirmed_at ? { id: user.id, email: user.email } : null).catch(() => null);
  }

  const reference = buildWiseReference(found.item.code);
  const instruction = resolveWiseInstruction(found.key, found.item, reference, env);
  if (!instruction) throw new HttpError(503, "wise_not_configured");

  if(wl&&user){
    const checkouts=await sql()`insert into billing.whitelabel_checkouts(user_id,provider,plan,currency,amount_cents,regular_amount_cents,domain_limit,offer_id,state,provider_reference) values(${user.id},'wise',${String(body.plan)},'EUR',${found.item.amountCents},${body.plan==='professional'?(wl.interval==='year'?89995:7995):(wl.interval==='year'?219995:19995)},${wl.domainLimit},${wl.offerId},'pending',${reference}) returning id`;
    await sql()`insert into billing.wise_payments(reference,user_id,item,amount_cents,currency,mode,status,lang,whitelabel_checkout_id,interval) values(${reference},${user.id},${found.key},${found.item.amountCents},'EUR',${instruction.mode},'pending',${lang},${checkouts[0].id},${wl.interval})`;
  }else await sql()`insert into billing.wise_payments (reference,user_id,item,amount_cents,currency,mode,status,lang,partner_code,partner_campaign) values(${reference},${user?.id??null},${found.key},${found.item.amountCents},${found.item.currency},${instruction.mode},'pending',${lang},${partnerCode},${partnerCode?partnerCampaign:null})`;

  return json(req, instruction, 200);
}));
