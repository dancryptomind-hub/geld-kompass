(function () {
  'use strict';
  var root = document.getElementById('b2bWebsiteCheck');
  if (!root) return;
  var en = document.documentElement.lang === 'en';
  var t = en ? {
    title: 'Check your website for calculator integration', intro: 'Request a check of one public HTTPS page. Receive evidence about its page title, mobile viewport and recognisable calculators, followed by the next steps for integration.', url: 'Public website URL (https://)', purpose: 'Where do you want to use calculators?', own: 'My own company websites', clients: 'Client websites', request: 'I request this one-page check. No subscription or marketing emails.', run: 'Check my website', busy: 'Checking the public page…', invalid: 'Enter a public HTTPS address without login details, port, query parameters or a fragment.', failure: 'This page could not be checked. It may be unavailable, protected, too large or use an unsupported format. This is not a negative assessment of your website.', rate: 'The checking limit has been reached. Please try again later.', titleLabel: 'Page title', missing: 'Not detected in the retrieved HTML', viewport: 'Mobile viewport declaration', detected: 'Detected', calculator: 'Calculator evidence', embed: 'Money Compass embed', limited: 'Scope: one retrieved HTML page, without running its scripts. “Not detected” does not mean absent. This does not test actual mobile layout, other pages, accessibility, legal compliance or commercial performance.', nextOwn: 'For your own company websites, use the decision guide to choose free embedding or the appropriate domain licence.', nextClients: 'For client websites, request an individual Agency & Reseller agreement. Professional and Business do not include client-site rights.', demo: 'Try the guided demonstration', decision: 'Choose your licence', privacy: 'No email address required. The URL and report are not saved by this checker. Your server will receive a normal page request; infrastructure logs may contain connection metadata. Hashed request counters limit use.', date: 'Checked at'
  } : {
    title: 'Deine Website auf Rechner-Einbindung prüfen', intro: 'Fordere einen Check einer öffentlichen HTTPS-Seite an. Du erhältst Belege zu Seitentitel, mobiler Ansichtsvorgabe und erkennbaren Rechnern sowie die nächsten Schritte zur Einbindung.', url: 'Öffentliche Website-Adresse (https://)', purpose: 'Wo möchtest du Rechner einsetzen?', own: 'Auf eigenen Unternehmenswebsites', clients: 'Auf Kundenwebsites', request: 'Ich fordere diesen einmaligen Seitencheck an. Kein Abonnement und keine Werbe-E-Mails.', run: 'Meine Website prüfen', busy: 'Die öffentliche Seite wird geprüft …', invalid: 'Gib eine öffentliche HTTPS-Adresse ohne Zugangsdaten, Port, Suchparameter oder Sprungmarke ein.', failure: 'Diese Seite konnte nicht geprüft werden. Sie ist möglicherweise nicht erreichbar, geschützt, zu groß oder hat ein nicht unterstütztes Format. Das ist keine negative Bewertung deiner Website.', rate: 'Das Prüflimit ist erreicht. Bitte versuche es später erneut.', titleLabel: 'Seitentitel', missing: 'Im abgerufenen HTML nicht erkannt', viewport: 'Vorgabe für die mobile Ansicht', detected: 'Erkannt', calculator: 'Hinweise auf Rechner', embed: 'Geld-Kompass-Einbindung', limited: 'Umfang: eine abgerufene HTML-Seite, ohne ihre Skripte auszuführen. „Nicht erkannt“ bedeutet nicht „nicht vorhanden“. Tatsächliches mobiles Layout, andere Seiten, Barrierefreiheit, rechtliche Zulässigkeit und Geschäftserfolg werden nicht geprüft.', nextOwn: 'Für eigene Unternehmenswebsites führt die Entscheidungshilfe zur kostenlosen Einbindung oder zur passenden Domainlizenz.', nextClients: 'Für Kundenwebsites ist eine individuelle Agency-&-Reseller-Vereinbarung erforderlich. Professional und Business enthalten keine Kundenwebsite-Rechte.', demo: 'Geführte Vorführung ausprobieren', decision: 'Passende Lizenz wählen', privacy: 'Keine E-Mail-Adresse nötig. Dieser Check speichert weder Website-Adresse noch Bericht. Dein Server erhält eine normale Seitenanfrage; Verbindungsdaten können in Infrastrukturprotokollen anfallen. Gehashte Anfragezähler begrenzen die Nutzung.', date: 'Geprüft am'
  };
  function node(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  var heading = node('h2', t.title, 'b2b-title');
  var form = node('form', null, 'b2b-form');
  var label = node('label', t.url, 'b2b-field'); var input = node('input', null, 'b2b-input'); input.type = 'url'; input.required = true; input.id = 'b2b-website-url'; input.maxLength = 1000; input.placeholder = 'https://example.com/'; label.htmlFor = input.id; label.append(input);
  var purposeLabel = node('label', t.purpose, 'b2b-field'); var purpose = node('select', null, 'b2b-input'); purpose.id = 'b2b-website-purpose'; purposeLabel.htmlFor = purpose.id; [['own', t.own], ['clients', t.clients]].forEach(function (o) { var option = node('option', o[1]); option.value = o[0]; purpose.append(option); }); purposeLabel.append(purpose);
  var consentLabel = node('label', null, 'b2b-check'); var consent = node('input', null, 'b2b-checkbox'); consent.type = 'checkbox'; consent.required = true; consentLabel.append(consent, document.createTextNode(t.request));
  var submit = node('button', t.run, 'b2b-btn'); submit.type = 'submit';
  var status = node('p', '', 'b2b-status'); status.setAttribute('role', 'status');
  var output = node('div', null, 'b2b-result'); output.setAttribute('aria-live', 'polite');
  form.append(label, purposeLabel, consentLabel, submit);
  root.append(heading, node('p', t.intro), form, node('p', t.privacy, 'b2b-note'), status, output);
  form.addEventListener('submit', async function (event) {
    event.preventDefault(); if (submit.disabled || !form.reportValidity()) return;
    output.replaceChildren();
    var address;
    try { address = new URL(input.value.trim()); if (address.protocol !== 'https:' || address.port || address.username || address.password || address.search || address.hash) throw Error(); }
    catch (_) { status.textContent = t.invalid; return; }
    var requestedPurpose = purpose.value;
    submit.disabled = true; root.setAttribute('aria-busy', 'true'); status.textContent = t.busy;
    try {
      var config = window.GK_ACCOUNT_CONFIG;
      if (!config || !config.url || !config.key) throw Error();
      var response = await fetch(config.url + '/functions/v1/website-check', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: config.key }, body: JSON.stringify({ url: address.href, requested: true }), signal: AbortSignal.timeout(15000), credentials: 'omit' });
      if (response.status === 429) { status.textContent = t.rate; return; }
      if (!response.ok) throw Error();
      var data = await response.json();
      if (!data.report || data.report.inputStatus !== 'html' || typeof data.report.viewport !== 'boolean') throw Error();
      var report = data.report;
      [[t.titleLabel, report.title || t.missing], [t.viewport, report.viewport ? t.detected : t.missing], [t.calculator, report.calculatorEvidence ? t.detected : t.missing], [t.embed, report.embedEvidence ? t.detected : t.missing]].forEach(function (row) { var p = node('p'); p.append(node('strong', row[0] + ': '), document.createTextNode(String(row[1]))); output.append(p); });
      if (Array.isArray(report.evidence) && report.evidence.length) { var evidenceList = node('ul'); report.evidence.slice(0, 10).forEach(function (item) { if (item.target && typeof item.target === 'string') evidenceList.append(node('li', item.target)); }); output.append(evidenceList); }
      output.append(node('p', t.limited, 'b2b-note'), node('p', requestedPurpose === 'clients' ? t.nextClients : t.nextOwn));
      var links = node('div', null, 'b2b-actions'); [[t.demo, '#b2bDemo'], [t.decision, requestedPurpose === 'clients' ? '#ebPricing' : '#b2bDecision']].forEach(function (item) { var a = node('a', item[0], 'b2b-btn'); a.href = item[1]; links.append(a); }); output.append(links);
      status.textContent = t.date + ': ' + new Date(data.checkedAt).toLocaleString(en ? 'en-GB' : 'de-DE');
    } catch (_) { status.textContent = t.failure; }
    finally { submit.disabled = false; root.removeAttribute('aria-busy'); }
  });
}());
