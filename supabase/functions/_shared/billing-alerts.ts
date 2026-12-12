// Internal monitoring only. Never include customer records in notification mail.
export type Alert = {status:'ok'|'alert'; fingerprint:string; subject:string; text:string};
const counts = ['missingPaidLicenses','pendingWebhooks','pendingOutboxEmails','partnerAuditAlerts'] as const;
export function billingAlert(snapshot:unknown,now=Date.now(),test=false):Alert {
 if(test)return {status:'alert',fingerprint:'delivery-self-test-v1',subject:'[TEST] Geld-Kompass: Alarmzustellung',text:'Dies ist eine einmalige Testmeldung der automatischen Kaufüberwachung. Es wurde keine Zahlung ausgelöst und kein Lizenz- oder Zahlungsdatensatz verändert.'};
 const s=snapshot as {checked_at?:string;summary?:Record<string,unknown>}|null;
 const h=s?.summary||{}, age=now-Date.parse(s?.checked_at||'');
 const invalid=!Number.isFinite(age)||age>12*60e3||age< -60e3||!['ok','warning','alert'].includes(String(h.status))||counts.some(k=>!Number.isInteger(h[k])||Number(h[k])<0)||typeof h.healthSchedulerConfigured!=='boolean'||typeof h.healthSchedulerStale!=='boolean'||typeof h.cronStale!=='boolean'||!Array.isArray(h.stuckWebhooks)||!Array.isArray(h.recentAuditAlerts);
 const unhealthy=invalid||h.status!=='ok'||counts.some(k=>Number(h[k])>0)||h.healthSchedulerConfigured!==true||h.healthSchedulerStale!==false||h.cronStale!==false;
 const status=unhealthy?'alert':'ok';
 // Deliberately omit timestamps and volumes of successful payments: stable incidents deduplicate.
 const fingerprint=JSON.stringify({status,invalid,counts:counts.map(k=>h[k]??null),scheduler:[h.healthSchedulerConfigured??null,h.healthSchedulerStale??null,h.cronStale??null],events:Array.isArray(h.stuckWebhooks)?h.stuckWebhooks.map((v:unknown)=>String((v as {id?:string})?.id||'unknown')).sort():[],audits:Array.isArray(h.recentAuditAlerts)?h.recentAuditAlerts.map((v:unknown)=>JSON.stringify(v)).sort():[]});
 const value=(k:string)=>invalid?'unbekannt':String(h[k]);
 return {status,fingerprint,subject:unhealthy?'[ALARM] Geld-Kompass: Kaufüberwachung':'[ENTWARNUNG] Geld-Kompass: Kaufüberwachung',text:[unhealthy?'Die Kaufüberwachung meldet Handlungsbedarf.':'Die zuvor gemeldete Störung liegt nicht mehr vor.',invalid?'Der Überwachungsstand fehlt, ist unvollständig oder älter als zwölf Minuten.':'Der Überwachungsstand ist aktuell.',`Bezahlte Käufe ohne Lizenz: ${value('missingPaidLicenses')}`,`Offene Zahlungsereignisse: ${value('pendingWebhooks')}`,`Ausstehende Lizenz-E-Mails: ${value('pendingOutboxEmails')}`,`Partner-Prüfhinweise: ${value('partnerAuditAlerts')}`,'Der erhaltene alte Testeintrag zählt weiterhin als offener Hinweis. Seine Existenz bedeutet keine neue fehlgeschlagene Kundenzahlung.','Details im angemeldeten Verwaltungsbereich: https://geld-kompass.com/konto/','Unveränderte Warnungen werden höchstens einmal täglich erinnert. Änderungen und Entwarnungen werden beim nächsten Prüflauf gemeldet.'].join('\n\n')};
}
