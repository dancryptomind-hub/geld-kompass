// Bewerbungsformular auf der Partner-Seite. Keine Inline-Handler (strenge CSP). Spam-Schutz: verstecktes Feld und Zeitfalle (der Server prüft beides),
// Ratenbegrenzung auf dem Server; kein Dienst von Dritten.
(function () {
  'use strict';
  var root = document.getElementById('apply'); if (!root) return;
  var de = root.getAttribute('data-lang') !== 'en', T = function (d, e) { return de ? d : e; };
  var $ = function (id) { return document.getElementById(id); };
  var opened = Date.now();
  var CODES = 'DE AT CH LI LU BE NL FR IT ES PT IE GB IS NO SE DK FI EE LV LT PL CZ SK HU SI HR RO BG GR CY MT US CA MX BR AR CL CO PE AU NZ JP KR SG HK TH VN MY ID PH IN AE IL TR GE AM AZ KZ UZ UA MD RS BA ME MK AL XK ZA EG MA NG KE RU BY'.split(' ');
  (function fillCountries() {
    var sel = $('apCountry'), names; try { names = new Intl.DisplayNames([de ? 'de' : 'en'], { type: 'region' }); } catch (e) { names = null; }
    var items = CODES.map(function (c) { var n = c; try { n = names ? names.of(c) : c; } catch (e) {} return [c, n]; });
    items.sort(function (a, b) { return a[1].localeCompare(b[1], de ? 'de' : 'en'); });
    items.forEach(function (it) { var o = document.createElement('option'); o.value = it[0]; o.textContent = it[1]; sel.append(o); });
  })();
  var form = $('apForm'), msg = $('apMsg'), send = $('apSend');
  var M = {
    invalid_name: T('Bitte gib deinen Namen ein.', 'Please enter your name.'), invalid_email: T('Bitte gib eine gültige E-Mail-Adresse ein.', 'Please enter a valid email address.'),
    invalid_country: T('Bitte wähle dein Land.', 'Please choose your country.'), invalid_channels: T('Bitte wähle mindestens einen Kanal.', 'Please choose at least one channel.'),
    profile_or_website_required: T('Bitte gib einen Profil-Link oder eine Webseite an.', 'Please give a profile link or a website.'), invalid_website: T('Bitte prüfe die Webseite (z. B. https://beispiel.de).', 'Please check the website (e.g. https://example.com).'),
    invalid_link: T('Bitte entferne unzulässige Links.', 'Please remove invalid links.'), consent_required: T('Bitte bestätige Datenschutz und Teilnahmebedingungen.', 'Please confirm the privacy policy and participation terms.'),
    rate: T('Zu viele Versuche. Bitte versuche es später noch einmal.', 'Too many attempts. Please try again later.'), other: T('Das hat nicht geklappt. Bitte versuche es gleich noch einmal oder schreibe an kontakt@geld-kompass.com.', 'That did not work. Please try again or write to kontakt@geld-kompass.com.')
  };
  function mark(el, bad) { if (el) el.classList.toggle('bad', !!bad); }
  function values() {
    var ch = Array.prototype.slice.call(form.querySelectorAll('input[name=channels]:checked')).map(function (i) { return i.value; });
    return { name: $('apName').value.trim(), email: $('apEmail').value.trim(), country: $('apCountry').value, lang: $('apLang').value, ui_lang: de ? 'de' : 'en', channels: ch, social_links: $('apSocial').value.trim(),
      website: $('apWebsite').value.trim(), pitch: $('apPitch').value.trim(), consent: $('apConsent').checked, homepage_url: $('apTrap').value, opened_at: opened };
  }
  function check(v) {
    var fields = [['name', v.name.length >= 2, 'apName'], ['email', /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email), 'apEmail'], ['country', /^[A-Z]{2}$/.test(v.country), 'apCountry'],
      ['channels', v.channels.length > 0, null], ['profile', v.social_links.length >= 4 || v.website.length >= 4, 'apSocial'], ['consent', v.consent, 'apConsent']];
    var first = null; fields.forEach(function (f) { var el = f[2] ? $(f[2]) : form.querySelector('fieldset'); mark(el, !f[1]); if (!f[1] && !first) first = f; });
    if (!first) return null;
    var code = { name: 'invalid_name', email: 'invalid_email', country: 'invalid_country', channels: 'invalid_channels', profile: 'profile_or_website_required', consent: 'consent_required' }[first[0]];
    return code;
  }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); msg.textContent = '';
    var v = values(), err = check(v);
    if (err) { msg.textContent = M[err]; return; }
    send.disabled = true;
    // Gleiche öffentlichen Werte wie in billing-config.js (die Kauf-Skripte gehören nicht auf diese Seite); ein Test hält beide gleich.
    var base = 'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/', key = 'sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc';
    fetch(base + 'partner-apply', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key }, body: JSON.stringify(v) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (r) {
        send.disabled = false;
        if (r.status === 200 && r.j && r.j.ok) { form.hidden = true; var ok = $('apOk'); ok.hidden = false; ok.focus && ok.setAttribute('tabindex', '-1'); ok.focus(); return; }
        msg.textContent = r.status === 429 ? M.rate : (M[r.j && r.j.error] || M.other);
      }).catch(function () { send.disabled = false; msg.textContent = M.other; });
  });
  form.addEventListener('input', function (e) { var t = e.target; if (t && t.classList) t.classList.remove('bad'); var fs = form.querySelector('fieldset'); if (t && t.name === 'channels') fs.classList.remove('bad'); });
})();
