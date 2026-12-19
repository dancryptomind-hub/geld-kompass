// Öffentliche Prüfseite für Kurszertifikate: nur Name, Kurs, Datum und Status.
(function () {
  var en = document.documentElement.lang === 'en';
  var T = function (de, eng) { return en ? eng : de; };
  var $ = function (id) { return document.getElementById(id); };
  var form = $('cvForm'), input = $('cvNumber'), box = $('cvResult');
  if (en) {
    document.title = 'Verify a certificate · Money Compass Pro';
    $('cvTitle').textContent = 'Verify a certificate';
    $('cvIntro').textContent = 'Enter the number printed on the certificate.';
    $('cvGo').textContent = 'Check';
    $('cvNote').textContent = 'Course certificate by Money Compass Pro. Not a state or accredited qualification and no permission to give investment, tax or legal advice.';
  }
  function show(title, rows) {
    box.replaceChildren();
    var b = document.createElement('strong'); b.textContent = title; box.append(b);
    if (rows) {
      var dl = document.createElement('dl');
      rows.forEach(function (r) { var dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = r[0]; dd.textContent = r[1]; dl.append(dt, dd); });
      box.append(dl);
    }
    box.hidden = false;
  }
  function check(number) {
    number = String(number || '').trim().toUpperCase();
    if (!number) return;
    show(T('Wird geprüft …', 'Checking …'));
    window.GK_billingCall('certificate-verify', { body: { number: number } }).then(function (j) {
      if (j._status === 200) {
        var d = new Date(j.issued_at + 'T00:00:00Z').toLocaleDateString(en ? 'en-GB' : 'de-DE', { timeZone: 'UTC' });
        show(j.status === 'valid' ? T('Gültiges Zertifikat', 'Valid certificate') : T('Zertifikat gesperrt', 'Certificate revoked'),
          [[T('Name', 'Name'), j.name], [T('Kurs', 'Course'), j.course], [T('Ausgestellt am', 'Issued on'), d], [T('Nummer', 'Number'), j.number]]);
      } else if (j._status === 404) show(T('Zu dieser Nummer gibt es kein Zertifikat.', 'There is no certificate with this number.'));
      else show(T('Die Prüfung ist gerade nicht möglich. Bitte versuch es später noch einmal.', 'Verification is not possible right now. Please try again later.'));
    }).catch(function () { show(T('Keine Verbindung. Bitte später erneut versuchen.', 'No connection. Please try again later.')); });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); check(input.value); });
  var nr = new URLSearchParams(location.search).get('nr');
  if (nr) { input.value = nr.slice(0, 17); check(input.value); }
})();
