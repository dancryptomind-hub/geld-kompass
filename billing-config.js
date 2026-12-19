/* Bezahlwege des Geld-Kompass Pro: Stripe (aktiv) + optional Wise Business (zusätzliche Alternative, erst bei wiseEnabled:true sichtbar).
   Keine geheimen Schlüssel in diese Datei: alle Stripe- und Wise-Schlüssel liegen ausschließlich als Supabase-Secrets vor. */
window.GK_BILLING = Object.freeze({
  enabled: true,
  plusEnabled: true,
  reportEnabled: true,
  wiseEnabled: false,
  cryptoEnabled: true,
  whitelabelCheckoutEnabled: true,
  whitelabelWiseEnabled: false, // Dan, 19.12.2026: Wise auf den White-Label-Seiten ausgeblendet; Karte und Krypto bleiben.
  whitelabelPartnerPilotEnabled: true,
  providers: Object.freeze({ stripe: true, wise: false }),
  mode: "live",
  functions: "https://cwznthfefbeglamnwyry.supabase.co/functions/v1/",
  apikey: "sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc",
  prices: { plus_monthly: 5.95, plus_yearly: 49.95, plus_5y: 149.95, plus_10y: 249.95, workbook: 9.95, report: 14.95, whitelabel_pro_yearly: 959.4, whitelabel_pro_monthly: 79.95, whitelabel_business_yearly: 2399.4, whitelabel_business_monthly: 199.95 }
});
/* Gemeinsamer Aufruf für App, Arbeitsbuch-Seite und Danke-Seite */
window.GK_billingCall = function (fn, opts) {
  var B = window.GK_BILLING, o = opts || {}, h = { apikey: B.apikey, "Content-Type": "application/json" };
  if (o.token) h.Authorization = "Bearer " + o.token;
  return fetch(B.functions + fn + (o.query || ""), { method: o.body ? "POST" : "GET", headers: h, body: o.body ? JSON.stringify(o.body) : undefined })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
};
