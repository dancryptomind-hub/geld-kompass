// Öffentliche Ja/Nein-Auskunft für eingebettete Rechner: Ist die einbettende Domain lizenziert?
import { handle, HttpError, json, rateLimit, sql } from '../_shared/billing.ts';
import { embedHosts } from '../_shared/fulfillment-policy.ts';

Deno.serve(handle(async(req)=>{
 if(req.method!=='GET')throw new HttpError(405,'method_not_allowed');
 const hosts=embedHosts(new URL(req.url).searchParams.get('host'));
 if(!hosts.length)return json(req,{licensed:false});
 await rateLimit(req,'whitelabel_embed',600,600);
 const db=sql();
 const rows=await db`select 1 from billing.whitelabel_domains d join billing.whitelabel_licenses l on l.id=d.license_id and l.user_id=d.user_id
  where d.hostname in ${db(hosts)} and d.status='active'
  and ((l.status='active' and (l.current_period_end is null or l.current_period_end>now())) or (l.status='past_due' and l.grace_until>now())) limit 1`;
 return json(req,{licensed:rows.length>0});
}));
