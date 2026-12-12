import postgres from 'npm:postgres@3.4.5';
import {billingAlert} from '../_shared/billing-alerts.ts';
import {buildMailProviderRequest,parseEmailSender} from '../_shared/whitelabel-email.ts';
const db=postgres(Deno.env.get('SUPABASE_DB_URL')||'',{prepare:false,max:2});
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return new Response('method_not_allowed',{status:405});
 const secret=Deno.env.get('WHITELABEL_EMAIL_CRON_SECRET')||'';
 if(!secret||req.headers.get('x-cron-secret')!==secret)return new Response('unauthorized',{status:401});
 const from=Deno.env.get('WHITELABEL_EMAIL_FROM')||'';
 if(!parseEmailSender(from))return new Response('not_configured',{status:503});
 let token:string|undefined,channel='live';
 try{
  const raw=await req.text();if(raw.length>1024)return new Response('too_large',{status:413});
  const body=JSON.parse(raw||'{}');const test=body?.test===true;channel=test?'self-test':'live';
  const rows=await db`select checked_at,summary from billing.billing_health_snapshot where id=true`;
  const alert=billingAlert(rows[0]||null,Date.now(),test);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(alert.fingerprint));
  const fingerprint=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  const [claim]=await db`select billing.claim_billing_alert(${channel},${fingerprint},${alert.status}) as token`;
  token=claim?.token as string|undefined;
  if(!token)return Response.json({status:'suppressed',test});
  const mail=buildMailProviderRequest({from,to:'kontakt@geld-kompass.com',brevoKey:Deno.env.get('BREVO_API_KEY')||'',resendKey:Deno.env.get('RESEND_API_KEY')||'',subject:alert.subject,text:alert.text,eventKey:`billing-alert-${token}`});
  if(!mail)throw new Error('not_configured');
  if(mail.provider==='brevo'){const payload=JSON.parse(mail.body);payload.headers={...payload.headers,idempotencyKey:token};mail.body=JSON.stringify(payload);}
  const response=await fetch(mail.url,{method:'POST',headers:mail.headers,body:mail.body,signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error(`provider_${response.status}`);
  const result=await response.json();
  const messageId=String(result.messageId||result.id||'accepted').slice(0,256);
  await db`select billing.finish_billing_alert(${channel},${token}::uuid,true,${messageId})`;
  return Response.json({status:'sent',test,provider:mail.provider});
 }catch(e){
  // No immediate retries. Persist only a safe error code; never provider bodies or credentials.
  const message=(e as Error)?.message||'';
  const code=/^(provider_\d{3}|not_configured)$/.test(message)?message:'delivery_failed';
  if(token)await db`select billing.finish_billing_alert(${channel},${token}::uuid,false,${code})`.catch(()=>{});
  return Response.json({status:'failed',error:code},{status:503});
 }
});
