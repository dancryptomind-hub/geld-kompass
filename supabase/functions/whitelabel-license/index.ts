// Angemeldete Käufer lesen ihre White-Label-Lizenz und verwalten ausschließlich eigene Domains.
import { handle, HttpError, json, rateLimit, readJson, refreshWhiteLabelEntitlement, sql, userFrom } from "../_shared/billing.ts";
import { normalizeWhiteLabelDomain } from "../_shared/fulfillment-policy.ts";
import { verifiedGuestSubscription } from "../_shared/claim.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

async function currentLicense(userId:string){
 const rows=await sql()`select id,plan,status,provider,currency,billing_interval,domain_limit,current_period_end,grace_until,cancel_at_period_end from billing.whitelabel_licenses where user_id=${userId} order by case status when 'active' then 0 when 'past_due' then 1 when 'pending' then 2 else 3 end,current_period_end desc nulls last limit 1`;
 return rows[0]||null;
}

Deno.serve(handle(async(req)=>{
 if(!['GET','POST'].includes(req.method))throw new HttpError(405,'method_not_allowed');
 const user=await userFrom(req);
 if(!user||!user.email_confirmed_at)throw new HttpError(401,'login_required');
 await rateLimit(req,'whitelabel_license',60,600,user.id);
 // Ohne Konto bezahlt: Lizenz mit der bestätigten Adresse dieses Kontos übernehmen.
 // Mit Kaufnachweis (Session + Geheimnis aus dem Kauf-Browser) auch bei abweichender Kauf-E-Mail übernehmen.
 let viaProof=0;
 const input=req.method==='POST'?await readJson(req).catch(()=>({})) as Record<string,unknown>:{};
 if(input.action==='claim'){
  const sub=await verifiedGuestSubscription(input.session_id,input.secret,'whitelabel');
  if(sub){
   const r=await sql()`update billing.whitelabel_licenses set user_id=${user.id}::uuid,updated_at=now() where provider='stripe' and provider_reference=${sub} and user_id is null and status in('active','past_due') returning id,stripe_customer_id,claim_email`;
   if(r[0]){
    viaProof=1;await sql()`update billing.whitelabel_email_outbox set user_id=${user.id}::uuid where user_id is null and license_id=${r[0].id}::uuid`;if(r[0].stripe_customer_id)await sql()`insert into billing.customers(user_id,stripe_customer_id) values(${user.id}::uuid,${r[0].stripe_customer_id}) on conflict(user_id) do nothing`;
    const pStore=pgPartnerStore();
    if(await isPartnerPilotActive(pStore)){
     const pe=new PartnerPilotEngine(pStore,isPartnerSandboxAllowed());
     await pe.linkClaimedAccount({stripeSubscriptionId:sub,userId:user.id,email:user.email}).catch(()=>{});
    }
   }
  }
 }
 const claimed=await sql()`select billing.claim_whitelabel_licenses(${user.id}::uuid) as n`;
 if(Number(claimed[0]?.n)>0){
  const pStore=pgPartnerStore();
  if(await isPartnerPilotActive(pStore)){
   const pe=new PartnerPilotEngine(pStore,isPartnerSandboxAllowed());
   const owned=await sql()`select provider_reference from billing.whitelabel_licenses where user_id=${user.id}::uuid and provider='stripe'`;
   for(const row of owned)await pe.linkClaimedAccount({stripeSubscriptionId:String(row.provider_reference),userId:user.id,email:user.email}).catch(()=>{});
  }
 }
 if(Number(claimed[0]?.n)+viaProof>0)await refreshWhiteLabelEntitlement(user.id);
 if(input.action==='claim'){const l=await currentLicense(user.id);return json(req,{claimed:Number(claimed[0]?.n)+viaProof,license:l});}
 const license=await currentLicense(user.id);
 if(!license)return json(req,{license:null,domains:[]});
 if(req.method==='POST'){
  const body=input,action=String(body.action||'');
  if(action==='add_domain'){
   const now=Date.now(),period=license.current_period_end?new Date(license.current_period_end as Date).getTime():0,grace=license.grace_until?new Date(license.grace_until as Date).getTime():0;
   const entitled=license.status==='active'&&(!period||period>now)||license.status==='past_due'&&grace>now;
   if(!entitled)throw new HttpError(409,'license_not_active');
   const hostname=normalizeWhiteLabelDomain(body.hostname);
   if(!hostname)throw new HttpError(400,'invalid_domain');
   try{await sql()`insert into billing.whitelabel_domains(license_id,user_id,hostname,status) values(${license.id},${user.id},${hostname},'active') on conflict(license_id,hostname) do update set status='active',updated_at=now()`;}
   catch(e){const message=String((e as Error)?.message||'');if(message.includes('domain_limit_reached'))throw new HttpError(409,'domain_limit_reached');if(message.includes('whitelabel_domains_hostname_key'))throw new HttpError(409,'domain_in_use');throw e;}
  }else if(action==='remove_domain'){
   const hostname=normalizeWhiteLabelDomain(body.hostname);
   if(!hostname)throw new HttpError(400,'invalid_domain');
   await sql()`delete from billing.whitelabel_domains where license_id=${license.id} and user_id=${user.id} and hostname=${hostname}`;
  }else throw new HttpError(400,'invalid_action');
 }
 const domains=await sql()`select hostname,status,created_at from billing.whitelabel_domains where license_id=${license.id} and user_id=${user.id} order by hostname`;
 return json(req,{license:{plan:license.plan,status:license.status,provider:license.provider,currency:license.currency,interval:license.billing_interval==='year'?'year':'month',domainLimit:license.domain_limit,currentPeriodEnd:license.current_period_end,graceUntil:license.grace_until,cancelAtPeriodEnd:license.cancel_at_period_end},domains});
}));
