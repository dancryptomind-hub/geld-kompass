import {assertEquals,assertStringIncludes} from 'jsr:@std/assert@1';
import {whiteLabelEmail} from './whitelabel-email.ts';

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
