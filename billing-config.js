/* Bezahlwege des Geld-Kompass Pro: Stripe (aktiv) + optional Wise Business (zusätzliche Alternative, erst bei wiseEnabled:true sichtbar).
   Keine geheimen Schlüssel in diese Datei: alle Stripe- und Wise-Schlüssel liegen ausschließlich als Supabase-Secrets vor. */
window.GK_BILLING = Object.freeze({
  enabled: true,
  plusEnabled: true,
  reportEnabled: true,
  wiseEnabled: false,
  cryptoEnabled: true,
  whitelabelCheckoutEnabled: true,
  whitelabelWiseEnabled: false,
  whitelabelPartnerPilotEnabled: true,
  providers: Object.freeze({ stripe: true, wise: false }),
  mode: "live",
  functions: "https://cwznthfefbeglamnwyry.supabase.co/functions/v1/",
  apikey: "sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc",
  prices: { plus_monthly: 5.99, plus_yearly: 49, max_monthly: 12.99, max_yearly: 99, max_5y: 299, max_10y: 499, plus_5y: 149, plus_10y: 249, workbook: 9.99, report: 14.99, whitelabel_pro_yearly: 899, whitelabel_pro_monthly: 79, whitelabel_business_yearly: 2199, whitelabel_business_monthly: 199 },
  /* Dollar-Preise auf den englischen Seiten (Dan, 14.12.2026). Erst auf true, wenn die Live-Preise angelegt sind und der Server USD_PRICES_ENABLED=1 hat. */
  /* Max-Funktionen, die noch nicht freigegeben sind: Selbstauskunft für Bank/Amt und Monatsvergleich. Aus = kein Knopf, keine Erwähnung. */
  mappeEnabled: false,
  monthCompareEnabled: false,
  usdEnabled: false,
  pricesUsd: Object.freeze({ plus_monthly: 6.99, plus_yearly: 54.99, max_monthly: 14.99, max_yearly: 109, max_5y: 329, max_10y: 549, plus_5y: 169, plus_10y: 279, workbook: 11.99, report: 17.99 })
});
/* Währung und Preis, die angezeigt UND abgerechnet werden: Englisch in Dollar, sonst Euro. White-Label hat eigene Marktpreise. */
window.GK_currency = function (lang) {
  var l = lang || window.GK_LANG || document.documentElement.lang || "de";
  return window.GK_BILLING.usdEnabled && String(l).indexOf("en") === 0 ? "usd" : "eur";
};
window.GK_price = function (item, lang) {
  var B = window.GK_BILLING;
  return window.GK_currency(lang) === "usd" ? B.pricesUsd[item] : B.prices[item];
};
/* Feste Preistexte auf englischen Seiten: Elemente mit data-usd zeigen bei Dollar-Preisen diesen Text. */
(function () {
  if (window.GK_currency(document.documentElement.lang) !== "usd") return;
  var swap = function () { document.querySelectorAll("[data-usd]").forEach(function (e) { e.textContent = e.getAttribute("data-usd"); }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", swap); else swap();
})();
/* Gemeinsamer Aufruf für App, Arbeitsbuch-Seite und Danke-Seite */
window.GK_billingCall = function (fn, opts) {
  var B = window.GK_BILLING, o = opts || {}, h = { apikey: B.apikey, "Content-Type": "application/json" };
  if (o.token) h.Authorization = "Bearer " + o.token;
  return fetch(B.functions + fn + (o.query || ""), { method: o.body ? "POST" : "GET", headers: h, body: o.body ? JSON.stringify(o.body) : undefined })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
};
