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
  /* Preise nach Region (Dan, 19.12.2026): Euro für EU, Deutschland und Österreich, Pfund für UK, Franken für die Schweiz, Dollar für alle anderen.
     Pfund und Franken haben dieselbe Zahl wie Euro. usdEnabled schaltet alle Fremdwährungen; erst auf true, wenn der Server REGIONAL_PRICES_ENABLED=1 hat. */
  /* Max-Funktionen, die noch nicht freigegeben sind: Selbstauskunft für Bank/Amt und Monatsvergleich. Aus = kein Knopf, keine Erwähnung. */
  mappeEnabled: false,
  monthCompareEnabled: false,
  usdEnabled: false,
  pricesUsd: Object.freeze({ plus_monthly: 6.99, plus_yearly: 54.99, max_monthly: 14.99, max_yearly: 109, max_5y: 329, max_10y: 549, plus_5y: 169, plus_10y: 279, workbook: 11.99, report: 17.99 })
});
/* Land aus der Zeitzone des Browsers (keine Anfrage, nichts gespeichert). Unbekannte Zonen zählen als „alle anderen“. */
window.GK_ZONES = Object.freeze({'Europe/London':'GB','Europe/Belfast':'GB','Europe/Guernsey':'GB','Europe/Jersey':'GB','Europe/Isle_of_Man':'GB','Europe/Zurich':'CH','Europe/Berlin':'DE','Europe/Busingen':'DE','Europe/Vienna':'AT','Europe/Luxembourg':'LU','Europe/Paris':'FR','Europe/Madrid':'ES','Africa/Ceuta':'ES','Atlantic/Canary':'ES','Europe/Rome':'IT','Europe/Amsterdam':'NL','Europe/Brussels':'BE','Europe/Dublin':'IE','Europe/Lisbon':'PT','Atlantic/Madeira':'PT','Atlantic/Azores':'PT','Europe/Warsaw':'PL','Europe/Prague':'CZ','Europe/Bratislava':'SK','Europe/Budapest':'HU','Europe/Ljubljana':'SI','Europe/Zagreb':'HR','Europe/Bucharest':'RO','Europe/Sofia':'BG','Europe/Athens':'GR','Asia/Nicosia':'CY','Asia/Famagusta':'CY','Europe/Nicosia':'CY','Europe/Valletta':'MT','Europe/Copenhagen':'DK','Europe/Stockholm':'SE','Europe/Helsinki':'FI','Europe/Mariehamn':'FI','Europe/Tallinn':'EE','Europe/Riga':'LV','Europe/Vilnius':'LT'});
window.GK_regionCurrency = function () {
  var z = ""; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
  var c = window.GK_ZONES[z];
  return c === "GB" ? "gbp" : c === "CH" ? "chf" : c ? "eur" : "usd";
};
/* Währung, die angezeigt UND abgerechnet wird: nach Region, unabhängig von der Sprache. Ohne Schalter immer Euro. */
window.GK_currency = function () {
  return window.GK_BILLING.usdEnabled ? window.GK_regionCurrency() : "eur";
};
/* Betrag in der Währung des Besuchers, z. B. 9,99 £ oder CHF 9.99. */
window.GK_money = function (v, lang) {
  var cur = window.GK_currency().toUpperCase(), en = String(lang || window.GK_LANG || document.documentElement.lang || "de").indexOf("en") === 0;
  return Number(v).toLocaleString(en ? "en-GB" : "de-DE", { style: "currency", currency: cur, minimumFractionDigits: v % 1 ? 2 : 0 });
};
window.GK_price = function (item, lang) {
  var B = window.GK_BILLING;
  return window.GK_currency() === "usd" ? B.pricesUsd[item] : B.prices[item];
};
/* Feste Preistexte: Elemente mit data-usd zeigen bei Dollar diesen Text. Bei Pfund und Franken bleibt die Zahl, nur das Zeichen wechselt. */
(function () {
  var cur = window.GK_currency();
  if (cur === "eur") return;
  var sym = cur === "gbp" ? "£" : "CHF ";
  var swap = function () { document.querySelectorAll("[data-usd]").forEach(function (e) {
    e.textContent = cur === "usd" ? e.getAttribute("data-usd") : e.textContent.replace(/€\s?(\d[\d.,]*)/g, sym + "$1").replace(/(\d[\d.,]*)\s?€/g, cur === "gbp" ? "$1 £" : "$1 CHF");
  }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", swap); else swap();
})();
/* Gemeinsamer Aufruf für App, Arbeitsbuch-Seite und Danke-Seite */
window.GK_billingCall = function (fn, opts) {
  var B = window.GK_BILLING, o = opts || {}, h = { apikey: B.apikey, "Content-Type": "application/json" };
  if (o.token) h.Authorization = "Bearer " + o.token;
  return fetch(B.functions + fn + (o.query || ""), { method: o.body ? "POST" : "GET", headers: h, body: o.body ? JSON.stringify(o.body) : undefined })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
};
