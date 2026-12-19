// Merkt sich den Empfehlungscode eines Partners aus ?ref=… und die Kampagne aus ?c=… (erste gültige Empfehlung bleibt, keine stille Überschreibung).
// Nur Code und Kampagnenname werden gespeichert, keine Personendaten. Der Kauf sendet sie mit; der Server prüft sie.
// Pro Browser-Sitzung wird der Klick einmal anonym gezählt (nur ein Zähler, keine Kennung).
(function () {
  try {
    var k = 'gk-wl-partner-ref', kc = 'gk-wl-partner-campaign';
    var ok = function (v) { v = String(v || '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(v) ? v : null; };
    var okc = function (v) { v = String(v || '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(v) ? v : null; };
    var qs = new URLSearchParams(location.search), n = ok(qs.get('ref')), c = okc(qs.get('c'));
    if (n && !ok(localStorage.getItem(k))) { localStorage.setItem(k, n); if (c) localStorage.setItem(kc, c); else localStorage.removeItem(kc); }
    if (!n) return;
    var seen = 'gk-wl-click:' + n + ':' + (c || '');
    if (sessionStorage.getItem(seen)) return;
    sessionStorage.setItem(seen, '1');
    var B = window.GK_BILLING || {}, base = B.functions || 'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/';
    fetch(base + 'partner-click', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', apikey: B.apikey || '' }, body: JSON.stringify({ ref: n, c: c || '' }) }).catch(function () {});
  } catch (e) {}
})();
