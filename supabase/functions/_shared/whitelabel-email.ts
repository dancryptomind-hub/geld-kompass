export type WhiteLabelMailTemplate='license_active'|'payment_failed'|'license_cancelled'|'wise_payment_confirmed'|'wise_renewal_due';

export function whiteLabelEmail(template:WhiteLabelMailTemplate,lang:'de'|'en',plan:string){
 const de=lang==='de',name=plan==='business'?'Business':'Professional';
 const messages={
  license_active:{subject:de?'Deine White-Label-Lizenz ist aktiv':'Your white-label licence is active',body:de?`Deine Geld-Kompass White-Label-Lizenz ${name} ist jetzt aktiv. Melde dich an, um deine Unternehmensdomains zu verwalten.`:`Your Geld-Kompass ${name} white-label licence is now active. Sign in to manage your company domains.`},
  wise_payment_confirmed:{subject:de?'Wise-Zahlung bestätigt – Lizenz aktiv':'Wise payment confirmed – licence active',body:de?`Deine Wise-Zahlung wurde bestätigt. Deine White-Label-Lizenz ${name} ist aktiv und kann nach der Anmeldung verwaltet werden.`:`Your Wise payment has been confirmed. Your ${name} white-label licence is active and can be managed after signing in.`},
  payment_failed:{subject:de?'Zahlung für deine White-Label-Lizenz offen':'Payment for your white-label licence is outstanding',body:de?'Die Verlängerungszahlung konnte nicht bestätigt werden. Bitte aktualisiere deine Zahlungsart im Kundenportal, damit deine Lizenz aktiv bleibt.':'We could not confirm the renewal payment. Please update your payment method in the customer portal to keep your licence active.'},
  wise_renewal_due:{subject:de?'Wise-Verlängerung für deine White-Label-Lizenz offen':'Wise renewal for your white-label licence is due',body:de?'Für deine White-Label-Lizenz ist noch keine Wise-Verlängerungszahlung eingegangen. Du kannst die Lizenz innerhalb von 24 Stunden über die White-Label-Seite verlängern.':'We have not yet received the Wise renewal payment for your white-label licence. You can renew the licence from the white-label page within 24 hours.'},
  license_cancelled:{subject:de?'Status deiner White-Label-Lizenz':'Status of your white-label licence',body:de?'Deine White-Label-Lizenz wurde beendet oder aus Sicherheitsgründen angehalten. Bitte kontaktiere uns, wenn du den Status klären möchtest.':'Your white-label licence has ended or was paused for security reasons. Please contact us if you would like to clarify its status.'},
 } as const;
 const m=messages[template];
 return {subject:m.subject,text:`${m.body}\n\n${de?'Lizenz verwalten':'Manage licence'}: https://geld-kompass.com/${de?'einbinden':'en/embed'}/\n${de?'Kontakt':'Contact'}: kontakt@geld-kompass.com`};
}
