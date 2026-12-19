export type WhiteLabelMailTemplate='license_active'|'payment_failed'|'license_cancelled'|'wise_payment_confirmed'|'wise_renewal_due'|'crypto_payment_confirmed'|'crypto_renewal_due';

export function whiteLabelEmail(template:WhiteLabelMailTemplate,lang:'de'|'en',plan:string,guest=false){
 const de=lang==='de',name=plan==='business'?'Business':'Professional';
 const messages={
  license_active:{subject:de?'Deine White-Label-Lizenz ist aktiv':'Your white-label licence is active',body:de?`Deine Geld-Kompass White-Label-Lizenz ${name} ist jetzt aktiv. Melde dich an, um deine Unternehmensdomains zu verwalten.`:`Your Geld-Kompass ${name} white-label licence is now active. Sign in to manage your company domains.`},
  wise_payment_confirmed:{subject:de?'Wise-Zahlung bestätigt – Lizenz aktiv':'Wise payment confirmed – licence active',body:de?`Deine Wise-Zahlung wurde bestätigt. Deine White-Label-Lizenz ${name} ist aktiv und kann nach der Anmeldung verwaltet werden.`:`Your Wise payment has been confirmed. Your ${name} white-label licence is active and can be managed after signing in.`},
  payment_failed:{subject:de?'Zahlung für deine White-Label-Lizenz offen':'Payment for your white-label licence is outstanding',body:de?'Die Verlängerungszahlung konnte nicht bestätigt werden. Bitte aktualisiere deine Zahlungsart im Kundenportal, damit deine Lizenz aktiv bleibt.':'We could not confirm the renewal payment. Please update your payment method in the customer portal to keep your licence active.'},
  wise_renewal_due:{subject:de?'Wise-Verlängerung für deine White-Label-Lizenz offen':'Wise renewal for your white-label licence is due',body:de?'Für deine White-Label-Lizenz ist noch keine Wise-Verlängerungszahlung eingegangen. Du kannst die Lizenz innerhalb von 24 Stunden über die White-Label-Seite verlängern.':'We have not yet received the Wise renewal payment for your white-label licence. You can renew the licence from the white-label page within 24 hours.'},
  crypto_payment_confirmed:{subject:de?'Krypto-Zahlung bestätigt – Lizenz aktiv':'Crypto payment confirmed – licence active',body:de?`Deine Krypto-Zahlung ist auf der Blockchain bestätigt. Deine White-Label-Lizenz ${name} ist aktiv und kann nach der Anmeldung verwaltet werden.`:`Your crypto payment has been confirmed on the blockchain. Your ${name} white-label licence is active and can be managed after signing in.`},
  crypto_renewal_due:{subject:de?'Verlängerung für deine White-Label-Lizenz offen':'Renewal for your white-label licence is due',body:de?'Der bezahlte Zeitraum deiner White-Label-Lizenz ist abgelaufen. Du kannst die Lizenz innerhalb von 24 Stunden über die White-Label-Seite verlängern, per Karte oder Krypto.':'The paid period of your white-label licence has ended. You can renew the licence from the white-label page within 24 hours, by card or crypto.'},
  license_cancelled:{subject:de?'Status deiner White-Label-Lizenz':'Status of your white-label licence',body:de?'Deine White-Label-Lizenz wurde beendet oder aus Sicherheitsgründen angehalten. Bitte kontaktiere uns, wenn du den Status klären möchtest.':'Your white-label licence has ended or was paused for security reasons. Please contact us if you would like to clarify its status.'},
 } as const;
 const m=messages[template];
 const account=guest?`\n\n${de?'Erstelle dein Konto mit dieser E-Mail-Adresse, dann gehört die Lizenz direkt dazu':'Create your account with this email address and the licence is attached to it right away'}: https://geld-kompass.com/konto/?lang=${lang}&action=signup&next=whitelabel`:'';
 return {subject:m.subject,text:`${m.body}${account}\n\n${de?'Lizenz verwalten':'Manage licence'}: https://geld-kompass.com/${de?'einbinden':'en/embed'}/\n${de?'Kontakt':'Contact'}: kontakt@geld-kompass.com`};
}

