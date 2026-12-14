(function () {
  'use strict';
  // Keep the secret only in this closure; never place it in the DOM or storage.
  var fragment = new URLSearchParams(location.hash.slice(1));
  var query = new URLSearchParams(location.search);
  var lang = fragment.get('lang') || query.get('lang');
  var en = lang === 'en';
  document.documentElement.lang = en ? 'en' : 'de';
  var action = fragment.has('confirm') ? 'confirm' : 'unsubscribe';
  var token = fragment.get(action);
  var valid = fragment.has('confirm') !== fragment.has('unsubscribe') && fragment.getAll(action).length === 1 && typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token);
  var scrubbed = false;
  try { history.replaceState(null, '', location.pathname + (en ? '?lang=en' : '?lang=de')); scrubbed = true; } catch (_) { /* Do not submit if removing the fragment failed. */ }
  var t = en ? {
    title: action === 'confirm' ? 'Confirm newsletter subscription' : 'Unsubscribe from the newsletter',
    intro: action === 'confirm' ? 'Confirm that you want monthly information and offers about calculators and licences by email via Brevo. You can unsubscribe at any time.' : 'Use the button to unsubscribe from the newsletter. Opening this page does not unsubscribe you.',
    button: action === 'confirm' ? 'Confirm my subscription' : 'Unsubscribe now',
    busy: 'Processing your request…', invalid: 'This link is missing or invalid. Please use the complete link from your newsletter email.',
    failure: 'Your request could not be completed. The link may be expired or invalid, or the service may be unavailable. No change has been confirmed. You can try again using the button.',
    rate: 'Too many requests. No change has been confirmed. Please try again later using the button.',
    success: action === 'confirm' ? 'Your newsletter subscription is confirmed.' : 'Your unsubscribe request is saved. The mailing list is being updated.', privacy: 'Privacy'
  } : {
    title: action === 'confirm' ? 'Newsletter-Anmeldung bestätigen' : 'Newsletter abmelden',
    intro: action === 'confirm' ? 'Bestätige, dass du monatlich Informationen und Angebote zu Rechnern und Lizenzen per E-Mail über Brevo erhalten möchtest. Du kannst dich jederzeit abmelden.' : 'Mit dem Knopf meldest du dich vom Newsletter ab. Das Öffnen dieser Seite meldet dich nicht ab.',
    button: action === 'confirm' ? 'Meine Anmeldung bestätigen' : 'Jetzt abmelden',
    busy: 'Deine Anfrage wird bearbeitet …', invalid: 'Dieser Link fehlt oder ist ungültig. Bitte verwende den vollständigen Link aus deiner Newsletter-E-Mail.',
    failure: 'Deine Anfrage konnte nicht abgeschlossen werden. Der Link kann abgelaufen oder ungültig sein, oder der Dienst ist nicht erreichbar. Eine Änderung wurde nicht bestätigt. Du kannst es über den Knopf erneut versuchen.',
    rate: 'Zu viele Anfragen. Eine Änderung wurde nicht bestätigt. Bitte versuche es später über den Knopf erneut.',
    success: action === 'confirm' ? 'Deine Newsletter-Anmeldung ist bestätigt.' : 'Deine Abmeldung ist gespeichert. Die Versandliste wird aktualisiert.', privacy: 'Datenschutz'
  };
  var title = document.getElementById('newsletter-title');
  var intro = document.getElementById('newsletter-intro');
  var button = document.getElementById('newsletter-action');
  var status = document.getElementById('newsletter-status');
  var privacy = document.getElementById('newsletter-privacy');
  document.title = t.title + ' · Geld-Kompass Pro';
  title.textContent = t.title; intro.textContent = t.intro; button.textContent = t.button;
  privacy.textContent = t.privacy; privacy.href = '/datenschutz/?lang=' + (en ? 'en' : 'de');
  if (!valid || !scrubbed) { token = null; status.textContent = t.invalid; return; }
  button.hidden = false;
  button.addEventListener('click', async function () {
    if (button.disabled || !token) return;
    button.disabled = true; status.textContent = t.busy;
    try {
      var config = window.GK_ACCOUNT_CONFIG;
      if (!config || !config.url || !config.key) throw Error();
      var response = await fetch(config.url + '/functions/v1/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: config.key }, body: JSON.stringify({ action: action, token: token }), credentials: 'omit', signal: AbortSignal.timeout(15000) });
      if (response.status === 429) { status.textContent = t.rate; return; }
      if (response.status !== 200 && response.status !== 202) throw Error();
      var data = await response.json();
      if (!data || data.ok !== true) throw Error();
      token = null; button.hidden = true; status.textContent = t.success;
    } catch (_) { status.textContent = t.failure; }
    finally { button.disabled = false; }
  });
}());
