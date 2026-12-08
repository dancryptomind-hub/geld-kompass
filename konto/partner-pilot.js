/* B2B-White-Label-Partnerpilot UI im bestehenden Konto (/konto/).
   - Standardmäßig komplett inaktiv, solange window.GK_BILLING.whitelabelPartnerPilotEnabled !== true.
   - Strenge Rollen- und Mandantentrennung: Partner sieht ausschließlich eigene anonymisierte Daten;
     Admin-Ansicht nur bei serverseitig bestätigtem app_metadata.gk_admin === true.
   - DE/EN, Mobil/Desktop, Light/Dark, vollständig per Tastatur bedienbar, strenge CSP (keine Inline-Handler/-Styles). */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var en = (new URLSearchParams(location.search).get('lang') || document.documentElement.lang || 'de').slice(0, 2) === 'en';
  var T = function (de, eng) { return en ? eng : de; };

  // Light/Dark-Modus-Umschalter im bestehenden Konto-Header (Standard: dunkles Geld-Kompass-Design).
  (function initTheme() {
    var btn = $('theme');
    if (!btn) return;
    var KEY = 'gk.konto.theme';
    var qTheme = new URLSearchParams(location.search).get('theme');
    var stored = '';
    try { stored = localStorage.getItem(KEY) || ''; } catch (e) {}
    var theme = (qTheme === 'light' || qTheme === 'dark') ? qTheme : (stored === 'light' || stored === 'dark' ? stored : 'dark');
    function apply(t) {
      theme = t === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', theme);
      btn.textContent = theme === 'light' ? T('Dunkel', 'Dark') : T('Hell', 'Light');
      btn.setAttribute('aria-label', theme === 'light' ? T('Auf dunkles Design wechseln', 'Switch to dark theme') : T('Auf helles Design wechseln', 'Switch to light theme'));
      btn.setAttribute('aria-pressed', String(theme === 'light'));
    }
    btn.addEventListener('click', function () {
      var next = theme === 'light' ? 'dark' : 'light';
      try { localStorage.setItem(KEY, next); } catch (e) {}
      apply(next);
    });
    apply(theme);
  })();

  var billing = window.GK_BILLING || {};
  var partnerBox = $('gkPartnerSection');
  var adminBox = $('gkAdminPartnerSection');
  var mainEl = document.querySelector('main');
  if (!partnerBox || !adminBox) return;

  function fmtMoney(minor, cur) {
    try {
      return new Intl.NumberFormat(en ? 'en-GB' : 'de-DE', {
        style: 'currency',
        currency: cur || 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format((Number(minor) || 0) / 100);
    } catch (e) {
      return ((Number(minor) || 0) / 100).toFixed(2) + ' ' + (cur || 'EUR');
    }
  }

  function fmtDate(iso) {
    if (!iso) return '–';
    try {
      return new Intl.DateTimeFormat(en ? 'en-GB' : 'de-DE', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
    } catch (e) { return String(iso).slice(0, 10); }
  }

  function fmtPct(bps) {
    var pct = (Number(bps) || 0) / 100;
    return new Intl.NumberFormat(en ? 'en-GB' : 'de-DE', { maximumFractionDigits: 2 }).format(pct) + ' %';
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }

  function statusLabel(st) {
    var map = {
      pending: [T('Vorgemerkt', 'Pending'), 'pilot-pill'],
      approved: [T('Freigegeben', 'Approved'), 'pilot-pill ok'],
      paid: [T('Ausgezahlt', 'Paid out'), 'pilot-pill ok'],
      reversed: [T('Storniert', 'Reversed'), 'pilot-pill bad'],
      pending_review: [T('30-Tage-Prüfung', '30-day review'), 'pilot-pill'],
      confirmed: [T('Bestätigt', 'Confirmed'), 'pilot-pill ok'],
      disqualified_refund: [T('Erstattung', 'Refunded'), 'pilot-pill bad'],
      disqualified_dispute: [T('Streitfall', 'Dispute'), 'pilot-pill bad'],
      disqualified_self_referral: [T('Selbstempfehlung', 'Self-referral'), 'pilot-pill bad'],
      disqualified_existing_customer: [T('Bestandskunde', 'Existing customer'), 'pilot-pill bad'],
      disqualified_test: [T('Testkauf', 'Test purchase'), 'pilot-pill muted'],
      invited: [T('Eingeladen', 'Invited'), 'pilot-pill'],
      active: [T('Aktiv', 'Active'), 'pilot-pill ok'],
      paused: [T('Pausiert', 'Paused'), 'pilot-pill muted'],
      revoked: [T('Gesperrt', 'Revoked'), 'pilot-pill bad'],
    };
    return map[st] || [String(st || '–'), 'pilot-pill muted'];
  }

  function entryTypeLabel(t) {
    if (t === 'refund_adjustment') return T('Korrektur Erstattung', 'Refund adjustment');
    if (t === 'chargeback_adjustment') return T('Korrektur Chargeback', 'Chargeback adjustment');
    return T('Provision', 'Commission');
  }

  async function apiCall(fn, token, body) {
    var fnBase = billing.functions || 'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/';
    var headers = { apikey: billing.apikey || '', Authorization: 'Bearer ' + token };
    if (body) headers['Content-Type'] = 'application/json';
    var r = await fetch(fnBase + fn, {
      method: body ? 'POST' : 'GET',
      headers: headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    var j = await r.json().catch(function () { return {}; });
    return { ok: r.ok, status: r.status, data: j };
  }

  function syncLayoutWidth() {
    if (!mainEl) return;
    mainEl.classList.toggle('has-pilot', !partnerBox.hidden || !adminBox.hidden);
  }

  function clearAll() {
    partnerBox.hidden = true;
    partnerBox.replaceChildren();
    adminBox.hidden = true;
    adminBox.replaceChildren();
    syncLayoutWidth();
  }

  function renderPartner(data, token) {
    partnerBox.replaceChildren();
    partnerBox.hidden = false;
    syncLayoutWidth();

    var p = data.partner, prog = data.progress, counts = data.counts || {}, balances = data.balances || [], ledger = data.ledger || [], payouts = data.payouts || [], policy = data.policy || {};

    var head = el('div', 'pilot-head');
    var hLeft = el('div');
    hLeft.append(el('p', 'pilot-eyebrow', T('B2B White-Label · Partnerpilot', 'B2B White-Label · Partner pilot')));
    var h2 = el('h2', null, T('Dein Partnerbereich', 'Your partner area'));
    h2.id = 'gkPartnerTitle';
    hLeft.append(h2);
    var stPair = statusLabel(p.status);
    head.append(hLeft, el('span', stPair[1], stPair[0] + ' · ' + p.partnerCode));
    partnerBox.append(head);

    var msgBox = el('div', 'pilot-msg');
    msgBox.setAttribute('role', 'status');
    msgBox.setAttribute('aria-live', 'polite');
    partnerBox.append(msgBox);

    if (p.status === 'invited') {
      var termsWrap = el('div', 'pilot-demo');
      termsWrap.append(el('p', null, T(
        'Du bist zum B2B-White-Label-Partnerpiloten eingeladen. Bestätige die Teilnahmebedingungen (ausschließlich eigene B2B-White-Label-Lizenzen, 30 Tage Prüffrist, erste 3 bezahlte Monate auf Nettoerlös ohne USt., manuelle monatliche Abrechnung), um deinen Demo-Link zu aktivieren.',
        'You are invited to the B2B White-Label partner pilot. Confirm the pilot terms (own B2B White-Label licences only, 30-day review period, first 3 paid months on net revenue excl. VAT, manual monthly settlement) to activate your demo link.'
      )));
      var acceptBtn = el('button', 'btn pri', T('Teilnahmebedingungen bestätigen', 'Confirm pilot terms'));
      acceptBtn.type = 'button';
      acceptBtn.addEventListener('click', async function () {
        acceptBtn.disabled = true;
        var res = await apiCall('whitelabel-partner', token, { action: 'accept_terms' });
        if (res.ok) renderPartner(res.data, token);
        else { msgBox.textContent = T('Bestätigung derzeit nicht möglich.', 'Could not confirm right now.'); msgBox.dataset.error = 'true'; acceptBtn.disabled = false; }
      });
      termsWrap.append(acceptBtn);
      partnerBox.append(termsWrap);
    }

    // Kopierbarer Demo-Link (DE / EN)
    var demo = el('div', 'pilot-demo');
    var demoTop = el('div', 'pilot-demo-top');
    demoTop.append(el('b', null, T('Dein kopierbarer White-Label-Demo-Link', 'Your copyable White-Label demo link')));
    var seg = el('div', 'pilot-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', T('Sprache des Demo-Links', 'Demo link language'));
    var linkLang = en ? 'en' : 'de';
    var btnDe = el('button', null, 'DE'); btnDe.type = 'button';
    var btnEn = el('button', null, 'EN'); btnEn.type = 'button';
    var linkInput = el('input');
    linkInput.type = 'text';
    linkInput.readOnly = true;
    linkInput.id = 'gkPartnerDemoLink';
    linkInput.setAttribute('aria-label', T('Demo-Link', 'Demo link'));
    function updateLink(l) {
      linkLang = l;
      btnDe.setAttribute('aria-pressed', String(l === 'de'));
      btnEn.setAttribute('aria-pressed', String(l === 'en'));
      linkInput.value = (p.demoLinks && p.demoLinks[l]) || '';
    }
    btnDe.addEventListener('click', function () { updateLink('de'); });
    btnEn.addEventListener('click', function () { updateLink('en'); });
    seg.append(btnDe, btnEn);
    demoTop.append(seg);
    demo.append(demoTop);

    var copyRow = el('div', 'pilot-copy-row');
    var copyBtn = el('button', 'btn pri', T('Link kopieren', 'Copy link'));
    copyBtn.type = 'button';
    copyBtn.id = 'gkCopyDemoLink';
    copyBtn.addEventListener('click', function () {
      var val = linkInput.value;
      var ok = function () {
        msgBox.dataset.error = 'false';
        msgBox.textContent = T('Demo-Link kopiert.', 'Demo link copied.');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(ok, function () { linkInput.select(); ok(); });
      } else { linkInput.select(); ok(); }
    });
    copyRow.append(linkInput, copyBtn);
    demo.append(copyRow);
    demo.append(el('p', 'pilot-note', T(
      'Gilt ausschließlich für neue B2B-Firmenkunden unserer White-Label-Lizenzen. Pro Firma zählt genau eine gültige Empfehlung.',
      'Applies exclusively to new B2B company customers of our White-Label licences. Exactly one valid referral counts per company.'
    )));
    updateLink(linkLang);
    partnerBox.append(demo);

    // KPI-Karten: Stufe, bestätigte Neukunden, nächste Schwelle
    var kpis = el('div', 'pilot-kpis');
    var kTier = el('div', 'pilot-kpi');
    var unlockedByPartner = !!(prog.activeTier && prog.activeTier.unlockedByPartnerReferral);
    kTier.append(
      el('span', null, T('Aktuelle Stufe (nächster Abschluss)', 'Current tier (next deal)')),
      el('b', 'gold', fmtPct(prog.activeTier.rateBps)),
      el('small', null, unlockedByPartner
        ? T('Freigeschaltet über Partner-Level · nie rückwirkend', 'Unlocked via partner level · never retroactive')
        : T('Nie rückwirkend auf frühere Abschlüsse', 'Never retroactive on earlier deals'))
    );
    var kConf = el('div', 'pilot-kpi');
    kConf.append(
      el('span', null, T('Bestätigte Neukunden', 'Confirmed new customers')),
      el('b', 'good', String(counts.confirmedCustomers || 0)),
      el('small', null, T('In 30-Tage-Prüfung: ', 'In 30-day review: ') + String(counts.pendingReview || 0))
    );
    var kNext = el('div', 'pilot-kpi');
    if (prog.nextTier) {
      kNext.append(
        el('span', null, T('Nächste Schwelle', 'Next threshold')),
        el('b', null, fmtPct(prog.nextTier.rateBps)),
        el('small', null, T(
          'Ab dem ' + prog.nextTier.minCustomers + '. bestätigten Neukunden (noch ' + prog.customersUntilNextTier + ')',
          'From confirmed customer #' + prog.nextTier.minCustomers + ' (' + prog.customersUntilNextTier + ' to go)'
        ))
      );
    } else {
      kNext.append(
        el('span', null, T('Nächste Schwelle', 'Next threshold')),
        el('b', 'good', T('Höchststufe erreicht', 'Top tier reached')),
        el('small', null, unlockedByPartner
          ? T('20 % für deine eigenen neuen Abschlüsse (Partner-Level)', '20% on your own new deals (partner level)')
          : T('20 % auf alle weiteren neuen Abschlüsse', '20% on all further new deals'))
      );
    }
    kpis.append(kTier, kConf, kNext);
    partnerBox.append(kpis);

    // Option B: Anonymisierter Status für 20-%-Freischaltung über geworbene Partner (keine Sub-Affiliate-Provision, 0 Fremd-PII)
    var pu = prog.partnerUnlock;
    if (pu && pu.enabled) {
      var puBox = el('div', 'pilot-demo');
      var puTop = el('div', 'pilot-demo-top');
      puTop.append(
        el('b', null, T('20-%-Freischaltung über Partner-Level', '20% unlock via partner level')),
        el('span', pu.unlocked ? 'pilot-pill ok' : 'pilot-pill', pu.unlocked
          ? T('Freigeschaltet · 20 % aktiv', 'Unlocked · 20% active')
          : T(pu.qualifiedRecruitedPartners + '/' + pu.minRecruitedQualifiedPartners + ' qualifiziert', pu.qualifiedRecruitedPartners + '/' + pu.minRecruitedQualifiedPartners + ' qualified'))
      );
      puBox.append(puTop);
      puBox.append(el('p', 'pilot-note', pu.unlocked
        ? T(
          'Du hast mindestens ' + pu.minRecruitedQualifiedPartners + ' aktiven Partner gewonnen, der das Level von ' + pu.recruitedPartnerMinConfirmedCustomers + ' bestätigten B2B-Neukunden erreicht hat. Deine eigenen neuen B2B-Abschlüsse starten damit ab sofort bei ' + fmtPct(pu.unlockRateBps) + ' (nie rückwirkend, keine Provision auf Verkäufe anderer Partner).',
          'You referred at least ' + pu.minRecruitedQualifiedPartners + ' active partner who reached ' + pu.recruitedPartnerMinConfirmedCustomers + ' confirmed B2B customers. Your own new B2B deals now earn ' + fmtPct(pu.unlockRateBps) + ' (never retroactive, zero commission on other partners\' sales).'
        )
        : T(
          'Alternative zu 40 eigenen Neukunden: Sobald ' + pu.minRecruitedQualifiedPartners + ' von dir empfohlener und eingeladener Partner selbst ' + pu.recruitedPartnerMinConfirmedCustomers + ' bestätigte zahlende B2B-Neukunden (nach 30 Tagen Prüffrist) erreicht, wird für deine eigenen neuen Abschlüsse die ' + fmtPct(pu.unlockRateBps) + '-Stufe freigeschaltet. Keine Provision auf fremde Verkäufe. Aktuell geworbene Partner: ' + pu.recruitedPartnersTotal + ' (qualifiziert: ' + pu.qualifiedRecruitedPartners + '/' + pu.minRecruitedQualifiedPartners + ').',
          'Alternative to 40 own new customers: once ' + pu.minRecruitedQualifiedPartners + ' invited partner you referred reaches ' + pu.recruitedPartnerMinConfirmedCustomers + ' confirmed paying B2B customers (after the 30-day review), your own new deals unlock the ' + fmtPct(pu.unlockRateBps) + ' tier. Zero commission on other partners\' sales. Currently referred partners: ' + pu.recruitedPartnersTotal + ' (qualified: ' + pu.qualifiedRecruitedPartners + '/' + pu.minRecruitedQualifiedPartners + ').'
        )));
      partnerBox.append(puBox);
    }

    // Währungsgetrennte Salden (vorgemerkt / freigegeben / ausgezahlt)
    partnerBox.append(el('h3', 'pilot-sub', T('Provisionen nach Währung', 'Commissions by currency')));
    if (!balances.length) {
      partnerBox.append(el('p', 'pilot-note', T('Noch keine provisionsfähigen Buchungen vorhanden.', 'No commission bookings yet.')));
    } else {
      var curGrid = el('div', 'pilot-cur-grid');
      balances.forEach(function (b) {
        var card = el('div', 'pilot-cur');
        var ch = el('h3');
        ch.append(el('span', null, b.currency), el('span', 'pilot-pill muted', T('Netto ohne USt.', 'Net excl. VAT')));
        var dl = el('dl');
        dl.append(
          el('dt', null, T('Vorgemerkt (30 Tage)', 'Pending (30 days)')), el('dd', null, fmtMoney(b.pendingMinor, b.currency)),
          el('dt', null, T('Freigegeben (auszahlbar)', 'Approved (payable)')), el('dd', 'good', fmtMoney(b.approvedMinor, b.currency)),
          el('dt', null, T('Ausgezahlt', 'Paid out')), el('dd', null, fmtMoney(b.paidMinor, b.currency))
        );
        card.append(ch, dl);
        curGrid.append(card);
      });
      partnerBox.append(curGrid);
    }

    // Staffeltabelle
    partnerBox.append(el('h3', 'pilot-sub', T('Provisionsstaffel (konfigurierbar)', 'Commission tiers (configurable)')));
    var tierWrap = el('div', 'pilot-tbl-wrap');
    var tierTbl = el('table', 'pilot-tbl');
    var tHead = el('thead'), tHr = el('tr');
    tHr.append(el('th', null, T('Bestätigte Neukunden', 'Confirmed new customers')), el('th', 'num', T('Provisionssatz', 'Rate')), el('th', null, T('Status', 'Status')));
    tHead.append(tHr); tierTbl.append(tHead);
    var tBody = el('tbody');
    (policy.tiers || []).forEach(function (t) {
      var tr = el('tr');
      var range = t.maxCustomers ? (t.minCustomers + '–' + t.maxCustomers) : (T('ab ', 'from ') + t.minCustomers);
      var active = prog.activeTier && prog.activeTier.id === t.id;
      tr.append(
        el('td', null, range),
        el('td', 'num', fmtPct(t.rateBps)),
        el('td', null, active ? T('Aktuell für neue Abschlüsse', 'Current for new deals') : '–')
      );
      tBody.append(tr);
    });
    tierTbl.append(tBody); tierWrap.append(tierTbl); partnerBox.append(tierWrap);

    // Anonymisierte Buchungsliste (keine fremden Kundendaten!)
    partnerBox.append(el('h3', 'pilot-sub', T('Deine Buchungen (anonymisiert)', 'Your bookings (anonymised)')));
    if (!ledger.length) {
      partnerBox.append(el('p', 'pilot-note', T('Sobald ein geworbener B2B-Kunde eine Rechnung bezahlt, erscheint die Buchung hier ohne fremde Kundendaten.', 'Once a referred B2B customer pays an invoice, the booking appears here without exposing customer PII.')));
    } else {
      var lWrap = el('div', 'pilot-tbl-wrap');
      var lTbl = el('table', 'pilot-tbl');
      var lHead = el('thead'), lHr = el('tr');
      [T('Datum', 'Date'), T('Abschluss', 'Deal'), T('Art / Monat', 'Type / Month'), T('Netto-Basis', 'Net base'), T('Satz', 'Rate'), T('Status', 'Status'), T('Provision', 'Commission')].forEach(function (lbl, i) {
        lHr.append(el('th', (i === 3 || i === 4 || i === 6) ? 'num' : null, lbl));
      });
      lHead.append(lHr); lTbl.append(lHead);
      var lBody = el('tbody');
      ledger.forEach(function (e) {
        var tr = el('tr');
        var st = statusLabel(e.status);
        var monthInfo = e.billingMonthIndex ? (entryTypeLabel(e.entryType) + ' · ' + e.billingMonthIndex + '/' + (policy.maxPaidBillingMonths || 3)) : entryTypeLabel(e.entryType);
        var tdSt = el('td'); tdSt.append(el('span', st[1], st[0]));
        tr.append(
          el('td', null, fmtDate(e.createdAt)),
          el('td', null, en ? String(e.dealRef || '').replace(/^Abschluss\b/, 'Deal') : e.dealRef),
          el('td', null, monthInfo),
          el('td', 'num', fmtMoney(e.netMinor, e.currency)),
          el('td', 'num', fmtPct(e.rateBps)),
          tdSt,
          el('td', 'num ' + (e.commissionMinor < 0 ? 'neg' : 'pos'), fmtMoney(e.commissionMinor, e.currency))
        );
        lBody.append(tr);
      });
      lTbl.append(lBody); lWrap.append(lTbl); partnerBox.append(lWrap);
    }

    if (payouts.length) {
      partnerBox.append(el('h3', 'pilot-sub', T('Manuelle Auszahlungen', 'Manual payouts')));
      var poWrap = el('div', 'pilot-tbl-wrap');
      var poTbl = el('table', 'pilot-tbl');
      var poHead = el('thead'), poHr = el('tr');
      [T('Monat', 'Month'), T('Datum', 'Date'), T('Referenz', 'Reference'), T('Buchungen', 'Entries'), T('Betrag', 'Amount')].forEach(function (lbl, i) {
        poHr.append(el('th', i >= 3 ? 'num' : null, lbl));
      });
      poHead.append(poHr); poTbl.append(poHead);
      var poBody = el('tbody');
      payouts.forEach(function (po) {
        var tr = el('tr');
        tr.append(
          el('td', null, po.periodMonth),
          el('td', null, fmtDate(po.paidAt)),
          el('td', null, po.paymentReference),
          el('td', 'num', String(po.entryCount)),
          el('td', 'num pos', fmtMoney(po.totalMinor, po.currency))
        );
        poBody.append(tr);
      });
      poTbl.append(poBody); poWrap.append(poTbl); partnerBox.append(poWrap);
    }

    partnerBox.append(el('p', 'pilot-note', T(
      'Regeln: Auszahlung nur für die ersten 3 tatsächlich bezahlten Monate je Neukunde auf den Nettoerlös ohne Umsatzsteuer, nach 30 Tagen Prüffrist ohne vollständige Erstattung oder Streitfall. Manuelle monatliche Abrechnung, keine automatische Auszahlung.',
      'Rules: Payout only for the first 3 actually paid billing months per new customer on net revenue excl. VAT, after a 30-day review hold with no full refund or dispute. Manual monthly settlement, no automatic payouts.'
    )));
  }

  function renderAdmin(data, token) {
    adminBox.replaceChildren();
    adminBox.hidden = false;
    syncLayoutWidth();

    var partners = data.partners || [], referrals = data.referrals || [], ledger = data.ledger || [], payouts = data.payouts || [], audit = data.auditLog || [];

    var head = el('div', 'pilot-head');
    var hLeft = el('div');
    hLeft.append(el('p', 'pilot-eyebrow', T('Admin-Bereich · B2B-Partnerpilot', 'Admin area · B2B partner pilot')));
    var h2 = el('h2', null, T('Prüfbelege & manuelle Auszahlungen', 'Verification evidence & manual payouts'));
    h2.id = 'gkAdminPartnerTitle';
    hLeft.append(h2);
    head.append(hLeft, el('span', 'pilot-pill ok', T('Admin · Getrennte Rolle', 'Admin · Separate role')));
    adminBox.append(head);

    var msgBox = el('div', 'pilot-msg');
    msgBox.setAttribute('role', 'status');
    msgBox.setAttribute('aria-live', 'polite');
    adminBox.append(msgBox);

    // Tastaturbedienbare Tabs (Prüfbelege | Manuelle Auszahlung | Partner & Buchungen)
    var tabDefs = [
      { id: 'evidence', label: T('Prüfbelege (' + referrals.length + ')', 'Evidence (' + referrals.length + ')') },
      { id: 'payouts', label: T('Manuelle Auszahlung', 'Manual payout') },
      { id: 'partners', label: T('Partner & Buchungen', 'Partners & ledger') },
    ];
    var tabBar = el('div', 'pilot-tabs');
    tabBar.setAttribute('role', 'tablist');
    var panels = {};
    var tabButtons = [];

    function activateTab(id, focusBtn) {
      tabButtons.forEach(function (btn) {
        var on = btn.dataset.tab === id;
        btn.setAttribute('aria-selected', String(on));
        btn.tabIndex = on ? 0 : -1;
        if (on && focusBtn) btn.focus();
      });
      Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== id; });
    }

    tabDefs.forEach(function (td, idx) {
      var btn = el('button', null, td.label);
      btn.type = 'button';
      btn.id = 'gkAdminTab-' + td.id;
      btn.dataset.tab = td.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', 'gkAdminPanel-' + td.id);
      btn.setAttribute('aria-selected', String(idx === 0));
      btn.tabIndex = idx === 0 ? 0 : -1;
      btn.addEventListener('click', function () { activateTab(td.id, false); });
      btn.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft' || ev.key === 'Home' || ev.key === 'End') {
          ev.preventDefault();
          var nextIdx = idx;
          if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % tabDefs.length;
          else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + tabDefs.length) % tabDefs.length;
          else if (ev.key === 'Home') nextIdx = 0;
          else if (ev.key === 'End') nextIdx = tabDefs.length - 1;
          activateTab(tabDefs[nextIdx].id, true);
        }
      });
      tabButtons.push(btn);
      tabBar.append(btn);
      var panel = el('div');
      panel.id = 'gkAdminPanel-' + td.id;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', btn.id);
      panel.hidden = idx !== 0;
      panels[td.id] = panel;
    });
    adminBox.append(tabBar);
    tabDefs.forEach(function (td) { adminBox.append(panels[td.id]); });

    async function reloadAdmin(successMsg) {
      var fresh = await apiCall('whitelabel-partner-admin', token);
      if (fresh.ok) {
        renderAdmin(fresh.data, token);
        if (successMsg) {
          var mb = adminBox.querySelector('.pilot-msg');
          if (mb) { mb.dataset.error = 'false'; mb.textContent = successMsg; }
        }
      }
    }

    // --- Tab 1: Prüfbelege ---
    var pEv = panels.evidence;
    var actRow = el('div', 'pilot-actions');
    var runBtn = el('button', 'btn pri', T('Fällige 30-Tage-Prüffristen bestätigen', 'Confirm due 30-day reviews'));
    runBtn.type = 'button';
    runBtn.id = 'gkRunReviewConfirm';
    runBtn.addEventListener('click', async function () {
      runBtn.disabled = true;
      var res = await apiCall('whitelabel-partner-admin', token, { action: 'run_review_confirmation' });
      if (res.ok) {
        await reloadAdmin(T('Prüflauf abgeschlossen: ' + (res.data.confirmed || 0) + ' Neukunde(n) bestätigt.', 'Review run complete: ' + (res.data.confirmed || 0) + ' customer(s) confirmed.'));
      } else {
        msgBox.dataset.error = 'true';
        msgBox.textContent = T('Prüflauf fehlgeschlagen.', 'Review run failed.');
        runBtn.disabled = false;
      }
    });
    actRow.append(runBtn);
    pEv.append(actRow);

    if (!referrals.length) {
      pEv.append(el('p', 'pilot-note', T('Noch keine Empfehlungsbelege vorhanden.', 'No referral records yet.')));
    } else {
      var rWrap = el('div', 'pilot-tbl-wrap');
      var rTbl = el('table', 'pilot-tbl');
      var rHead = el('thead'), rHr = el('tr');
      [T('Partner', 'Partner'), T('Firma / Abo', 'Company / Sub'), T('Zahlung', 'Payment'), T('Lizenz', 'Licence'), T('Prüffrist bis', 'Review until'), T('Monate', 'Months'), T('Stufe', 'Tier'), T('Status', 'Status')].forEach(function (lbl, i) {
        rHr.append(el('th', (i === 5 || i === 6) ? 'num' : null, lbl));
      });
      rHead.append(rHr); rTbl.append(rHead);
      var rBody = el('tbody');
      referrals.forEach(function (r) {
        var tr = el('tr');
        var tdPay = el('td');
        tdPay.append(el('span', r.paymentConfirmed ? 'pilot-pill ok' : 'pilot-pill muted', r.paymentConfirmed ? T('Bestätigt', 'Confirmed') : T('Offen', 'Pending')));
        var tdLic = el('td');
        tdLic.append(el('span', r.licenseConfirmed ? 'pilot-pill ok' : 'pilot-pill muted', r.licenseConfirmed ? T('Aktiv', 'Active') : T('Offen', 'Pending')));
        var st = statusLabel(r.status);
        var tdSt = el('td'); tdSt.append(el('span', st[1], st[0]));
        tr.append(
          el('td', null, r.partnerCode),
          el('td', null, (r.companyLabel || r.stripeCustomerId) + ' · ' + r.plan + ' (' + r.currency + ')'),
          tdPay,
          tdLic,
          el('td', null, fmtDate(r.reviewEligibleAt)),
          el('td', 'num', String(r.paidMonthsCounted || 0) + '/3'),
          el('td', 'num', r.lockedRateBps ? ('#' + r.confirmedCustomerRank + ' · ' + fmtPct(r.lockedRateBps)) : T('Vorgemerkt', 'Pending')),
          tdSt
        );
        rBody.append(tr);
      });
      rTbl.append(rBody); rWrap.append(rTbl); pEv.append(rWrap);
    }

    // --- Tab 2: Manuelle Auszahlung ---
    var pPay = panels.payouts;
    pPay.append(el('p', 'pilot-note', T(
      'Keine automatischen Überweisungen: Hier erfasst der Admin nach erfolgter Bank-/Wise-Überweisung die monatliche Abrechnung pro Partner und Währung.',
      'No automatic transfers: record manual monthly settlements per partner and currency here after executing the bank/Wise transfer.'
    )));
    var form = el('form');
    form.id = 'gkManualPayoutForm';
    var fGrid = el('div', 'pilot-form-grid');

    var lPartner = el('label', null, T('Partner', 'Partner'));
    var sPartner = el('select'); sPartner.id = 'gkPayoutPartner'; sPartner.required = true;
    partners.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.displayName + ' (' + p.partnerCode + ')';
      sPartner.append(o);
    });
    lPartner.append(sPartner);

    var lCur = el('label', null, T('Währung', 'Currency'));
    var sCur = el('select'); sCur.id = 'gkPayoutCurrency'; sCur.required = true;
    ['EUR', 'GBP', 'CHF', 'USD', 'CAD'].forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; sCur.append(o);
    });
    lCur.append(sCur);

    var lMonth = el('label', null, T('Abrechnungsmonat (JJJJ-MM)', 'Settlement month (YYYY-MM)'));
    var iMonth = el('input'); iMonth.id = 'gkPayoutMonth'; iMonth.type = 'text'; iMonth.required = true;
    iMonth.pattern = '[0-9]{4}-(0[1-9]|1[0-2])';
    iMonth.value = new Date().toISOString().slice(0, 7);
    lMonth.append(iMonth);

    var lRef = el('label', null, T('Zahlungsreferenz (Überweisung)', 'Payment reference (transfer)'));
    var iRef = el('input'); iRef.id = 'gkPayoutRef'; iRef.type = 'text'; iRef.required = true; iRef.minLength = 3; iRef.maxLength = 140;
    iRef.placeholder = 'WISE-2026-12-001';
    lRef.append(iRef);

    var lNote = el('label', 'pilot-span-full', T('Notiz (optional)', 'Note (optional)'));
    var iNote = el('input'); iNote.id = 'gkPayoutNote'; iNote.type = 'text'; iNote.maxLength = 300;
    lNote.append(iNote);

    fGrid.append(lPartner, lCur, lMonth, lRef, lNote);
    form.append(fGrid);

    var preview = el('p', 'pilot-note');
    preview.id = 'gkPayoutPreview';
    function updatePreview() {
      var pid = sPartner.value, cur = sCur.value;
      var p = partners.find(function (x) { return x.id === pid; });
      var b = p && (p.balances || []).find(function (x) { return x.currency === cur; });
      var appr = b ? b.approvedMinor : 0;
      preview.textContent = T('Aktuell freigegebenes Guthaben für ', 'Currently approved balance for ') + (p ? p.partnerCode : '–') + ' (' + cur + '): ' + fmtMoney(appr, cur);
    }
    sPartner.addEventListener('change', updatePreview);
    sCur.addEventListener('change', updatePreview);
    updatePreview();
    form.append(preview);

    var fActs = el('div', 'pilot-actions');
    var paySubmit = el('button', 'btn pri', T('Manuelle Auszahlung erfassen & abrechnen', 'Record & settle manual payout'));
    paySubmit.type = 'submit';
    paySubmit.disabled = partners.length === 0;
    fActs.append(paySubmit);
    form.append(fActs);

    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      paySubmit.disabled = true;
      var res = await apiCall('whitelabel-partner-admin', token, {
        action: 'record_manual_payout',
        partner_id: sPartner.value,
        period_month: iMonth.value.trim(),
        currency: sCur.value,
        payment_reference: iRef.value.trim(),
        note: iNote.value.trim(),
      });
      if (res.ok) {
        await reloadAdmin(T('Manuelle Auszahlung erfasst und abgerechnet.', 'Manual payout recorded and settled.'));
      } else {
        msgBox.dataset.error = 'true';
        msgBox.textContent = res.data && res.data.error === 'no_approved_balance_to_payout'
          ? T('Kein freigegebenes positives Guthaben in dieser Währung vorhanden.', 'No approved positive balance available in this currency.')
          : T('Auszahlung konnte nicht erfasst werden.', 'Could not record payout.');
        paySubmit.disabled = false;
      }
    });
    pPay.append(form);

    if (payouts.length) {
      pPay.append(el('h3', 'pilot-sub', T('Erfasste Auszahlungen', 'Recorded payouts')));
      var apWrap = el('div', 'pilot-tbl-wrap');
      var apTbl = el('table', 'pilot-tbl');
      var apHead = el('thead'), apHr = el('tr');
      [T('Monat', 'Month'), T('Partner', 'Partner'), T('Referenz', 'Reference'), T('Buchungen', 'Entries'), T('Betrag', 'Amount')].forEach(function (lbl, i) {
        apHr.append(el('th', i >= 3 ? 'num' : null, lbl));
      });
      apHead.append(apHr); apTbl.append(apHead);
      var apBody = el('tbody');
      payouts.forEach(function (po) {
        var p = partners.find(function (x) { return x.id === po.partnerId; });
        var tr = el('tr');
        tr.append(
          el('td', null, po.periodMonth),
          el('td', null, p ? p.partnerCode : po.partnerId.slice(0, 8)),
          el('td', null, po.paymentReference),
          el('td', 'num', String(po.entryCount)),
          el('td', 'num pos', fmtMoney(po.totalMinor, po.currency))
        );
        apBody.append(tr);
      });
      apTbl.append(apBody); apWrap.append(apTbl); pPay.append(apWrap);
    }

    // --- Tab 3: Partner & Buchungen ---
    var pPart = panels.partners;
    pPart.append(el('h3', 'pilot-sub', T('Partner einladen (Pilot · optional mit Empfehler für 20-%-Level)', 'Invite partner (pilot · optional referrer for 20% level)')));
    var invForm = el('form');
    invForm.id = 'gkInvitePartnerForm';
    var invGrid = el('div', 'pilot-form-grid');

    var lInvEmail = el('label', null, T('Konto-E-Mail (bestätigt)', 'Confirmed account email'));
    var iInvEmail = el('input'); iInvEmail.id = 'gkInviteEmail'; iInvEmail.type = 'email'; iInvEmail.required = true; iInvEmail.placeholder = 'partner@firma.de';
    lInvEmail.append(iInvEmail);

    var lInvCode = el('label', null, T('Partner-Code', 'Partner code'));
    var iInvCode = el('input'); iInvCode.id = 'gkInviteCode'; iInvCode.type = 'text'; iInvCode.required = true; iInvCode.pattern = '[a-z0-9][a-z0-9_-]{2,31}'; iInvCode.placeholder = 'kanzlei-sued';
    lInvCode.append(iInvCode);

    var lInvName = el('label', null, T('Anzeigename / Firma', 'Display name / company'));
    var iInvName = el('input'); iInvName.id = 'gkInviteName'; iInvName.type = 'text'; iInvName.required = true; iInvName.minLength = 2; iInvName.maxLength = 120; iInvName.placeholder = 'Kanzlei Süd GmbH';
    lInvName.append(iInvName);

    var lInvRef = el('label', null, T('Empfohlen von Partner (optional)', 'Referred by partner (optional)'));
    var sInvRef = el('select'); sInvRef.id = 'gkInviteReferrer';
    var optNone = document.createElement('option'); optNone.value = ''; optNone.textContent = T('Direkte Einladung (kein Empfehler)', 'Direct invite (no referrer)');
    sInvRef.append(optNone);
    partners.filter(function (p) { return p.status === 'active'; }).forEach(function (p) {
      var opt = document.createElement('option'); opt.value = p.id; opt.textContent = p.displayName + ' (' + p.partnerCode + ')'; sInvRef.append(opt);
    });
    lInvRef.append(sInvRef);

    invGrid.append(lInvEmail, lInvCode, lInvName, lInvRef);
    invForm.append(invGrid);
    var invActs = el('div', 'pilot-actions');
    var invBtn = el('button', 'btn pri', T('Partner einladen', 'Invite partner'));
    invBtn.type = 'submit';
    invActs.append(invBtn);
    invForm.append(invActs);
    invForm.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      invBtn.disabled = true;
      var payload = {
        action: 'invite_partner',
        email: iInvEmail.value.trim(),
        partner_code: iInvCode.value.trim().toLowerCase(),
        display_name: iInvName.value.trim(),
      };
      if (sInvRef.value) payload.referred_by_partner_id = sInvRef.value;
      var res = await apiCall('whitelabel-partner-admin', token, payload);
      if (res.ok) {
        await reloadAdmin(T('Partner eingeladen.', 'Partner invited.'));
      } else {
        msgBox.dataset.error = 'true';
        msgBox.textContent = res.data && res.data.error === 'self_partner_referral_not_allowed'
          ? T('Selbst- oder Firmen-Empfehlung zwischen Partnern ist nicht zulässig.', 'Self or same-company partner referral is not allowed.')
          : T('Einladung fehlgeschlagen: ' + ((res.data && res.data.error) || 'Fehler'), 'Invite failed: ' + ((res.data && res.data.error) || 'error'));
        invBtn.disabled = false;
      }
    });
    pPart.append(invForm);

    pPart.append(el('h3', 'pilot-sub', T('Eingeladene Partner', 'Invited partners')));
    if (partners.length) {
      var paWrap = el('div', 'pilot-tbl-wrap');
      var paTbl = el('table', 'pilot-tbl');
      var paHead = el('thead'), paHr = el('tr');
      [T('Partner', 'Partner'), T('Code', 'Code'), T('Geworben von', 'Referred by'), T('Bestätigt', 'Confirmed'), T('Stufe / 20-%-Level', 'Tier / 20% level'), T('Freigegeben', 'Approved'), T('Status', 'Status')].forEach(function (lbl, i) {
        paHr.append(el('th', (i === 3 || i === 4) ? 'num' : null, lbl));
      });
      paHead.append(paHr); paTbl.append(paHead);
      var paBody = el('tbody');
      partners.forEach(function (p) {
        var tr = el('tr');
        var apprText = (p.balances || []).map(function (b) { return fmtMoney(b.approvedMinor, b.currency); }).join(' · ') || '–';
        var tdSel = el('td');
        var sel = el('select', 'pilot-inline-select');
        sel.setAttribute('aria-label', T('Status für ', 'Status for ') + p.partnerCode);
        ['invited', 'active', 'paused', 'revoked'].forEach(function (st) {
          var opt = document.createElement('option'); opt.value = st; opt.textContent = statusLabel(st)[0]; opt.selected = p.status === st; sel.append(opt);
        });
        sel.addEventListener('change', async function () {
          sel.disabled = true;
          var res = await apiCall('whitelabel-partner-admin', token, { action: 'update_partner_status', partner_id: p.id, status: sel.value });
          if (res.ok) await reloadAdmin(T('Partnerstatus aktualisiert.', 'Partner status updated.'));
          else { msgBox.dataset.error = 'true'; msgBox.textContent = T('Statusänderung fehlgeschlagen.', 'Status update failed.'); sel.disabled = false; }
        });
        tdSel.append(sel);
        var tierNote = fmtPct(p.progress.activeTier.rateBps) + (p.progress.activeTier.unlockedByPartnerReferral ? T(' (Partner-Level)', ' (Partner level)') : '');
        tr.append(
          el('td', null, p.displayName + ' (' + p.contactEmail + ')'),
          el('td', null, p.partnerCode),
          el('td', null, p.referredByPartnerCode || '–'),
          el('td', 'num', String(p.confirmedCustomersCount)),
          el('td', 'num', tierNote),
          el('td', null, apprText),
          tdSel
        );
        paBody.append(tr);
      });
      paTbl.append(paBody); paWrap.append(paTbl); pPart.append(paWrap);
    } else {
      pPart.append(el('p', 'pilot-note', T('Noch keine Partner eingeladen.', 'No partners invited yet.')));
    }

    pPart.append(el('h3', 'pilot-sub', T('Provisionsbuch (inkl. Korrekturbuchungen)', 'Commission ledger (incl. adjustments)')));
    if (ledger.length) {
      var alWrap = el('div', 'pilot-tbl-wrap');
      var alTbl = el('table', 'pilot-tbl');
      var alHead = el('thead'), alHr = el('tr');
      [T('Datum', 'Date'), T('Rechnung / Typ', 'Invoice / Type'), T('Netto', 'Net'), T('Satz', 'Rate'), T('Status', 'Status'), T('Betrag', 'Amount')].forEach(function (lbl, i) {
        alHr.append(el('th', (i === 2 || i === 3 || i === 5) ? 'num' : null, lbl));
      });
      alHead.append(alHr); alTbl.append(alHead);
      var alBody = el('tbody');
      ledger.slice(0, 40).forEach(function (e) {
        var tr = el('tr');
        var st = statusLabel(e.status);
        var tdSt = el('td'); tdSt.append(el('span', st[1], st[0]));
        tr.append(
          el('td', null, fmtDate(e.createdAt)),
          el('td', null, (e.stripeInvoiceId || '–') + ' · ' + entryTypeLabel(e.entryType) + (e.billingMonthIndex ? (' (' + e.billingMonthIndex + '/3)') : '')),
          el('td', 'num', fmtMoney(e.netMinor, e.currency)),
          el('td', 'num', fmtPct(e.rateBps)),
          tdSt,
          el('td', 'num ' + (e.commissionMinor < 0 ? 'neg' : 'pos'), fmtMoney(e.commissionMinor, e.currency))
        );
        alBody.append(tr);
      });
      alTbl.append(alBody); alWrap.append(alTbl); pPart.append(alWrap);
    }

    if (audit.length) {
      pPart.append(el('h3', 'pilot-sub', T('Prüfprotokoll (Ablehnungen & Ereignisse)', 'Audit log (rejections & events)')));
      var auWrap = el('div', 'pilot-tbl-wrap');
      var auTbl = el('table', 'pilot-tbl');
      var auHead = el('thead'), auHr = el('tr');
      auHr.append(el('th', null, T('Datum', 'Date')), el('th', null, T('Ereignis', 'Event')), el('th', null, T('Details', 'Details')));
      auHead.append(auHr); auTbl.append(auHead);
      var auBody = el('tbody');
      audit.slice(0, 20).forEach(function (a) {
        var tr = el('tr');
        tr.append(el('td', null, fmtDate(a.createdAt)), el('td', null, a.eventType), el('td', null, JSON.stringify(a.details || {})));
        auBody.append(tr);
      });
      auTbl.append(auBody); auWrap.append(auTbl); pPart.append(auWrap);
    }
  }

  var renderSeq = 0;
  var activeIdentityKey = '';

  async function handleAccountUser(detail) {
    detail = detail || {};
    var user = detail.user, token = detail.token;
    if (detail.lang) en = detail.lang === 'en';
    var curBilling = window.GK_BILLING || billing;
    // Standardmäßig deaktiviert: solange whitelabelPartnerPilotEnabled !== true, keine Anfragen und keine UI.
    if (curBilling.whitelabelPartnerPilotEnabled !== true || !user || !token || !user.email_confirmed_at || user.is_anonymous) {
      renderSeq++;
      activeIdentityKey = '';
      clearAll();
      return;
    }

    var isAdmin = !!(user.app_metadata && user.app_metadata.gk_admin === true);
    var idKey = user.id + '|' + (isAdmin ? 'admin' : 'partner') + '|' + (en ? 'en' : 'de');
    if (idKey === activeIdentityKey) return;
    activeIdentityKey = idKey;
    var seq = ++renderSeq;
    clearAll();

    if (isAdmin) {
      var admRes = await apiCall('whitelabel-partner-admin', token).catch(function () { return { ok: false }; });
      if (seq !== renderSeq) return;
      if (admRes.ok && admRes.data) renderAdmin(admRes.data, token);
      return; // Strenge Rollentrennung: Admin sieht Admin-Bereich, keine Vermischung mit Partner-Mandanten.
    }

    var pRes = await apiCall('whitelabel-partner', token).catch(function () { return { ok: false }; });
    if (seq !== renderSeq) return;
    if (pRes.ok && pRes.data && pRes.data.partner) renderPartner(pRes.data, token);
  }

  window.addEventListener('gk:account-user', function (ev) {
    handleAccountUser(ev && ev.detail);
  });
  if (window.__gkAccountUser) {
    handleAccountUser(window.__gkAccountUser);
  }
})();