export function parseEmailSender(raw:string):{email:string;name?:string}|null{
 const trimmed=raw.trim();
 if(!trimmed)return null;
 const match=trimmed.match(/^(.+?)\s*<([^<>\s]+@[^<>\s]+)>$/);
 if(match)return {name:match[1].trim().replace(/^["']|["']$/g,'')||undefined,email:match[2].trim()};
 if(/^[^<>\s]+@[^<>\s]+$/.test(trimmed))return {email:trimmed};
 return null;
}

export type MailProviderRequest={provider:'brevo'|'resend';url:string;headers:Record<string,string>;body:string};

export function buildMailProviderRequest(params:{
 brevoKey?:string;resendKey?:string;from:string;to:string;subject:string;text:string;eventKey:string;
}):MailProviderRequest|null{
 const sender=parseEmailSender(params.from);
 if(!sender)return null;
 const brevoKey=(params.brevoKey||'').trim();
 if(brevoKey){
  return {
   provider:'brevo',
   url:'https://api.brevo.com/v3/smtp/email',
   headers:{'api-key':brevoKey,'Content-Type':'application/json','Accept':'application/json'},
   body:JSON.stringify({
    sender:sender.name?{name:sender.name,email:sender.email}:{email:sender.email},
    to:[{email:params.to}],
    subject:params.subject,
    textContent:params.text,
    headers:{'X-Idempotency-Key':params.eventKey},
   }),
  };
 }
 const resendKey=(params.resendKey||'').trim();
 if(resendKey){
  return {
   provider:'resend',
   url:'https://api.resend.com/emails',
   headers:{Authorization:`Bearer ${resendKey}`,'Content-Type':'application/json','Idempotency-Key':params.eventKey},
   body:JSON.stringify({from:params.from.trim(),to:[params.to],subject:params.subject,text:params.text}),
  };
 }
 return null;
}

export function partnerInviteEmail(params:{
 lang:'de'|'en';displayName:string;partnerCode:string;demoLink:string;site?:string;
}){
 const de=params.lang!=='en';
 const site=String(params.site||'https://geld-kompass.com').replace(/\/+$/,'');
 const name=String(params.displayName||'').trim()||(de?'Partner':'Partner');
 const accountUrl=`${site}/konto/?lang=${de?'de':'en'}`;
 const termsUrl=de?`${site}/partner-bedingungen/`:`${site}/partner-bedingungen/?lang=en`;
 if(de){
  return {
   subject:'Einladung zum B2B White-Label-Partnerpiloten · Geld-Kompass Pro',
   text:[
    `Hallo ${name},`,
    '',
    'du wurdest zum einladungsbasierten B2B-White-Label-Partnerpiloten von Geld-Kompass Pro eingeladen.',
    '',
    'So aktivierst du deinen Partnerbereich:',
    `1. Melde dich in deinem Konto an: ${accountUrl}`,
    `2. Prüfe und bestätige die Partner-Teilnahmebedingungen: ${termsUrl}`,
    '3. Danach ist dein persönlicher Empfehlungslink sofort aktiv.',
    '',
    `Dein Partner-Code: ${params.partnerCode}`,
    `Dein Demo-Link (DE): ${params.demoLink}`,
    '',
    'Kurzüberblick der Regeln:',
    '- Provision auf Geld-Kompass Plus (Abo, 5-/10-Jahres-Pakete), Arbeitsbuch und Freiheits-Report; White-Label-Lizenzen ab Stufe 3 oder nach Freischaltung.',
    '- Provisionsstaffel: 10 % bis 20 % je nach bestätigten Neukunden (nie rückwirkend; Arbeitsbuch und Report zählen nicht für die Stufe) sowie 20-%-Partner-Level-Freischaltung (Option B, 0 % Sub-Affiliate-Provision).',
    '- Monatsabo: erste 3 bezahlte Monate; Jahresabo: erste Jahresrechnung; Pakete, Arbeitsbuch und Report: einmalig. Jeweils auf den Nettoerlös ohne USt. nach 30 Tagen Prüffrist; monatliche Abrechnung ab 25 je Währung.',
    '',
    'Bei Fragen melde dich jederzeit unter kontakt@geld-kompass.com.',
    '',
    'Viele Grüße',
    'Geld-Kompass Pro · FreedomByDan LLC',
   ].join('\n'),
  };
 }
 return {
  subject:'Invitation to the B2B White-Label Partner Pilot · Money Compass Pro',
  text:[
   `Hello ${name},`,
   '',
   'You have been invited to the invitation-only B2B White-Label Partner Pilot of Money Compass Pro.',
   '',
   'How to activate your partner portal:',
   `1. Sign in to your account: ${accountUrl}`,
   `2. Review and confirm the Partner Pilot Terms: ${termsUrl}`,
   '3. Your personal referral link will then be active right away.',
   '',
   `Your partner code: ${params.partnerCode}`,
   `Your demo link (EN): ${params.demoLink}`,
   '',
   'Key pilot rules at a glance:',
   '- Commission on Money Compass Plus (subscriptions, 5-/10-year packages), Workbook and Freedom Report; White-Label licences from tier 3 or after unlocking.',
   '- Commission tiers: 10% to 20% by confirmed new customers (never retroactive; Workbook and Report do not count towards the tier) plus Option B 20% partner-level unlock (0% sub-affiliate commission).',
   '- Monthly plan: first 3 paid months; annual plan: first annual invoice; packages, Workbook and Report: once. Each on net revenue excl. VAT after a 30-day review hold; monthly statement from 25 per currency.',
   '',
   'If you have any questions, reply to kontakt@geld-kompass.com.',
   '',
   'Best regards,',
   'Money Compass Pro · FreedomByDan LLC',
  ].join('\n'),
 };
}

export async function sendTransactionalEmail(params:{
 brevoKey?:string;resendKey?:string;from:string;to:string;subject:string;text:string;eventKey:string;
}):Promise<{sent:boolean;provider:'brevo'|'resend'|null;error?:string}>{
 const mail=buildMailProviderRequest(params);
 if(!mail)return {sent:false,provider:null,error:'mail_provider_not_configured'};
 try{
  const res=await fetch(mail.url,{method:'POST',headers:mail.headers,body:mail.body});
  if(res.ok)return {sent:true,provider:mail.provider};
  const body=await res.text().catch(()=>'');
  return {sent:false,provider:mail.provider,error:`http_${res.status}:${body.slice(0,120)}`};
 }catch(e){
  return {sent:false,provider:mail.provider,error:String((e as Error)?.message||'network_error').slice(0,120)};
 }
}
