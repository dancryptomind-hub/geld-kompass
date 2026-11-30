// Begrenzter E-Mail-Postausgang für Lizenzereignisse. Läuft nur mit explizitem Cron-Secret und Resend-Secrets.
import { admin, sql } from '../_shared/billing.ts';
import { whiteLabelEmail, type WhiteLabelMailTemplate } from '../_shared/whitelabel-email.ts';

Deno.serve(async(req)=>{
 if(req.method!=='POST')return new Response('method_not_allowed',{status:405});
 const cron=Deno.env.get('WHITELABEL_EMAIL_CRON_SECRET')||'';
 if(!cron||req.headers.get('x-cron-secret')!==cron)return new Response('unauthorized',{status:401});
 const key=Deno.env.get('RESEND_API_KEY')||'',from=Deno.env.get('WHITELABEL_EMAIL_FROM')||'';
 if(!key||!from)return new Response('not_configured',{status:503});
 const rows=await sql()`select * from billing.claim_whitelabel_emails(10)`;
 let sent=0,failed=0;
 for(const row of rows){
  try{
   const [{data},licenses]=await Promise.all([admin().auth.admin.getUserById(row.user_id as string),sql()`select plan from billing.whitelabel_licenses where id=${row.license_id} and user_id=${row.user_id}`]);
   const email=data?.user?.email,plan=String(licenses[0]?.plan||'');
   if(!email||!['professional','business'].includes(plan))throw new Error('recipient_not_found');
   const content=whiteLabelEmail(row.template as WhiteLabelMailTemplate,row.lang==='en'?'en':'de',plan);
   const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':String(row.event_key)},body:JSON.stringify({from,to:[email],subject:content.subject,text:content.text})});
   if(!response.ok)throw new Error(`resend_${response.status}`);
   await sql()`select billing.finish_whitelabel_email(${row.id}::uuid,true,null)`;sent++;
  }catch(e){await sql()`select billing.finish_whitelabel_email(${row.id}::uuid,false,${String((e as Error)?.message||'send_failed')})`;failed++;}
 }
 return Response.json({claimed:rows.length,sent,failed});
});
