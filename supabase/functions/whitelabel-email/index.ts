// Begrenzter E-Mail-Postausgang für Lizenzereignisse. Läuft nur mit explizitem Cron-Secret und Brevo- (primär) oder Resend-Secrets.
import { admin, sql } from '../_shared/billing.ts';
import { buildMailProviderRequest, parseEmailSender, whiteLabelEmail, type WhiteLabelMailTemplate } from '../_shared/whitelabel-email.ts';

Deno.serve(async(req)=>{
 if(req.method!=='POST')return new Response('method_not_allowed',{status:405});
 const cron=Deno.env.get('WHITELABEL_EMAIL_CRON_SECRET')||'';
 if(!cron||req.headers.get('x-cron-secret')!==cron)return new Response('unauthorized',{status:401});
 const brevoKey=Deno.env.get('BREVO_API_KEY')||'',resendKey=Deno.env.get('RESEND_API_KEY')||'',from=Deno.env.get('WHITELABEL_EMAIL_FROM')||'';
 if((!brevoKey&&!resendKey)||!parseEmailSender(from))return new Response('not_configured',{status:503});
 const rows=await sql()`select * from billing.claim_whitelabel_emails(10)`;
 let sent=0,failed=0;
 for(const row of rows){
  try{
   const guest=!row.user_id;
   const [account,licenses]=await Promise.all([guest?Promise.resolve(null):admin().auth.admin.getUserById(row.user_id as string),sql()`select plan,claim_email from billing.whitelabel_licenses where id=${row.license_id}`]);
   const email=guest?String(row.email||licenses[0]?.claim_email||''):account?.data?.user?.email,plan=String(licenses[0]?.plan||'');
   if(!email||!['professional','business'].includes(plan))throw new Error('recipient_not_found');
   const content=whiteLabelEmail(row.template as WhiteLabelMailTemplate,row.lang==='en'?'en':'de',plan,guest);
   const mailReq=buildMailProviderRequest({brevoKey,resendKey,from,to:email,subject:content.subject,text:content.text,eventKey:String(row.event_key)});
   if(!mailReq)throw new Error('not_configured');
   const response=await fetch(mailReq.url,{method:'POST',headers:mailReq.headers,body:mailReq.body});
   if(!response.ok)throw new Error(`${mailReq.provider}_${response.status}`);
   await sql()`select billing.finish_whitelabel_email(${row.id}::uuid,true,null)`;sent++;
  }catch(e){await sql()`select billing.finish_whitelabel_email(${row.id}::uuid,false,${String((e as Error)?.message||'send_failed')})`;failed++;}
 }
 return Response.json({claimed:rows.length,sent,failed});
});
