// Merkt sich den Empfehlungscode eines Partners aus ?ref=… (erste gültige Empfehlung bleibt, keine stille Überschreibung).
// Nur der Code wird gespeichert, keine Personendaten. Der Kauf sendet ihn mit; der Server prüft ihn.
(function () {
  try {
    var k = 'gk-wl-partner-ref', ok = function (v) { v = String(v || '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(v) ? v : null; };
    if (ok(localStorage.getItem(k))) return;
    var n = ok(new URLSearchParams(location.search).get('ref'));
    if (n) localStorage.setItem(k, n);
  } catch (e) {}
})();
