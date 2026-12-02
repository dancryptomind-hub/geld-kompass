// Angemeldete Käufer lesen ihre White-Label-Lizenz und verwalten ausschließlich eigene Domains.
import { handle, HttpError, json, rateLimit, readJson, refreshWhiteLabelEntitlement, sql, userFrom } from "../_shared/billing.ts";
import { normalizeWhiteLabelDomain } from "../_shared/fulfillment-policy.ts";

async function currentLicense(userId:string){
 const rows=await sql()`select id,plan,status,provider,currency,domain_limit,current_period_end,grace_until,cancel_at_period_end from billing.whitelabel_licenses where user_id=${userId} order by case status when 'active' then 0 when 'past_due' then 1 when 'pending' then 2 else 3 end,current_period_end desc nulls last limit 1`;
 return rows[0]||null;
}

Deno.serve(handle(async(req)=>{
 if(!['GET','POST'].includes(req.method))throw new HttpError(405,'method_not_allowed');
 const user=await userFrom(req);
 if(!user||!user.email_confirmed_at)throw new HttpError(401,'login_required');
 await rateLimit(req,'whitelabel_license',60,600,user.id);
 // Ohne Konto bezahlt: Lizenz mit der bestätigten Adresse dieses Kontos übernehmen.
 const claimed=await sql()`select billing.claim_whitelabel_licenses(${user.id}::uuid) as n`;
 if(Number(claimed[0]?.n)>0)await refreshWhiteLabelEntitlement(user.id);
 const license=await currentLicense(user.id);
 if(!license)return json(req,{license:null,domains:[]});
 if(req.method==='POST'){
  const body=await readJson(req),action=String(body.action||'');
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
 return json(req,{license:{plan:license.plan,status:license.status,provider:license.provider,currency:license.currency,domainLimit:license.domain_limit,currentPeriodEnd:license.current_period_end,graceUntil:license.grace_until,cancelAtPeriodEnd:license.cancel_at_period_end},domains});
}));
