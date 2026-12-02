import { authEmail, authMailLang, verifyHookSignature, verifyLink } from './auth-email.ts';
function eq(a:unknown,b:unknown){if(a!==b)throw new Error(`${a} != ${b}`);}
async function sign(secretB64:string,id:string,ts:string,body:string){
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(secretB64),c=>c.charCodeAt(0)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${id}.${ts}.${body}`)));
 let s='';for(const b of sig)s+=String.fromCharCode(b);return 'v1,'+btoa(s);
}
Deno.test('Signatur: echte gilt, falsche, alte und fehlende nicht',async()=>{
 const raw=btoa('geheimer-test-schluessel-123456'),secret='v1,whsec_'+raw,now=1800000000,ts=String(now),body='{"a":1}';
 const good=await sign(raw,'msg_1',ts,body);
 eq(await verifyHookSignature(secret,{id:'msg_1',timestamp:ts,signature:good},body,now),true);
 eq(await verifyHookSignature(secret,{id:'msg_1',timestamp:ts,signature:'v1,AAAA '+good},body,now),true);
 eq(await verifyHookSignature(secret,{id:'msg_1',timestamp:ts,signature:good},'{"a":2}',now),false);
 eq(await verifyHookSignature(secret,{id:'msg_2',timestamp:ts,signature:good},body,now),false);
 eq(await verifyHookSignature(secret,{id:'msg_1',timestamp:ts,signature:good},body,now+301),false);
 eq(await verifyHookSignature(secret,{id:'msg_1',timestamp:ts,signature:null},body,now),false);
 eq(await verifyHookSignature('',{id:'msg_1',timestamp:ts,signature:good},body,now),false);
 eq(await verifyHookSignature('v1,whsec_'+btoa('anderer'),{id:'msg_1',timestamp:ts,signature:good},body,now),false);
});
Deno.test('Sprache aus Rücksprung-Link, sonst Nutzerwert, sonst Deutsch',()=>{
 eq(authMailLang('https://geld-kompass.com/konto/?lang=en'),'en');
 eq(authMailLang('https://geld-kompass.com/konto/?lang=de','en'),'de');
 eq(authMailLang('https://geld-kompass.com/konto/','en'),'en');
 eq(authMailLang(undefined,undefined),'de');
 eq(authMailLang('kein link',null),'de');
});
Deno.test('Bestätigungs-Link wie die Standardvorlage von Supabase',()=>{
 eq(verifyLink('https://x.supabase.co/','HASH','signup','https://geld-kompass.com/konto/?lang=de'),'https://x.supabase.co/auth/v1/verify?token=HASH&type=signup&redirect_to=https%3A%2F%2Fgeld-kompass.com%2Fkonto%2F%3Flang%3Dde');
});
Deno.test('Alle Aktionen haben Betreff und Text in DE und EN, mit Link bzw. Code',()=>{
 for(const a of ['signup','invite','magiclink','recovery','email_change','reauthentication'] as const)for(const l of ['de','en'] as const){
  const m=authEmail(a,l,'https://L','12345678');if(!m||!m.subject||!m.text)throw new Error(a+l);
  if(a==='reauthentication'?!m.text.includes('12345678'):!m.text.includes('https://L'))throw new Error('Link/Code fehlt '+a+l);
 }
 eq(authEmail('recovery','de','https://L','12345678')!.text.includes('12345678'),true);
 eq(authEmail('unbekannt' as never,'de','L','1'),null);
});
