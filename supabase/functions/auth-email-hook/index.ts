// Supabase "Send Email"-Hook: verschickt Anmelde-Mails über die Brevo-Schnittstelle (SMTP von Supabase wird von Brevo abgewiesen).
import { buildMailProviderRequest } from '../_shared/whitelabel-email.ts';
import { authEmail, authMailLang, verifyHookSignature, verifyLink, type AuthMailAction } from '../_shared/auth-email.ts';

const fail=(status:number,message:string)=>new Response(JSON.stringify({error:{http_code:status,message}}),{status,headers:{'Content-Type':'application/json'}});

Deno.serve(async(req)=>{
 if(req.method!=='POST')return fail(405,'method_not_allowed');
 const body=await req.text();
 const ok=await verifyHookSignature(Deno.env.get('SEND_EMAIL_HOOK_SECRET')||'',{id:req.headers.get('webhook-id'),timestamp:req.headers.get('webhook-timestamp'),signature:req.headers.get('webhook-signature')},body);
 if(!ok)return fail(401,'bad_signature');
 const brevoKey=Deno.env.get('BREVO_API_KEY')||'',from=Deno.env.get('WHITELABEL_EMAIL_FROM')||'',supabaseUrl=Deno.env.get('SUPABASE_URL')||'';
 let payload:{user?:{email?:string;new_email?:string;user_metadata?:{lang?:string}};email_data?:Record<string,string>};
 try{payload=JSON.parse(body);}catch{return fail(400,'bad_json');}
 const data=payload.email_data||{},action=String(data.email_action_type||'') as AuthMailAction;
 const to=String((action==='email_change'&&payload.user?.new_email)||payload.user?.email||'');
 if(!to||!brevoKey||!from||!supabaseUrl)return fail(503,'not_configured');
 const lang=authMailLang(data.redirect_to,payload.user?.user_metadata?.lang);
 const hash=action==='email_change'&&data.token_hash_new?data.token_hash_new:String(data.token_hash||'');
 const content=authEmail(action,lang,verifyLink(supabaseUrl,hash,action,String(data.redirect_to||data.site_url||'')),String(data.token||''));
 if(!content)return fail(400,'unknown_action');
 const mail=buildMailProviderRequest({brevoKey,from,to,subject:content.subject,text:content.text,eventKey:`auth:${req.headers.get('webhook-id')}`});
 if(!mail)return fail(503,'not_configured');
 const response=await fetch(mail.url,{method:'POST',headers:mail.headers,body:mail.body});
 if(!response.ok)return fail(502,`brevo_${response.status}`);
 return new Response('{}',{status:200,headers:{'Content-Type':'application/json'}});
});
