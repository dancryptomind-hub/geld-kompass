import {assertEquals,assertStringIncludes} from 'jsr:@std/assert@1';
import {buildMailProviderRequest,parseEmailSender,partnerInviteEmail,whiteLabelEmail} from './whitelabel-email.ts';

Deno.test('White-Label-E-Mails sind kundengerecht auf Deutsch und Englisch',()=>{
 const de=whiteLabelEmail('license_active','de','professional');
 const en=whiteLabelEmail('payment_failed','en','business');
 assertEquals(de.subject,'Deine White-Label-Lizenz ist aktiv');
 assertStringIncludes(de.text,'Professional');
 assertStringIncludes(en.text,'customer portal');
 const wise=whiteLabelEmail('wise_renewal_due','de','professional');
 assertStringIncludes(wise.text,'24 Stunden');
 assertStringIncludes(en.text,'kontakt@geld-kompass.com');
});

Deno.test('E-Mail-Provider bevorzugt Brevo und fällt auf Resend zurück',()=>{
 assertEquals(parseEmailSender('Geld-Kompass <kontakt@geld-kompass.com>'),{name:'Geld-Kompass',email:'kontakt@geld-kompass.com'});
 assertEquals(parseEmailSender('kontakt@geld-kompass.com'),{email:'kontakt@geld-kompass.com'});
 const brevo=buildMailProviderRequest({
  brevoKey:'xkeysib-test',resendKey:'re_test',from:'Geld-Kompass <kontakt@geld-kompass.com>',
  to:'kunde@example.com',subject:'Test',text:'Hallo',eventKey:'evt-1',
 });
 assertEquals(brevo?.provider,'brevo');
 assertEquals(brevo?.url,'https://api.brevo.com/v3/smtp/email');
 assertEquals(brevo?.headers['api-key'],'xkeysib-test');
 const resend=buildMailProviderRequest({
  resendKey:'re_test',from:'Geld-Kompass <kontakt@geld-kompass.com>',
  to:'kunde@example.com',subject:'Test',text:'Hallo',eventKey:'evt-2',
 });
 assertEquals(resend?.provider,'resend');
 assertEquals(buildMailProviderRequest({from:'Geld-Kompass <kontakt@geld-kompass.com>',to:'a@b.de',subject:'s',text:'t',eventKey:'e'}),null);
});

Deno.test('Gast-Mail erklärt, wie das Konto zur Lizenz kommt',()=>{
 const de=whiteLabelEmail('license_active','de','professional',true);
 assertStringIncludes(de.text,'/konto/?lang=de&action=signup&next=whitelabel');
 assertStringIncludes(de.text,'dieser E-Mail-Adresse');
 const en=whiteLabelEmail('license_active','en','business',true);
 assertStringIncludes(en.text,'/konto/?lang=en&action=signup&next=whitelabel');
 assertEquals(whiteLabelEmail('license_active','de','professional').text.includes('action=signup'),false);
});

Deno.test('Partner-Einladungs-E-Mail enthält Konto-, Demo- und Bedingungs-Link auf DE und EN',()=>{
 const de=partnerInviteEmail({lang:'de',displayName:'Beratung Nord GmbH',partnerCode:'beratung-nord',demoLink:'https://geld-kompass.com/einbinden/?ref=beratung-nord'});
 assertStringIncludes(de.subject,'Partnerpiloten');
 assertStringIncludes(de.text,'Beratung Nord GmbH');
 assertStringIncludes(de.text,'https://geld-kompass.com/konto/?lang=de');
 assertStringIncludes(de.text,'https://geld-kompass.com/partner-bedingungen/');
 assertStringIncludes(de.text,'https://geld-kompass.com/einbinden/?ref=beratung-nord');
 assertStringIncludes(de.text,'Option B');
 const en=partnerInviteEmail({lang:'en',displayName:'Thames Advisory Ltd',partnerCode:'thames-adv',demoLink:'https://geld-kompass.com/en/embed/?ref=thames-adv'});
 assertStringIncludes(en.subject,'Partner Pilot');
 assertStringIncludes(en.text,'https://geld-kompass.com/konto/?lang=en');
 assertStringIncludes(en.text,'https://geld-kompass.com/partner-bedingungen/?lang=en');
 assertStringIncludes(en.text,'https://geld-kompass.com/en/embed/?ref=thames-adv');
 assertStringIncludes(en.text,'0% sub-affiliate');
});
