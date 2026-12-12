/* Partner-Abrechnung im Konto: Stammdaten, Monatsabrechnungen (PDF), Auszahlungsstatus; Admin: Abrechnungen erstellen, bezahlen, exportieren.
   Hängt sich über window.GKPartnerExt in konto/partner-pilot.js ein. Keine Inline-Handler, keine Inline-Styles (strenge CSP). */
(function () {
  'use strict';
  window.GKPartnerExt = window.GKPartnerExt || [];

  function download(name, mime, b64orText, isB64) {
    var blob;
    if (isB64) { var bin = atob(b64orText), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); blob = new Blob([u], { type: mime }); }
    else blob = new Blob([b64orText], { type: mime });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function payoutPill(H, s) {
    var m = { open: [H.T('Abrechnung erstellt', 'Statement issued'), 'pilot-pill'], in_transit: [H.T('Auszahlung unterwegs', 'Payout on its way'), 'pilot-pill ok'],
      paid: [H.T('Ausgezahlt', 'Paid out'), 'pilot-pill ok'], failed: [H.T('Auszahlung fehlgeschlagen', 'Payout failed'), 'pilot-pill bad'] };
    var x = m[s] || [String(s), 'pilot-pill muted']; return H.el('span', x[1], x[0]);
  }
  function monthName(H, p) { var n = String(p).split('-'); try { return new Intl.DateTimeFormat(H.en ? 'en-GB' : 'de-DE', { month: 'long', year: 'numeric' }).format(new Date(Date.UTC(+n[0], +n[1] - 1, 1))); } catch (e) { return p; } }
  function field(H, label, input) { var l = H.el('label', null, label); l.append(input); return l; }
  function input(type, id, val, max) { var i = document.createElement('input'); i.type = type; i.id = id; i.value = val || ''; if (max) i.maxLength = max; i.autocomplete = 'off'; return i; }

  function linksPart(box, token, H) {
    var T = H.T, card = H.el('section', 'card pilot-card'); card.id = 'gkPartnerLinks';
    card.append(H.el('h3', null, T('Deine Links', 'Your links')));
    card.append(H.el('p', 'pilot-note', T('Lege für jede Aktion einen eigenen Link an (z. B. Instagram, Blog, Newsletter). So siehst du, was wo funktioniert. Gezählt werden Klicks und Käufe, nie einzelne Besucher.', 'Create a separate link for each channel (e.g. Instagram, blog, newsletter) to see what works where. We count clicks and purchases, never individual visitors.')));
    var msg = H.el('p', 'pilot-msg'); msg.setAttribute('aria-live', 'polite');
    var listBox = H.el('div'); var form = H.el('div', 'pilot-form-grid');
    var name = input('text', 'gkLinkName', '', 32); name.placeholder = T('z. B. instagram', 'e.g. instagram');
    var prod = document.createElement('select'); prod.id = 'gkLinkProduct';
    function setProducts(wl) { prod.replaceChildren(); [['plus', T('App-Abo Plus', 'App plan Plus')]].concat(wl ? [['whitelabel', 'White-Label']] : []).forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; prod.append(op); }); }
    setProducts(false);
    var add = H.el('button', 'btn pri', T('Link anlegen', 'Create link')); add.type = 'button'; add.id = 'gkLinkAdd';
    form.append(field(H, T('Name der Aktion (Buchstaben, Zahlen, - und _)', 'Name of the campaign (letters, numbers, - and _)'), name), field(H, T('Produkt', 'Product'), prod));
    var acts = H.el('div', 'pilot-actions'); acts.append(add);
    card.append(listBox, form, acts, msg); box.append(card);
    function copy(text, btn) { var done = function () { btn.textContent = T('Kopiert', 'Copied'); setTimeout(function () { btn.textContent = T('Kopieren', 'Copy'); }, 1500); }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {}); }
    function load() {
      H.apiCall('whitelabel-partner-billing', token, { action: 'list_links' }).then(function (r) {
        if (!r.ok || !r.data) return; var d = r.data; setProducts(d.whitelabel_allowed === true); listBox.replaceChildren();
        var wrap = H.el('div', 'pilot-tbl-wrap'), tbl = H.el('table', 'pilot-tbl'), thead = document.createElement('thead'), trh = document.createElement('tr');
        [T('Aktion', 'Campaign'), T('Link', 'Link'), T('Klicks (30 Tage)', 'Clicks (30 days)'), T('Käufe', 'Purchases'), T('Provision', 'Commission'), ''].forEach(function (h) { trh.append(H.el('th', null, h)); });
        thead.append(trh); tbl.append(thead); var tb = document.createElement('tbody');
        [d.base].concat(d.links || []).forEach(function (l) {
          var tr = document.createElement('tr'), url = H.en ? l.link_en : l.link;
          tr.append(H.el('td', null, l.id ? (l.label + ' · ' + (l.product === 'whitelabel' ? 'White-Label' : 'Plus')) : T('Allgemeiner Link (App-Abo Plus)', 'General link (App plan Plus)')));
          var tdU = document.createElement('td'), code = H.el('code', null, url); tdU.append(code); tr.append(tdU);
          tr.append(H.el('td', 'num', l.clicks_30d + ' (' + l.clicks_total + ' ' + T('gesamt', 'total') + ')'), H.el('td', 'num', l.customers), H.el('td', 'num', H.fmtMoney(l.commission_eur_minor, 'EUR')));
          var tdB = document.createElement('td'), cp = H.el('button', 'btn sec', T('Kopieren', 'Copy')); cp.type = 'button'; cp.addEventListener('click', function () { copy(url, cp); }); tdB.append(cp);
          if (l.id) { var ar = H.el('button', 'btn sec', T('Entfernen', 'Remove')); ar.type = 'button'; ar.addEventListener('click', async function () { ar.disabled = true; await H.apiCall('whitelabel-partner-billing', token, { action: 'archive_link', link_id: l.id }).catch(function () {}); load(); }); tdB.append(ar); }
          tr.append(tdB); tb.append(tr);
        });
        tbl.append(tb); wrap.append(tbl); listBox.append(wrap);
      }).catch(function () {});
    }
    add.addEventListener('click', async function () {
      add.disabled = true; msg.textContent = '';
      var r = await H.apiCall('whitelabel-partner-billing', token, { action: 'create_link', campaign: name.value, label: name.value, product: prod.value }).catch(function () { return { ok: false, data: {} }; }); add.disabled = false;
      var errs = { invalid_campaign: T('Bitte nur Buchstaben, Zahlen, - und _ (höchstens 32 Zeichen).', 'Please use only letters, numbers, - and _ (max. 32 characters).'), campaign_exists: T('Diesen Namen gibt es schon.', 'This name already exists.'),
        link_limit_reached: T('Du hast die höchstmögliche Zahl an Links erreicht. Entferne einen alten.', 'You have reached the maximum number of links. Remove an old one.'), whitelabel_locked: T('White-Label-Links sind ab Stufe 3 freigeschaltet.', 'White-Label links unlock at tier 3.') };
      msg.textContent = r.ok ? T('Link angelegt.', 'Link created.') : (errs[r.data && r.data.error] || T('Das hat nicht geklappt. Bitte versuche es gleich noch einmal.', 'That did not work. Please try again.'));
      if (r.ok) { name.value = ''; load(); }
    });
    load();
  }

  function partnerPart(box, token, H) {
    var T = H.T, card = H.el('section', 'card pilot-card'); card.id = 'gkPartnerBilling';
    card.append(H.el('h3', null, T('Abrechnung & Auszahlung', 'Statements & payout')));
    var intro = H.el('p', 'pilot-note', T('Damit wir deine Provision abrechnen können, brauchen wir deine Angaben. Aus freigegebenen Buchungen erstellen wir jeden Monat eine nummerierte Abrechnung. Ab 25 (je Währung) wird sie ausgezahlt, kleinere Beträge werden in den nächsten Monat übertragen.', 'To settle your commission we need your details. Each month we issue a numbered statement from approved bookings. From 25 per currency it is paid out; smaller amounts are carried over to the next month.'));
    card.append(intro);
    var msg = H.el('p', 'pilot-msg'); msg.setAttribute('aria-live', 'polite');
    var kind = document.createElement('select'); kind.id = 'gkProfKind';
    [['private', T('Privatperson', 'Private person')], ['company', T('Firma', 'Company')]].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; kind.append(op); });
    var f = { name: input('text', 'gkProfName', '', 160), company: input('text', 'gkProfCompany', '', 160), street: input('text', 'gkProfStreet', '', 160), zip: input('text', 'gkProfZip', '', 20),
      city: input('text', 'gkProfCity', '', 100), country: input('text', 'gkProfCountry', '', 2), tax: input('text', 'gkProfTax', '', 40) };
    f.country.placeholder = 'DE'; f.country.style = ''; f.country.setAttribute('autocapitalize', 'characters');
    var vat = document.createElement('input'); vat.type = 'checkbox'; vat.id = 'gkProfVat';
    var vatL = H.el('label', 'pilot-span-full pilot-check'); vatL.append(vat, document.createTextNode(' ' + T('Umsatzsteuerpflichtig (nur Firmen)', 'VAT registered (companies only)')));
    var grid = H.el('div', 'pilot-form-grid');
    var companyL = field(H, T('Firmenname', 'Company name'), f.company);
    grid.append(field(H, T('Ich bin', 'I am'), kind), field(H, T('Vollständiger Name', 'Full name'), f.name), companyL, field(H, T('Straße und Hausnummer', 'Street and number'), f.street),
      field(H, T('PLZ', 'Postcode'), f.zip), field(H, T('Ort', 'City'), f.city), field(H, T('Land (2 Buchstaben, z. B. DE, GB, CH)', 'Country (2 letters, e.g. DE, GB, CH)'), f.country),
      field(H, T('Steuer-ID bzw. USt-IdNr. (falls vorhanden)', 'Tax ID or VAT no. (if any)'), f.tax), vatL);
    function toggle() { var c = kind.value === 'company'; companyL.hidden = !c; vatL.hidden = !c; }
    kind.addEventListener('change', toggle); toggle();
    var save = H.el('button', 'btn pri', T('Angaben speichern', 'Save details')); save.type = 'button'; save.id = 'gkProfSave';
    save.addEventListener('click', async function () {
      save.disabled = true; msg.textContent = '';
      var r = await H.apiCall('whitelabel-partner-billing', token, { action: 'save_profile', kind: kind.value, legal_name: f.name.value, company_name: f.company.value, street: f.street.value, postal_code: f.zip.value,
        city: f.city.value, country: f.country.value, tax_id: f.tax.value, vat_registered: vat.checked, lang: H.en ? 'en' : 'de' }).catch(function () { return { ok: false, data: {} }; });
      save.disabled = false;
      var errs = { invalid_name: T('Bitte den vollständigen Namen eingeben.', 'Please enter your full name.'), company_name_required: T('Bitte den Firmennamen eingeben.', 'Please enter the company name.'),
        invalid_street: T('Bitte Straße und Hausnummer eingeben.', 'Please enter street and number.'), invalid_postal_code: T('Bitte die PLZ eingeben.', 'Please enter the postcode.'),
        invalid_city: T('Bitte den Ort eingeben.', 'Please enter the city.'), invalid_country: T('Bitte den Ländercode mit 2 Buchstaben eingeben, z. B. DE.', 'Please enter the 2-letter country code, e.g. DE.'),
        invalid_tax_id: T('Die Steuer-Kennung enthält ungültige Zeichen.', 'The tax number contains invalid characters.') };
      msg.textContent = r.ok ? T('Gespeichert.', 'Saved.') : (errs[r.data && r.data.error] || T('Das hat nicht geklappt. Bitte versuche es gleich noch einmal.', 'That did not work. Please try again.'));
    });
    card.append(grid, H.el('div', 'pilot-actions'), msg);
    card.lastChild.previousSibling.append(save);
    var cBox = H.el('div', 'pilot-demo'); cBox.id = 'gkConnectBox'; cBox.hidden = true; card.append(cBox);
    var routeBox = H.el('p', 'pilot-note'); routeBox.id = 'gkPayoutRoute'; routeBox.hidden = true; card.append(routeBox);
    function routeNote(route, country) {
      var txt = T('Wir zahlen nur in EUR, GBP oder USD aus, in der Währung der Kundenzahlung und ohne Umrechnung durch uns. ', 'We only pay out in EUR, GBP or USD, in the currency of the customer payment and without conversion by us. ');
      if (route === 'manual') txt += T('Für dein Land (' + country + ') ist die Auszahlung über Stripe derzeit nicht eingerichtet. Deine freigegebene Provision bleibt als Guthaben stehen; sobald eine Auszahlung möglich ist, zeigt es der Partnerbereich an.', 'For your country (' + country + ') payout via Stripe is not set up at the moment. Your approved commission stays as a balance; the partner area shows it as soon as a payout is possible.');
      else if (country === 'CH') txt += T('Wenn dein Bankkonto in CHF läuft, kann Stripe den Betrag in CHF umrechnen (Gebühren trägt Stripe/du nach deren Bedingungen). Ein Konto in der Auszahlungswährung vermeidet das.', 'If your bank account is in CHF, Stripe may convert the amount to CHF (fees under Stripe’s terms). An account in the payout currency avoids that.');
      routeBox.textContent = txt; routeBox.hidden = false;
      if (route === 'manual') cBox.hidden = true;
    }
    function connect() {
      var back = /[?&]connect=(return|refresh)/.test(location.search);
      H.apiCall('whitelabel-partner-billing', token, { action: 'connect_status', refresh: back }).then(function (r) {
        if (!r.ok || !r.data || r.data.enabled !== true || routeBox.textContent.indexOf('nicht möglich') > -1 || routeBox.textContent.indexOf('not available') > -1) return;
        cBox.hidden = false; cBox.replaceChildren(); cBox.append(H.el('b', null, T('Auszahlungskonto', 'Payout account')));
        var st = r.data.state;
        cBox.append(H.el('p', 'pilot-note', st === 'ready' ? T('Dein Auszahlungskonto ist eingerichtet. Freigegebene Provision wird direkt überwiesen.', 'Your payout account is set up. Approved commission is paid out directly.')
          : st === 'onboarding' ? T('Die Einrichtung ist noch nicht abgeschlossen. Bitte mache dort weiter, wo du aufgehört hast.', 'Setup is not finished yet. Please continue where you left off.')
          : T('Richte dein Auszahlungskonto ein (Ausweis und Bankverbindung gibst du direkt bei unserem Zahlungspartner Stripe an). Wir sehen deine Bankdaten nie.', 'Set up your payout account (you give ID and bank details directly to our payment partner Stripe). We never see your bank details.')));
        if (st !== 'ready') {
          var b = H.el('button', 'btn pri', st === 'none' ? T('Auszahlungskonto einrichten', 'Set up payout account') : T('Einrichtung fortsetzen', 'Continue setup')); b.type = 'button'; b.id = 'gkConnectGo';
          var m = H.el('p', 'pilot-msg'); m.setAttribute('aria-live', 'polite');
          b.addEventListener('click', async function () {
            b.disabled = true; var d = await H.apiCall('whitelabel-partner-billing', token, { action: 'connect_onboard' }).catch(function () { return { ok: false, data: {} }; }); b.disabled = false;
            if (d.ok && d.data.url) { location.href = d.data.url; return; }
            m.textContent = d.data && d.data.error === 'profile_missing' ? T('Bitte speichere zuerst deine Angaben oben.', 'Please save your details above first.') : T('Das hat nicht geklappt. Bitte versuche es gleich noch einmal.', 'That did not work. Please try again.');
          });
          cBox.append(b, m);
        }
      }).catch(function () {});
    }
    var stTitle = H.el('h4', null, T('Deine Abrechnungen', 'Your statements')); card.append(stTitle);
    var listBox = H.el('div'); card.append(listBox);
    box.append(card);

    H.apiCall('whitelabel-partner-billing', token, { action: 'get_profile' }).then(function (r) {
      var p = r.ok && r.data && r.data.profile; if (!p) return;
      routeNote(r.data.payout_route, p.country);
      kind.value = p.kind; f.name.value = p.legal_name || ''; f.company.value = p.company_name || ''; f.street.value = p.street || ''; f.zip.value = p.postal_code || '';
      f.city.value = p.city || ''; f.country.value = p.country || ''; f.tax.value = p.tax_id || ''; vat.checked = p.vat_registered === true; toggle();
    }).catch(function () {}).then(connect);
    H.apiCall('whitelabel-partner-billing', token, { action: 'list_statements' }).then(function (r) {
      var rows = (r.ok && r.data && r.data.statements) || [];
      if (!rows.length) { listBox.append(H.el('p', 'pilot-note', T('Noch keine Abrechnung. Sie entsteht, sobald freigegebene Provision mindestens 25 erreicht.', 'No statement yet. One is issued as soon as approved commission reaches at least 25.'))); return; }
      var wrap = H.el('div', 'pilot-tbl-wrap'), tbl = H.el('table', 'pilot-tbl'), thead = document.createElement('thead'), trh = document.createElement('tr');
      [T('Beleg', 'Statement'), T('Monat', 'Month'), T('Betrag', 'Amount'), T('Stand', 'Status'), ''].forEach(function (h) { trh.append(H.el('th', null, h)); });
      thead.append(trh); tbl.append(thead); var tb = document.createElement('tbody');
      rows.forEach(function (s) {
        var tr = document.createElement('tr');
        tr.append(H.el('td', null, s.statement_number + (s.is_test ? ' (Test)' : '')), H.el('td', null, monthName(H, s.period_month)), H.el('td', 'num', H.fmtMoney(s.total_minor, s.currency)));
        var tdS = document.createElement('td'); tdS.append(payoutPill(H, s.payout_status)); tr.append(tdS);
        var tdB = document.createElement('td'), b = H.el('button', 'btn sec', 'PDF'); b.type = 'button'; b.setAttribute('aria-label', 'PDF ' + s.statement_number);
        b.addEventListener('click', async function () { b.disabled = true; var d = await H.apiCall('whitelabel-partner-billing', token, { action: 'statement_pdf', statement_id: s.id }).catch(function () { return { ok: false }; }); b.disabled = false; if (d.ok && d.data.pdf_base64) download(d.data.filename, 'application/pdf', d.data.pdf_base64, true); });
        tdB.append(b); tr.append(tdB); tb.append(tr);
      });
      tbl.append(tb); wrap.append(tbl); listBox.append(wrap);
    }).catch(function () {});
  }

  function applicationsPart(box, token, H) {
    var T = H.T, card = H.el('section', 'card pilot-card'); card.id = 'gkAdminApplications';
    card.append(H.el('h3', null, T('Bewerbungen', 'Applications')));
    var msg = H.el('p', 'pilot-msg'); msg.setAttribute('aria-live', 'polite'); var listBox = H.el('div'); card.append(listBox, msg); box.append(card);
    var chLabel = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', x: 'X', linkedin: 'LinkedIn', telegram: 'Telegram', whatsapp: 'WhatsApp', blog: 'Blog/Web', newsletter: 'Newsletter', friends: T('Freunde', 'Friends'), clients: T('Beratung', 'Advice'), other: T('Anderes', 'Other') };
    function load() {
      H.apiCall('whitelabel-partner-admin', token, { action: 'list_applications' }).then(function (r) {
        listBox.replaceChildren(); var rows = (r.ok && r.data && r.data.applications) || [];
        if (!rows.length) { listBox.append(H.el('p', 'pilot-note', T('Keine offenen Bewerbungen.', 'No open applications.'))); return; }
        rows.forEach(function (a) {
          var c = H.el('div', 'pilot-demo');
          c.append(H.el('b', null, a.name + ' · ' + a.country + ' · ' + String(a.lang).toUpperCase()));
          c.append(H.el('p', 'pilot-note', a.email + ' · ' + H.fmtDate(a.created_at) + (a.status === 'needs_account' ? ' · ' + T('wartet auf Konto', 'waiting for account') : '')));
          c.append(H.el('p', null, (a.channels || []).map(function (k) { return chLabel[k] || k; }).join(', ')));
          if (a.social_links) c.append(H.el('p', 'pilot-note', T('Profile: ', 'Profiles: ') + a.social_links));
          if (a.website) c.append(H.el('p', 'pilot-note', T('Webseite: ', 'Website: ') + a.website));
          if (a.pitch) c.append(H.el('p', 'pilot-note', a.pitch));
          var acts = H.el('div', 'pilot-actions'), ok = H.el('button', 'btn pri', T('Annehmen', 'Accept')), no = H.el('button', 'btn sec', T('Ablehnen', 'Reject'));
          ok.type = 'button'; no.type = 'button';
          function decide(decision, btn) {
            return async function () {
              ok.disabled = no.disabled = true; var d = await H.apiCall('whitelabel-partner-admin', token, { action: 'decide_application', application_id: a.id, decision: decision }).catch(function () { return { ok: false, data: {} }; });
              var st = d.data && d.data.status;
              msg.textContent = !d.ok ? ((d.data && d.data.error) || 'error') : st === 'accepted' ? T('Angenommen, Einladung verschickt.', 'Accepted, invitation sent.') : st === 'needs_account' ? T('Angenommen. Es gibt noch kein bestätigtes Konto: Bewerber wurde gebeten, eines anzulegen. Danach erneut „Annehmen“ wählen.', 'Accepted. No confirmed account yet: the applicant was asked to create one. Then choose “Accept” again.') : T('Abgelehnt.', 'Rejected.');
              load();
            };
          }
          ok.addEventListener('click', decide('accept')); no.addEventListener('click', decide('reject'));
          acts.append(ok, no); c.append(acts); listBox.append(c);
        });
      }).catch(function () {});
    }
    load();
  }

  // Aufladen (Top-up) geht für eine US-Plattform nur in USD. EUR/GBP: Deckung aus Kartenumsätzen in dieser Währung, sonst Entscheidung nötig.
  function fundHint(H, cur) {
    return cur === 'USD' ? H.T('Bitte Guthaben auffüllen (Stripe-Dashboard → Guthaben → Aufladen) und erneut versuchen.', 'Please top up your balance (Stripe Dashboard → Balances → Add to balance) and try again.')
      : H.T('Aufladen ist in ' + cur + ' für unsere Plattform nicht möglich. Das Guthaben in ' + cur + ' muss aus Kartenumsätzen in ' + cur + ' stammen (siehe Entscheidungsvorlage), sonst Auszahlung später oder in USD.', 'Topping up in ' + cur + ' is not possible for our platform. The ' + cur + ' balance must come from ' + cur + ' card sales (see decision paper), otherwise pay later or in USD.');
  }

  function adminPart(box, token, H) {
    var T = H.T, card = H.el('section', 'card pilot-card'); card.id = 'gkAdminBilling';
    card.append(H.el('h3', null, T('Abrechnungen', 'Statements')));
    var now = new Date(); now.setUTCMonth(now.getUTCMonth() - 1);
    var month = input('month', 'gkStmtMonth', now.toISOString().slice(0, 7)); var msg = H.el('p', 'pilot-msg'); msg.setAttribute('aria-live', 'polite');
    var acts = H.el('div', 'pilot-actions');
    var issue = H.el('button', 'btn pri', T('Abrechnungen erstellen', 'Issue statements')); issue.type = 'button'; issue.id = 'gkStmtIssue';
    var exp = H.el('button', 'btn sec', T('Export fürs Steuerbüro (CSV + PDF)', 'Export for tax adviser (CSV + PDF)')); exp.type = 'button'; exp.id = 'gkStmtExport';
    acts.append(issue, exp); card.append(field(H, T('Monat', 'Month'), month), acts, msg);
    var balBox = H.el('p', 'pilot-note'); balBox.id = 'gkConnectBalance'; balBox.hidden = true; card.insertBefore(balBox, msg);
    H.apiCall('whitelabel-partner-admin', token, { action: 'connect_balance' }).then(function (r) {
      if (!r.ok || !r.data || r.data.enabled !== true) return;
      var short = (r.data.due || []).filter(function (x) { return x.covered === false; });
      balBox.hidden = false;
      balBox.textContent = short.length ? short.map(function (x) { return T('Stripe-Guthaben reicht nicht für offene Belege in ' + x.currency + ': es fehlen ' + H.fmtMoney(x.missing_minor, x.currency) + '. ' + fundHint(H, x.currency), 'Stripe balance does not cover open statements in ' + x.currency + ': ' + H.fmtMoney(x.missing_minor, x.currency) + ' missing. ' + fundHint(H, x.currency)); }).join(' ')
        : T('Stripe-Guthaben deckt alle offenen Belege.', 'Stripe balance covers all open statements.');
    }).catch(function () {});
    var listBox = H.el('div'); card.append(listBox); box.append(card);
    var labels = { issued: T('erstellt', 'issued'), no_entries: T('nichts offen', 'nothing open'), below_minimum: T('unter Mindestbetrag, Übertrag', 'below minimum, carried'), profile_missing: T('Stammdaten fehlen', 'profile missing'), currency_not_payable: T('Währung wird nicht ausgezahlt (nur EUR, GBP, USD)', 'currency not paid out (EUR, GBP, USD only)'), country_blocked: T('Land gesperrt', 'country blocked') };
    function load() {
      H.apiCall('whitelabel-partner-admin', token, { action: 'list_statements', period_month: month.value }).then(function (r) {
        listBox.replaceChildren(); var rows = (r.ok && r.data && r.data.statements) || [];
        if (!rows.length) { listBox.append(H.el('p', 'pilot-note', T('Keine Abrechnung in diesem Monat.', 'No statements in this month.'))); return; }
        var wrap = H.el('div', 'pilot-tbl-wrap'), tbl = H.el('table', 'pilot-tbl'), thead = document.createElement('thead'), trh = document.createElement('tr');
        [T('Beleg', 'Statement'), T('Partner', 'Partner'), T('Betrag', 'Amount'), T('Stand', 'Status'), ''].forEach(function (h) { trh.append(H.el('th', null, h)); });
        thead.append(trh); tbl.append(thead); var tb = document.createElement('tbody');
        rows.forEach(function (s) {
          var tr = document.createElement('tr'); tr.append(H.el('td', null, s.statement_number + (s.is_test ? ' (Test)' : '')), H.el('td', null, s.legal_name || s.partner_code), H.el('td', 'num', H.fmtMoney(s.total_minor, s.currency)));
          var tdS = document.createElement('td'); tdS.append(payoutPill(H, s.payout_status)); tr.append(tdS);
          var tdB = H.el('td'), pdf = H.el('button', 'btn sec', 'PDF'); pdf.type = 'button';
          pdf.addEventListener('click', async function () { var d = await H.apiCall('whitelabel-partner-admin', token, { action: 'statement_pdf', statement_id: s.id }).catch(function () { return { ok: false }; }); if (d.ok && d.data.pdf_base64) download(d.data.filename, 'application/pdf', d.data.pdf_base64, true); });
          tdB.append(pdf);
          if (s.status === 'issued' && s.connect_ready && s.payout_route === 'connect') {
            var cp = H.el('button', 'btn pri', T('Per Stripe auszahlen', 'Pay via Stripe')); cp.type = 'button';
            cp.addEventListener('click', async function () {
              cp.disabled = true; var d = await H.apiCall('whitelabel-partner-admin', token, { action: 'pay_statement_connect', statement_id: s.id }).catch(function () { return { ok: false, data: {} }; });
              var e = d.data && d.data.error;
              msg.textContent = d.ok ? T('Überweisung ausgelöst.', 'Transfer sent.') : e === 'insufficient_balance'
                ? T('Auszahlung angehalten: Dein Stripe-Guthaben reicht nicht. Es fehlen ' + H.fmtMoney(d.data.missing_minor, d.data.currency) + '. ' + fundHint(H, d.data.currency), 'Payout held: your Stripe balance is too low. ' + H.fmtMoney(d.data.missing_minor, d.data.currency) + ' is missing. ' + fundHint(H, d.data.currency))
                : e || 'error'; load();
            });
            tdB.append(cp);
          }
          if (s.status === 'issued') {
            var ref = input('text', 'gkStmtRef-' + s.id, '', 140); ref.placeholder = T('Referenz der Überweisung', 'Transfer reference'); ref.setAttribute('aria-label', T('Referenz der Überweisung', 'Transfer reference'));
            var paid = H.el('button', 'btn pri', T('Bezahlt', 'Mark paid')); paid.type = 'button';
            paid.addEventListener('click', async function () {
              if (ref.value.trim().length < 3) { msg.textContent = T('Bitte die Referenz der Überweisung eintragen.', 'Please enter the transfer reference.'); return; }
              paid.disabled = true; var d = await H.apiCall('whitelabel-partner-admin', token, { action: 'mark_statement_paid', statement_id: s.id, payment_reference: ref.value }).catch(function () { return { ok: false, data: {} }; });
              msg.textContent = d.ok ? T('Als bezahlt gespeichert.', 'Saved as paid.') : (d.data && d.data.error) || 'error'; load();
            });
            tdB.append(ref, paid);
          }
          tr.append(tdB); tb.append(tr);
        });
        tbl.append(tb); wrap.append(tbl); listBox.append(wrap);
      }).catch(function () {});
    }
    month.addEventListener('change', load);
    issue.addEventListener('click', async function () {
      issue.disabled = true; var r = await H.apiCall('whitelabel-partner-admin', token, { action: 'issue_statements', period_month: month.value }).catch(function () { return { ok: false, data: {} }; }); issue.disabled = false;
      if (!r.ok) { msg.textContent = (r.data && r.data.error) || 'error'; return; }
      var res = r.data.results || [], n = res.filter(function (x) { return x.status === 'issued'; }).length;
      msg.textContent = T(n + ' Abrechnung(en) erstellt. ', n + ' statement(s) issued. ') + res.filter(function (x) { return x.status !== 'issued'; }).map(function (x) { return (labels[x.status] || x.status) + ' (' + x.currency + ')'; }).join(', '); load();
    });
    exp.addEventListener('click', async function () {
      exp.disabled = true; var r = await H.apiCall('whitelabel-partner-admin', token, { action: 'export_statements', period_month: month.value }).catch(function () { return { ok: false, data: {} }; }); exp.disabled = false;
      if (!r.ok) { msg.textContent = (r.data && r.data.error) || 'error'; return; }
      download(r.data.csv_filename, 'text/csv;charset=utf-8', r.data.csv, false); download(r.data.summary_filename, 'application/pdf', r.data.summary_pdf_base64, true);
      msg.textContent = T(r.data.count + ' Beleg(e) exportiert.', r.data.count + ' statement(s) exported.');
    });
    load();
  }
  window.GKPartnerExt.push({ partner: function (b, t, H) { linksPart(b, t, H); partnerPart(b, t, H); }, admin: function (b, t, H) { applicationsPart(b, t, H); adminPart(b, t, H); } });
})();
