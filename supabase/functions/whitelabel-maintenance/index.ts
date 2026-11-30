// Interner Wartungslauf: setzt abgelaufene Wise-Lizenzen auf Kulanz und sperrt unbezahlte Lizenzen nach 24 Stunden.
import { refreshWhiteLabelEntitlement, sql } from "../_shared/billing.ts";

Deno.serve(async(req)=>{
 if(req.method!=="POST")return new Response("method_not_allowed",{status:405});
 const secret=Deno.env.get("WHITELABEL_MAINTENANCE_CRON_SECRET")||"";
 if(!secret||req.headers.get("x-cron-secret")!==secret)return new Response("unauthorized",{status:401});
 try{
  const rows=await sql()`select * from billing.reconcile_whitelabel_licenses()`;
  const users=[...new Set(rows.map(row=>String(row.user_id)).filter(Boolean))];
  for(const userId of users)await refreshWhiteLabelEntitlement(userId);
  return Response.json({updated:users.length});
 }catch(error){
  console.error("whitelabel maintenance failed",(error as Error)?.message);
  return new Response("server_error",{status:500});
 }
});
