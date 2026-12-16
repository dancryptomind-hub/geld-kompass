type Session = {mode: string | null; payment_status: string; metadata?: Record<string,string | undefined> | null};
export function purchaseProduct(s: Session): string | null {
  if (s.mode !== "payment" || !["paid", "no_payment_required"].includes(s.payment_status)) return null;
  if (s.metadata?.gk_item === "workbook") return "gk_workbook_de";
  if (s.metadata?.gk_item === "report") return "gk_freedom_report";
  return null;
}

// Only a paid White-Label subscription checkout can establish the payment marker.
export function paidWhiteLabelCheckout(s: Session & {subscription?: string | {id: string} | null}) {
 const intentId=s.metadata?.gk_wl_intent;
 const subscriptionId=typeof s.subscription==='string'?s.subscription:s.subscription?.id;
 if(s.mode!=='subscription'||s.payment_status!=='paid'||!subscriptionId||!intentId||
   !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId))return null;
 return {intentId,subscriptionId};
}

type WhiteLabelSubscriptionInput = {
 status?: string; cancel_at_period_end?: boolean; metadata?: Record<string,string | undefined> | null;
 items?: {data?: Array<{current_period_end?: number;price?: {currency?: string;lookup_key?: string|null;product?: string|{id?:string};recurring?: {interval?: string;interval_count?: number}|null}}>};
};
export function whiteLabelSubscription(sub: WhiteLabelSubscriptionInput) {
 const planValue=sub.metadata?.gk_plan;
 const rawUser=sub.metadata?.gk_user||'',validUser=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawUser);
 // Ohne Konto bezahlt: userId bleibt leer, die Lizenz wartet auf die E-Mail-Adresse der Zahlung.
 const userId=validUser?rawUser:null;
 if(sub.metadata?.gk_scope!=='whitelabel'||!['professional','business'].includes(planValue||'')||(!validUser&&sub.metadata?.gk_guest!=='1'))return null;
 const plan=planValue as 'professional'|'business';
 const items=sub.items?.data;
 if(!Array.isArray(items)||items.length!==1)return null;
 const item=items[0],price=item.price||{},product=typeof price.product==='string'?price.product:price.product?.id;
 // Laufzeit kommt aus dem Stripe-Preis selbst (Monat oder Jahr); der Lookup-Key muss dazu passen. Ohne Angabe gilt Monat (ältere Testdaten).
 const rec=price.recurring?.interval,interval:'month'|'year'=rec==='year'?'year':'month';
 if(rec&&rec!=='month'&&rec!=='year')return null;
 if(price.recurring&&price.recurring.interval_count!==undefined&&price.recurring.interval_count!==1)return null;
 const cur=String(price.currency||'').toLowerCase();
 const lookup=`gk_whitelabel_${plan}_${interval==='year'?'yearly':'monthly'}_${cur}`;
 if(!['eur','gbp','chf','usd','cad'].includes(cur)||price.lookup_key!==lookup||product!==`gk_whitelabel_${plan}`)return null;
 if(interval==='year'&&cur!=='eur'&&cur!=='usd')return null;
 const status=({active:'active',trialing:'active',past_due:'past_due',unpaid:'past_due',paused:'suspended',canceled:'cancelled',incomplete:'pending',incomplete_expired:'cancelled'} as Record<string,string>)[sub.status||''];
 if(!status)return null;
 return {plan,interval,userId,domainLimit:plan==='professional'?3:10,status,currency:String(price.currency).toUpperCase(),lookup,currentPeriodEnd:item.current_period_end||null,cancelAtPeriodEnd:!!sub.cancel_at_period_end};
}

export function normalizeWhiteLabelDomain(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const host=value.trim().toLowerCase().replace(/\.$/,"");
 if(host.length<4||host.length>253||host.includes("://")||host.includes("/")||host.includes("*")||!host.includes("."))return null;
 const labels=host.split(".");
 if(labels.some(label=>!label||label.length>63||!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)))return null;
 if(!/^[a-z]{2,63}$/.test(labels.at(-1)||""))return null;
 return host;
}

// Eingetragene Domain gilt mit und ohne www.
export function embedHosts(value:unknown):string[]{
 const host=normalizeWhiteLabelDomain(value);
 if(!host)return [];
 return [host,host.startsWith("www.")?host.slice(4):"www."+host];
}

// White-Label ist reines B2B: Hinweis auf die Steuerschuldnerschaft des Kunden (Reverse Charge) auf jeder Abo-Rechnung.
export function whiteLabelInvoiceFooter(lang:string):string{
 return lang==='en'
  ?'Reverse charge: the customer is liable to account for any VAT or similar tax due in their country. FreedomByDan LLC (USA) is not registered for VAT in the United Kingdom or the European Union.'
  :'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge): Eine im Land des Kunden anfallende Umsatzsteuer schuldet der Kunde. Die FreedomByDan LLC (USA) ist im Vereinigten Königreich und in der Europäischen Union nicht umsatzsteuerlich registriert.';
}
