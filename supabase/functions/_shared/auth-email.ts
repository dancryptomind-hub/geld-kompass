// Anmelde-Mails (Bestätigung, Passwort zurücksetzen …) über die Brevo-Schnittstelle statt über SMTP.
export type AuthMailAction='signup'|'invite'|'magiclink'|'recovery'|'email_change'|'reauthentication';

function b64(bytes:ArrayBuffer|Uint8Array):string{let s='';for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s);}
function timingSafeEqual(a:string,b:string):boolean{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}

// Standard-Webhooks-Signatur (so signiert Supabase den Hook). Frist: 5 Minuten.
export async function verifyHookSignature(secret:string,headers:{id:string|null;timestamp:string|null;signature:string|null},body:string,nowSeconds=Math.floor(Date.now()/1000)):Promise<boolean>{
 const{id,timestamp,signature}=headers;
 if(!secret||!id||!timestamp||!signature)return false;
 const ts=Number(timestamp);
 if(!Number.isFinite(ts)||Math.abs(nowSeconds-ts)>300)return false;
 const raw=secret.replace(/^v1,/,'').replace(/^whsec_/,'');
 let key:Uint8Array<ArrayBuffer>;
 try{key=Uint8Array.from(atob(raw),c=>c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;}catch{return false;}
 const hmac=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const expected=b64(await crypto.subtle.sign('HMAC',hmac,new TextEncoder().encode(`${id}.${timestamp}.${body}`)));
 return signature.split(' ').some(part=>{const[v,sig]=part.split(',');return v==='v1'&&!!sig&&timingSafeEqual(sig,expected);});
}

export function authMailLang(redirectTo:string|undefined|null,fallback?:string|null):'de'|'en'{
 try{const l=new URL(String(redirectTo)).searchParams.get('lang');if(l==='en'||l==='de')return l;}catch{/* kein gültiger Link */}
 return fallback==='en'?'en':'de';
}

export function verifyLink(supabaseUrl:string,tokenHash:string,action:string,redirectTo:string):string{
 return `${supabaseUrl.replace(/\/$/,'')}/auth/v1/verify?token=${encodeURIComponent(tokenHash)}&type=${encodeURIComponent(action)}&redirect_to=${encodeURIComponent(redirectTo)}`;
}

export function authEmail(action:AuthMailAction,lang:'de'|'en',link:string,code:string):{subject:string;text:string}|null{
 const de=lang==='de';
 const sign=de?'Dein Geld-Kompass-Team':'Your Geld-Kompass team';
 const ignore=de?'Wenn du das nicht angefordert hast, kannst du diese Nachricht ignorieren.':'If you did not request this, you can ignore this message.';
 const codeLine=code?(de?`\nDein Code: ${code}\n`:`\nYour code: ${code}\n`):'';
 switch(action){
  case 'signup':return{subject:de?'Bestätige deine E-Mail-Adresse':'Confirm your email address',text:de?`Willkommen bei Geld-Kompass.\n\nBestätige deine E-Mail-Adresse mit diesem Link:\n${link}\n\n${ignore}\n\n${sign}`:`Welcome to Geld-Kompass.\n\nConfirm your email address with this link:\n${link}\n\n${ignore}\n\n${sign}`};
  case 'invite':return{subject:de?'Deine Einladung zu Geld-Kompass':'Your invitation to Geld-Kompass',text:de?`Du wurdest zu Geld-Kompass eingeladen.\n\nEinladung annehmen:\n${link}\n\n${sign}`:`You have been invited to Geld-Kompass.\n\nAccept the invitation:\n${link}\n\n${sign}`};
  case 'magiclink':return{subject:de?'Dein Anmelde-Link':'Your sign-in link',text:de?`Melde dich mit diesem Link an:\n${link}\n${codeLine}\n${ignore}\n\n${sign}`:`Sign in with this link:\n${link}\n${codeLine}\n${ignore}\n\n${sign}`};
  case 'recovery':return{subject:de?'Passwort zurücksetzen':'Reset your password',text:de?`Setze dein Passwort mit diesem Link zurück:\n${link}\n${codeLine}\n${ignore}\n\n${sign}`:`Reset your password with this link:\n${link}\n${codeLine}\n${ignore}\n\n${sign}`};
  case 'email_change':return{subject:de?'Bestätige deine neue E-Mail-Adresse':'Confirm your new email address',text:de?`Bestätige die neue E-Mail-Adresse mit diesem Link:\n${link}\n\n${ignore}\n\n${sign}`:`Confirm your new email address with this link:\n${link}\n\n${ignore}\n\n${sign}`};
  case 'reauthentication':return{subject:de?'Dein Bestätigungscode':'Your confirmation code',text:de?`Dein Code: ${code}\n\n${ignore}\n\n${sign}`:`Your code: ${code}\n\n${ignore}\n\n${sign}`};
  default:return null;
 }
}
