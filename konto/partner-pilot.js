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

  // Erweiterungen (z. B. Abrechnung) hängen sich über window.GKPartnerExt an; ein Fehler dort darf den Partnerbereich nie stören.
  function runExt(kind, box, token) {
    (window.GKPartnerExt || []).forEach(function (x) { try { if (x[kind]) x[kind](box, token, { el: el, T: T, en: en, fmtMoney: fmtMoney, fmtDate: fmtDate, apiCall: apiCall, statusLabel: statusLabel }); } catch (e) {} });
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
    if (p.stage) head.append(el('span', 'pilot-pill', T('Stufe ', 'Tier ') + p.stage));
    if (p.lifetimeCommission) {
      var lifeBadge = el('span', 'pilot-pill ok', T('Lebenslange Provision aktiv', 'Lifetime commission active'));
      lifeBadge.id = 'gkLifetimeBadge';
      head.append(lifeBadge);
    }
    partnerBox.append(head);

    var msgBox = el('div', 'pilot-msg');
    msgBox.setAttribute('role', 'status');
    msgBox.setAttribute('aria-live', 'polite');
    partnerBox.append(msgBox);

    var termsUrl = en ? '/partner-bedingungen/?lang=en' : '/partner-bedingungen/';
    var termsVer = (policy && policy.termsVersion) || '2026-12';
    if (p.status === 'invited' || !p.termsAcceptedAt) {
      var termsWrap = el('div', 'pilot-demo');
      termsWrap.id = 'gkPartnerTermsBox';
      var tIntro = el('p', null, T(
        'Du bist zum B2B-White-Label-Partnerpiloten eingeladen. Bitte lies die vollständigen Bedingungen (Staffel, Option B, 30 Tage Prüffrist, Nettoerlös ohne USt., monatliche Abrechnung) und bestätige sie zur Freischaltung:',
        'You are invited to the B2B White-Label partner pilot. Please review the full terms (tiers, Option B, 30-day review period, net revenue excl. VAT, monthly statement) and confirm to activate:'
      ));
      var tLinkP = el('p', 'pilot-note');
      var tLink = el('a', 'pilot-link', T('Partner-Teilnahmebedingungen (Fassung ' + termsVer + ') öffnen', 'Open Partner Pilot Terms (version ' + termsVer + ')'));
      tLink.id = 'gkPartnerTermsLink';
      tLink.href = termsUrl;
      tLink.target = '_blank';
      tLink.rel = 'noopener';
      tLinkP.append(tLink);

      var tChkLbl = el('label', 'pilot-sim-check');
      var tChk = el('input');
      tChk.type = 'checkbox';
      tChk.id = 'gkPartnerTermsCheck';
      tChkLbl.append(
        tChk,
        el('span', null, T(
          'Ich habe die Partner-Teilnahmebedingungen (Fassung ' + termsVer + ') gelesen, handle als Unternehmer (B2B) und akzeptiere sie verbindlich.',
          'I have read the Partner Pilot Terms (version ' + termsVer + '), act as a business (B2B), and accept them.'
        ))
      );

      var acceptBtn = el('button', 'btn pri', T('Teilnahmebedingungen verbindlich bestätigen', 'Confirm partner terms'));
      acceptBtn.type = 'button';
      acceptBtn.id = 'gkAcceptTermsBtn';
      acceptBtn.disabled = true;
      tChk.addEventListener('change', function () {
        acceptBtn.disabled = !tChk.checked;
      });
      acceptBtn.addEventListener('click', async function () {
        if (!tChk.checked) return;
        acceptBtn.disabled = true;
        var res = await apiCall('whitelabel-partner', token, { action: 'accept_terms', terms_version: termsVer });
        if (res.ok) renderPartner(res.data, token);
        else { msgBox.textContent = T('Bestätigung derzeit nicht möglich.', 'Could not confirm right now.'); msgBox.dataset.error = 'true'; acceptBtn.disabled = false; }
      });
      termsWrap.append(tIntro, tLinkP, tChkLbl, acceptBtn);
      partnerBox.append(termsWrap);
    }

    // Kopierbarer Demo-Link (DE / EN)
    var demo = el('div', 'pilot-demo');
    var demoTop = el('div', 'pilot-demo-top');
    demoTop.append(el('b', null, T('Dein persönlicher Empfehlungslink', 'Your personal referral link')));
    var linkProduct = 'app';
    var prodSeg = el('div', 'pilot-seg');
    prodSeg.setAttribute('role', 'group');
    prodSeg.setAttribute('aria-label', T('Produkt des Links', 'Link product'));
    var btnApp = el('button', null, T('App-Abo', 'App plan')); btnApp.type = 'button'; btnApp.id = 'gkLinkApp';
    var btnWl = el('button', null, 'White-Label'); btnWl.type = 'button'; btnWl.id = 'gkLinkWl';
    var wlAllowed = p.whitelabelAllowed === true;
    if (!wlAllowed) { btnWl.disabled = true; btnWl.title = T('Ab Stufe 3 oder nach Freischaltung', 'From tier 3 or after unlocking'); }
    prodSeg.append(btnApp, btnWl);
    demoTop.append(prodSeg);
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
      btnApp.setAttribute('aria-pressed', String(linkProduct === 'app'));
      btnWl.setAttribute('aria-pressed', String(linkProduct === 'wl'));
      var set = linkProduct === 'wl' ? p.demoLinks : p.appLinks;
      linkInput.value = (set && set[l]) || '';
    }
    btnApp.addEventListener('click', function () { linkProduct = 'app'; updateLink(linkLang); });
    btnWl.addEventListener('click', function () { if (btnWl.disabled) return; linkProduct = 'wl'; updateLink(linkLang); });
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
      'Der App-Link gilt für neue Abos von Geld-Kompass Plus und Max. White-Label-Lizenzen kannst du ab Stufe 3 oder nach Freischaltung empfehlen. Pro Kunde zählt genau eine gültige Empfehlung.',
      'The app link applies to new Money Compass Plus and Max subscriptions. You can refer white-label licences from tier 3 or after unlocking. Exactly one valid referral counts per customer.'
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

    // Interaktiver Provisionsrechner + 12-Monats-SVG-Diagramm (exakte Cent-Rechnung, 3-Monats-Deckel, Staffel/Option B)
    (function renderSimulator() {
      var WL_PRICES = {
        EUR: { professional: 7900, business: 19900 },
        GBP: { professional: 7900, business: 19900 },
        CHF: { professional: 7900, business: 19900 },
        USD: { professional: 8900, business: 21900 },
        CAD: { professional: 11900, business: 29900 },
      };
      var simTiers = (policy.tiers && policy.tiers.length) ? policy.tiers : [
        { minCustomers: 1, maxCustomers: 4, rateBps: 1000 },
        { minCustomers: 5, maxCustomers: 9, rateBps: 1200 },
        { minCustomers: 10, maxCustomers: 19, rateBps: 1500 },
        { minCustomers: 20, maxCustomers: 39, rateBps: 1800 },
        { minCustomers: 40, maxCustomers: null, rateBps: 2000 },
      ];
      var maxPaidMonths = Number(policy.maxPaidBillingMonths) || 3;
      var unlockBps = (pu && Number(pu.unlockRateBps)) || 2000;
      var startCount = Math.max(0, Number(counts.confirmedCustomers) || 0);

      function tierBpsForRank(rank, unlocked20) {
        var found = simTiers[simTiers.length - 1].rateBps;
        for (var i = 0; i < simTiers.length; i++) {
          var t = simTiers[i];
          if (rank >= t.minCustomers && (t.maxCustomers == null || rank <= t.maxCustomers)) {
            found = t.rateBps;
            break;
          }
        }
        return (unlocked20 && unlockBps > found) ? unlockBps : found;
      }

      function runSim(perMonth, netMinor, unlocked20) {
        var rank = startCount;
        var cohorts = [];
        var rows = [];
        var cum = 0;
        for (var m = 1; m <= 12; m++) {
          var cComm = 0;
          var lastBps = simTiers[0].rateBps;
          for (var j = 0; j < perMonth; j++) {
            rank += 1;
            lastBps = tierBpsForRank(rank, unlocked20);
            cComm += Math.floor((netMinor * lastBps + 5000) / 10000);
          }
          cohorts.push({ start: m, count: perMonth, comm: cComm });
          var monthTotal = 0;
          var activeCust = 0;
          for (var k = 0; k < cohorts.length; k++) {
            var age = m - cohorts[k].start + 1;
            if (age >= 1 && age <= maxPaidMonths) {
              monthTotal += cohorts[k].comm;
              activeCust += cohorts[k].count;
            }
          }
          cum += monthTotal;
          rows.push({
            month: m,
            totalConfirmed: rank,
            activePaying: activeCust,
            rateBps: lastBps,
            monthlyMinor: monthTotal,
            cumulativeMinor: cum,
          });
        }
        return { rows: rows, totalMinor: cum, finalMinor: rows[11].monthlyMinor, finalRank: rank, finalBps: rows[11].rateBps };
      }

      partnerBox.append(el('h3', 'pilot-sub', T('Provisionsrechner & 12-Monats-Diagramm', 'Commission simulator & 12-month chart')));
      var sim = el('div', 'pilot-sim');
      sim.id = 'gkPartnerSimulator';

      var grid = el('div', 'pilot-sim-grid');

      // 1) Neue B2B-Firmen pro Monat (Slider 1..15)
      var lCount = el('label');
      var rRow = el('div', 'pilot-range-row');
      rRow.append(el('span', null, T('Neue B2B-Firmen / Monat', 'New B2B companies / month')));
      var valOut = el('span', 'pilot-range-val', '3');
      valOut.id = 'gkSimCountVal';
      rRow.append(valOut);
      var iCount = el('input');
      iCount.id = 'gkSimCount';
      iCount.type = 'range';
      iCount.min = '1';
      iCount.max = '15';
      iCount.step = '1';
      iCount.value = '3';
      iCount.setAttribute('aria-label', T('Neue B2B-Firmen pro Monat', 'New B2B companies per month'));
      lCount.append(rRow, iCount);

      // 2) Tarif-Mix (explizite values!)
      var lPlan = el('label', null, T('Tarif-Mix (White-Label)', 'Plan mix (White-Label)'));
      var sPlan = el('select');
      sPlan.id = 'gkSimPlan';
      [
        ['professional', T('Professional (ab 79 € / Mo.)', 'Professional (from €79 / mo)')],
        ['mix', T('50/50 Mix Professional & Business', '50/50 mix Professional & Business')],
        ['business', T('Business (ab 199 € / Mo.)', 'Business (from €199 / mo)')],
      ].forEach(function (pair) {
        var o = document.createElement('option');
        o.value = pair[0];
        o.textContent = pair[1];
        sPlan.append(o);
      });
      sPlan.value = 'mix';
      lPlan.append(sPlan);

      // 3) Währung (explizite values!)
      var lCur = el('label', null, T('Währung', 'Currency'));
      var sCur = el('select');
      sCur.id = 'gkSimCurrency';
      ['EUR', 'GBP', 'CHF', 'USD', 'CAD'].forEach(function (c) {
        var o = document.createElement('option');
        o.value = c;
        o.textContent = c;
        sCur.append(o);
      });
      sCur.value = (balances[0] && WL_PRICES[balances[0].currency]) ? balances[0].currency : 'EUR';
      lCur.append(sCur);

      grid.append(lCount, lPlan, lCur);
      sim.append(grid);

      // 4) Option-B-Schalter (20-%-Partner-Level)
      var lUnlock = el('label', 'pilot-sim-check');
      var cbUnlock = el('input');
      cbUnlock.type = 'checkbox';
      cbUnlock.id = 'gkSimUnlock20';
      cbUnlock.checked = !!(pu && pu.unlocked);
      lUnlock.append(cbUnlock, el('span', null, T(
        '20-%-Partner-Level aktivieren (ab 1 geworbenem Partner mit 5 bestätigten B2B-Neukunden — für eigene neue Abschlüsse)',
        'Enable 20% partner level (from 1 referred partner with 5 confirmed B2B customers — for your own new deals)'
      )));
      sim.append(lUnlock);

      // 3 kompakte Ergebnis-KPIs
      var simKpis = el('div', 'pilot-kpis');
      var sk1 = el('div', 'pilot-kpi'), sk1Val = el('b', 'good'), sk1Sub = el('small');
      sk1.append(el('span', null, T('Monat 12 (Modell / Monat)', 'Month 12 (model / month)')), sk1Val, sk1Sub);
      var sk2 = el('div', 'pilot-kpi'), sk2Val = el('b', 'gold'), sk2Sub = el('small');
      sk2.append(el('span', null, T('12-Monats-Summe (Modell)', '12-month total (model)')), sk2Val, sk2Sub);
      var sk3 = el('div', 'pilot-kpi'), sk3Val = el('b'), sk3Sub = el('small');
      sk3.append(el('span', null, T('Stufe nach 12 Monaten', 'Tier after 12 months')), sk3Val, sk3Sub);
      simKpis.append(sk1, sk2, sk3);
      sim.append(simKpis);

      // Interaktives SVG-Balkendiagramm (12 Monate, klick- & tastaturbedienbar)
      var chartBox = el('div', 'pilot-chart-box');
      var detailRow = el('div', 'pilot-chart-detail');
      detailRow.id = 'gkSimDetail';
      detailRow.setAttribute('aria-live', 'polite');
      chartBox.append(detailRow);

      var SVG_NS = 'http://www.w3.org/2000/svg';
      function svgEl(tag, attrs, text) {
        var n = document.createElementNS(SVG_NS, tag);
        if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
        if (text != null) n.textContent = String(text);
        return n;
      }
      var svg = svgEl('svg', { viewBox: '0 0 640 232', class: 'pilot-chart-svg', role: 'img', 'aria-label': T('Interaktives 12-Monats-Provisionsdiagramm', 'Interactive 12-month commission chart') });
      svg.id = 'gkSimChart';
      chartBox.append(svg);
      sim.append(chartBox);

      sim.append(el('p', 'pilot-note', T(
        'Unverbindliche Modellrechnung ab deinem aktuellen Stand (' + startCount + ' bestätigte Neukunden) auf Basis von B2B-Nettoerlösen ohne Umsatzsteuer (z. B. Reverse Charge) für jeweils die ersten ' + maxPaidMonths + ' bezahlten Abrechnungsmonate je Neukunde nach 30 Tagen Prüffrist ohne Stornos oder Erstattungen. Kein Einkommensversprechen.',
        'Non-binding model starting from your current count (' + startCount + ' confirmed customers) based on B2B net revenue excl. VAT for the first ' + maxPaidMonths + ' paid billing months per new customer after the 30-day review hold, excluding refunds or disputes. No income guarantee.'
      )));
      partnerBox.append(sim);

      var activeMonth = 12;
      var lastResult = null;
      var barNodes = [];

      function fmtCompactMoney(minor, cur) {
        try {
          return new Intl.NumberFormat(en ? 'en-GB' : 'de-DE', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format((Number(minor) || 0) / 100);
        } catch (e) { return Math.round((Number(minor) || 0) / 100) + ' ' + cur; }
      }

      function updateDetail(cur) {
        if (!lastResult) return;
        var row = lastResult.rows[activeMonth - 1] || lastResult.rows[11];
        detailRow.replaceChildren(
          el('span', null, T(
            'Monat ' + row.month + ' · ' + row.activePaying + ' aktive 3-Monats-Kunden · Stufe neuer Abschlüsse: ' + fmtPct(row.rateBps),
            'Month ' + row.month + ' · ' + row.activePaying + ' active 3-month customers · New-deal tier: ' + fmtPct(row.rateBps)
          )),
          el('b', null, fmtMoney(row.monthlyMinor, cur) + T(' / Monat', ' / month'))
        );
        barNodes.forEach(function (bn, i) {
          var on = (i + 1) === activeMonth;
          bn.classList.toggle('is-active', on);
          bn.setAttribute('aria-pressed', String(on));
        });
      }

      function paintSim() {
        var perMonth = Math.max(1, Math.min(15, parseInt(iCount.value, 10) || 3));
        var cur = WL_PRICES[sCur.value] ? sCur.value : 'EUR';
        var plan = sPlan.value;
        var pSet = WL_PRICES[cur];
        var netMinor = plan === 'business' ? pSet.business : (plan === 'professional' ? pSet.professional : Math.round((pSet.professional + pSet.business) / 2));
        var unlocked20 = !!cbUnlock.checked;

        valOut.textContent = String(perMonth);
        var res = runSim(perMonth, netMinor, unlocked20);
        lastResult = res;

        sk1Val.textContent = fmtMoney(res.finalMinor, cur);
        sk1Sub.textContent = T(res.rows[11].activePaying + ' aktive Kunden (3-Monats-Fenster)', res.rows[11].activePaying + ' active customers (3-month window)');
        sk2Val.textContent = fmtMoney(res.totalMinor, cur);
        sk2Sub.textContent = T('+' + (perMonth * 12) + ' neue B2B-Firmen in 12 Monaten', '+' + (perMonth * 12) + ' new B2B companies in 12 months');
        sk3Val.textContent = fmtPct(res.finalBps);
        sk3Sub.textContent = unlocked20
          ? T('20 % über Partner-Level aktiv', '20% active via partner level')
          : T('Gesamt: ' + res.finalRank + ' bestätigte Neukunden', 'Total: ' + res.finalRank + ' confirmed customers');

        // SVG neu zeichnen (links Platz für Y-Achse, unten Platz für X-Achse, oben Platz für Wert)
        svg.replaceChildren();
        barNodes = [];
        var padL = 74, padR = 14, padT = 22, padB = 30;
        var chartW = 640 - padL - padR;
        var chartH = 232 - padT - padB;
        var maxVal = Math.max.apply(null, res.rows.map(function (r) { return r.monthlyMinor; }).concat([100]));

        // 4 horizontale Rasterlinien + Y-Achsen-Beschriftung
        for (var g = 0; g <= 3; g++) {
          var frac = g / 3;
          var y = Math.round(padT + chartH - frac * chartH) + 0.5;
          var tickMinor = Math.round(maxVal * frac);
          svg.appendChild(svgEl('line', { x1: padL, y1: y, x2: 640 - padR, y2: y, class: 'pilot-chart-grid' }));
          svg.appendChild(svgEl('text', { x: padL - 8, y: y + 4, 'text-anchor': 'end', class: 'pilot-chart-axis' }, fmtCompactMoney(tickMinor, cur)));
        }

        var slotW = chartW / 12;
        var barW = Math.max(16, Math.floor(slotW * 0.64));
        res.rows.forEach(function (row, idx) {
          var h = Math.max(4, Math.round((row.monthlyMinor / maxVal) * chartH));
          var x = Math.round(padL + idx * slotW + (slotW - barW) / 2);
          var y = Math.round(padT + chartH - h);
          var rect = svgEl('rect', {
            x: x,
            y: y,
            width: barW,
            height: h,
            rx: 4,
            class: 'pilot-chart-bar' + ((idx + 1) === activeMonth ? ' is-active' : ''),
            tabindex: '0',
            role: 'button',
            'aria-pressed': String((idx + 1) === activeMonth),
            'aria-label': T(
              'Monat ' + row.month + ': ' + fmtMoney(row.monthlyMinor, cur) + ' bei ' + fmtPct(row.rateBps),
              'Month ' + row.month + ': ' + fmtMoney(row.monthlyMinor, cur) + ' at ' + fmtPct(row.rateBps)
            ),
          });
          rect.addEventListener('mouseenter', function () { activeMonth = idx + 1; updateDetail(cur); });
          rect.addEventListener('click', function () { activeMonth = idx + 1; updateDetail(cur); });
          rect.addEventListener('focus', function () { activeMonth = idx + 1; updateDetail(cur); });
          rect.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft' || ev.key === 'Home' || ev.key === 'End') {
              ev.preventDefault();
              var next = idx;
              if (ev.key === 'ArrowRight') next = Math.min(11, idx + 1);
              else if (ev.key === 'ArrowLeft') next = Math.max(0, idx - 1);
              else if (ev.key === 'Home') next = 0;
              else if (ev.key === 'End') next = 11;
              activeMonth = next + 1;
              updateDetail(cur);
              if (barNodes[next]) barNodes[next].focus();
            }
          });
          svg.appendChild(rect);
          barNodes.push(rect);

          // X-Achse: M1..M12
          svg.appendChild(svgEl('text', { x: x + barW / 2, y: padT + chartH + 18, 'text-anchor': 'middle', class: 'pilot-chart-axis' }, 'M' + row.month));
          // Spitzenwert über Monat 3, 6, 9, 12 (übersichtlich ohne Kollision)
          if (row.month === 3 || row.month === 6 || row.month === 9 || row.month === 12) {
            svg.appendChild(svgEl('text', { x: x + barW / 2, y: Math.max(13, y - 6), 'text-anchor': 'middle', class: 'pilot-chart-bar-val' }, fmtCompactMoney(row.monthlyMinor, cur)));
          }
        });

        updateDetail(cur);
      }

      iCount.addEventListener('input', paintSim);
      sPlan.addEventListener('change', paintSim);
      sCur.addEventListener('change', paintSim);
      cbUnlock.addEventListener('change', paintSim);
      paintSim();
    })();

    // Empfehlungen im Überblick: Stand, Laufzeit und verdiente Provision je Abschluss (ohne fremde Kundendaten).
    var deals = data.deals || [];
    partnerBox.append(el('h3', 'pilot-sub', T('Deine Empfehlungen', 'Your referrals')));
    if (!deals.length) {
      partnerBox.append(el('p', 'pilot-note', T('Sobald ein Unternehmen über deinen Link bestellt, erscheint es hier mit seinem Stand.', 'As soon as a company orders through your link, it appears here with its status.')));
    } else {
      var dWrap = el('div', 'pilot-tbl-wrap');
      dWrap.id = 'gkPartnerDeals';
      var dTbl = el('table', 'pilot-tbl');
      var dHead = el('thead'), dHr = el('tr');
      [T('Abschluss', 'Deal'), T('Tarif', 'Plan'), T('Laufzeit', 'Term'), T('Stand', 'Status'), T('Vorgemerkt', 'Pending'), T('Freigegeben', 'Approved'), T('Ausgezahlt', 'Paid out')].forEach(function (lbl, i) {
        dHr.append(el('th', i >= 4 ? 'num' : null, lbl));
      });
      dHead.append(dHr); dTbl.append(dHead);
      var dBody = el('tbody');
      deals.forEach(function (d) {
        var tr = el('tr'), dst = statusLabel(d.status), tdS = el('td');
        tdS.append(el('span', dst[1], dst[0]));
        tr.append(
          el('td', null, en ? String(d.dealRef || '').replace(/^Abschluss\b/, 'Deal') : d.dealRef),
          el('td', null, d.plan === 'business' ? 'Business' : 'Professional'),
          el('td', null, d.interval === 'year' ? T('Jahr', 'Annual') : T('Monat', 'Monthly')),
          tdS,
          el('td', 'num', fmtMoney(d.pendingMinor, d.currency)),
          el('td', 'num', fmtMoney(d.approvedMinor, d.currency)),
          el('td', 'num', fmtMoney(d.paidMinor, d.currency))
        );
        dBody.append(tr);
      });
      dTbl.append(dBody); dWrap.append(dTbl); partnerBox.append(dWrap);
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
        var capMonth = (policy.maxPaidPayments && policy.maxPaidPayments.month) || policy.maxPaidBillingMonths || 3;
        var monthInfo = entryTypeLabel(e.entryType);
        if (e.billingMonthIndex) {
          if (e.lifetime) monthInfo += ' · ' + T('Zahlung ', 'Payment ') + e.billingMonthIndex + T(' (lebenslang)', ' (lifetime)');
          else if (e.billingInterval === 'year') monthInfo += ' · ' + T('Jahreszahlung ', 'Annual payment ') + e.billingMonthIndex;
          else monthInfo += ' · ' + e.billingMonthIndex + '/' + capMonth;
        }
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

    var footNote = el('p', 'pilot-note');
    footNote.append(
      document.createTextNode(T(
        'Regeln: Monatsabo die ersten 3 bezahlten Monate je Neukunde, Jahresabo die erste Jahresrechnung, Pakete, Arbeitsbuch und Report einmalig; jeweils auf den Nettoerlös ohne Umsatzsteuer, nach 30 Tagen Prüffrist ohne vollständige Erstattung oder Streitfall. Monatliche Abrechnung ab 25 je Währung. ',
        'Rules: monthly plan the first 3 paid months per new customer, annual plan the first annual invoice, packages, Workbook and Report once; each on net revenue excl. VAT, after a 30-day review hold with no full refund or dispute. Monthly statement from 25 per currency. '
      ))
    );
    var capY = (policy.maxPaidPayments && policy.maxPaidPayments.year) || 1;
    footNote.append(document.createTextNode(T(
      ' Jahresabo: Provision auf die ' + (capY === 1 ? 'erste bezahlte Jahresrechnung' : 'ersten ' + capY + ' bezahlten Jahresrechnungen') + ' (Nettoerlös ohne USt.).' + (p.lifetimeCommission ? ' Für dich gilt zusätzlich: Provision an jeder bezahlten Rechnung, solange der Kunde zahlt; Erstattungen und Streitfälle werden zurückgebucht.' : '') + ' ',
      ' Annual plans: commission on the first ' + (capY === 1 ? 'paid annual invoice' : capY + ' paid annual invoices') + ' (net revenue excl. VAT).' + (p.lifetimeCommission ? ' For you, commission also applies to every paid invoice for as long as the customer keeps paying; refunds and disputes are reversed.' : '') + ' '
    )));
    if (p.termsAcceptedAt) {
      footNote.append(document.createTextNode(T('Teilnahmebedingungen bestätigt am ' + fmtDate(p.termsAcceptedAt) + ' · ', 'Terms accepted on ' + fmtDate(p.termsAcceptedAt) + ' · ')));
    }
    var footLink = el('a', 'pilot-link', T('Partner-Teilnahmebedingungen', 'Partner Pilot Terms'));
    footLink.href = termsUrl;
    footLink.target = '_blank';
    footLink.rel = 'noopener';
    footNote.append(footLink);
    partnerBox.append(footNote);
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
    var autoInfo = data.automation || { dailyReviewCron: '15 3 * * *', lastRunAt: null, lastConfirmedCount: 0 };
    var cronBanner = el('div', 'pilot-demo');
    cronBanner.id = 'gkCronStatusBanner';
    var cronTop = el('div', 'pilot-demo-top');
    cronTop.append(
      el('b', null, T('Automatischer 30-Tage-Prüflauf (pg_cron)', 'Automatic 30-day review run (pg_cron)')),
      el('span', 'pilot-pill ok', T('Aktiv · täglich 03:15 UTC', 'Active · daily 03:15 UTC'))
    );
    cronBanner.append(cronTop);
    cronBanner.append(el('p', 'pilot-note', autoInfo.lastRunAt
      ? T('Letzter automatischer Lauf: ' + fmtDate(autoInfo.lastRunAt) + ' (' + (autoInfo.lastConfirmedCount || 0) + ' Neukunde(n) bestätigt). Du kannst fällige Prüfungen jederzeit zusätzlich manuell auslösen.', 'Last automatic run: ' + fmtDate(autoInfo.lastRunAt) + ' (' + (autoInfo.lastConfirmedCount || 0) + ' customer(s) confirmed). You can also trigger due checks manually at any time.')
      : T('Läuft automatisch täglich um 03:15 UTC nur auf Live-Daten (ohne Testkäufe). Du kannst fällige Prüfungen jederzeit zusätzlich manuell auslösen.', 'Runs automatically every day at 03:15 UTC on live data only (excludes test purchases). You can also trigger due checks manually at any time.')));
    pEv.append(cronBanner);

    // Webhook-, Outbox- und Partner-Audit-Gesundheitskarte (24h)
    {
      var rawHealth = data.health;
      var healthAvailable = rawHealth && ['pendingWebhooks', 'webhooksTotal', 'webhooksProcessed', 'partnerAuditAlerts', 'pendingOutboxEmails', 'missingPaidLicenses'].every(function (key) { return Number.isInteger(rawHealth[key]) && rawHealth[key] >= 0; })
        && ['cronStale', 'healthSchedulerConfigured', 'healthSchedulerStale'].every(function (key) { return typeof rawHealth[key] === 'boolean'; });
      var h = healthAvailable ? rawHealth : Object.assign({}, rawHealth, { status: 'unavailable' });
      var healthCount = function (key) { return healthAvailable ? String(h[key]) : '—'; };
      var hBox = el('div', 'pilot-demo');
      hBox.id = 'gkHealthMonitorBox';
      var hTop = el('div', 'pilot-demo-top');
      var hPillCls = !['ok', 'warning'].includes(h.status) ? 'pilot-pill bad' : (h.status === 'warning' ? 'pilot-pill' : 'pilot-pill ok');
      var hPillTxt = !['ok', 'warning'].includes(h.status)
        ? T('Warnung · Prüfung nötig', 'Alert · Action needed')
        : (h.status === 'warning' ? T('Hinweis · Audit-Einträge', 'Notice · Audit entries') : T('Gesund · 0 Fehler', 'Healthy · 0 issues'));
      hTop.append(
        el('b', null, T('Webhook- & Partner-Monitoring (' + (h.windowHours || 24) + 'h)', 'Webhook & partner monitoring (' + (h.windowHours || 24) + 'h)')),
        el('span', hPillCls, hPillTxt)
      );
      hBox.append(hTop);
      var hKpis = el('div', 'pilot-kpis');
      var hk1 = el('div', 'pilot-kpi');
      hk1.append(
        el('span', null, T('Offene Stripe-Webhooks (>5 Min.)', 'Stuck Stripe webhooks (>5 min)')),
        el('b', !healthAvailable ? 'muted' : h.pendingWebhooks > 0 ? 'bad' : 'good', healthCount('pendingWebhooks')),
        el('small', null, T('24h verarbeitet: ', '24h processed: ') + healthCount('webhooksProcessed') + '/' + healthCount('webhooksTotal'))
      );
      var hk2 = el('div', 'pilot-kpi');
      hk2.append(
        el('span', null, T('Partner-Audit-Hinweise (24h)', 'Partner audit alerts (24h)')),
        el('b', !healthAvailable ? 'muted' : h.partnerAuditAlerts > 0 ? 'gold' : 'good', healthCount('partnerAuditAlerts')),
        el('small', null, T('Ablehnungen, Chargebacks, Mail-Fehler', 'Rejections, chargebacks, mail errors'))
      );
      var hk3 = el('div', 'pilot-kpi');
      hk3.append(
        el('span', null, T('Offene E-Mail-Outbox (>15 Min.)', 'Pending email outbox (>15 min)')),
        el('b', !healthAvailable ? 'muted' : h.pendingOutboxEmails > 0 ? 'bad' : 'good', healthCount('pendingOutboxEmails')),
        el('small', null, !healthAvailable ? T('Prüfstatus unbekannt', 'Check status unknown') : h.cronStale ? T('Cron-Prüflauf überfällig (>30h)', 'Cron review overdue (>30h)') : T('Cron-Prüflauf im Takt', 'Cron review on schedule'))
      );
      var hk4 = el('div', 'pilot-kpi');
      hk4.append(
        el('span', null, T('Bezahlte Käufe ohne Lizenz (>5 Min.)', 'Paid purchases without a license (>5 min)')),
        el('b', !healthAvailable ? 'muted' : h.missingPaidLicenses > 0 ? 'bad' : 'good', healthCount('missingPaidLicenses')),
        el('small', null, T('Auch Gastkäufe vor der Kontoerstellung', 'Includes guest purchases before account creation'))
      );
      hKpis.append(hk1, hk2, hk3, hk4);
      if (h.status === 'unavailable') hBox.append(el('p', 'pilot-note', T('Überwachung nicht verfügbar. Prüfung erforderlich.', 'Monitoring unavailable. Check required.')));
      if (h.healthSchedulerStale === true) hBox.append(el('p', 'pilot-note', T('Automatische Kaufprüfung ausgeblieben (>15 Min.).', 'Automatic purchase check overdue (>15 min).')));
      if (h.healthSchedulerConfigured === false) hBox.append(el('p', 'pilot-note', T('Automatische Kaufprüfung noch nicht eingerichtet.', 'Automatic purchase checks are not configured yet.')));
      hBox.append(hKpis);
      if (Array.isArray(h.stuckWebhooks) && h.stuckWebhooks.length) {
        hBox.append(el('p', 'pilot-note', T('Hängende Webhooks: ', 'Stuck webhooks: ') + h.stuckWebhooks.map(function (w) { return w.type + ' (' + w.id + ')'; }).join(', ')));
      }
      if (Array.isArray(h.recentAuditAlerts) && h.recentAuditAlerts.length) {
        hBox.append(el('p', 'pilot-note', T('Letzte Audit-Hinweise: ', 'Recent audit alerts: ') + h.recentAuditAlerts.map(function (a) { return a.eventType + ' (' + fmtDate(a.createdAt) + ')'; }).join(', ')));
      }
      pEv.append(hBox);
    }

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

    // CSV-Export für Monatsabrechnung & Buchhaltung (UTF-8 BOM, RFC 4180 + OWASP-Formelschutz)
    (function renderCsvExport() {
      function csvCell(val, numeric) {
        if (val === null || val === undefined) return '';
        var s = String(val);
        if (!numeric && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
        if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
      }
      function toDec(minor) { return (Math.trunc(Number(minor) || 0) / 100).toFixed(2); }
      function downloadCsv(filename, csvText) {
        var blob = new Blob(['\uFEFF' + csvText], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      }

      var expBox = el('div', 'pilot-demo');
      expBox.id = 'gkAdminCsvBox';
      expBox.append(el('b', null, T('CSV-Export für Monatsabrechnung & Buchhaltung', 'CSV export for monthly settlement & accounting')));
      expBox.append(el('p', 'pilot-note', T(
        'Exportiert Buchungen oder erfasste Auszahlungen als UTF-8-CSV (Excel/Numbers/Wise/Buchhaltung) gefiltert nach Monat und Währung.',
        'Exports ledger entries or recorded payouts as UTF-8 CSV (Excel/Numbers/Wise/accounting) filtered by month and currency.'
      )));

      var expGrid = el('div', 'pilot-form-grid');
      var lCsvMonth = el('label', null, T('Monat filtern', 'Filter month'));
      var sCsvMonth = el('select'); sCsvMonth.id = 'gkCsvMonth';
      var optAllM = document.createElement('option'); optAllM.value = ''; optAllM.textContent = T('Alle Monate', 'All months');
      sCsvMonth.append(optAllM);
      var monthsSet = {};
      monthsSet[new Date().toISOString().slice(0, 7)] = true;
      ledger.forEach(function (e) { if (e.createdAt) monthsSet[String(e.createdAt).slice(0, 7)] = true; });
      payouts.forEach(function (po) { if (po.periodMonth) monthsSet[String(po.periodMonth)] = true; });
      Object.keys(monthsSet).sort().reverse().forEach(function (ym) {
        var o = document.createElement('option'); o.value = ym; o.textContent = ym; sCsvMonth.append(o);
      });
      lCsvMonth.append(sCsvMonth);

      var lCsvCur = el('label', null, T('Währung filtern', 'Filter currency'));
      var sCsvCur = el('select'); sCsvCur.id = 'gkCsvCurrency';
      var optAllC = document.createElement('option'); optAllC.value = 'ALL'; optAllC.textContent = T('Alle Währungen', 'All currencies');
      sCsvCur.append(optAllC);
      ['EUR', 'GBP', 'CHF', 'USD', 'CAD'].forEach(function (c) {
        var o = document.createElement('option'); o.value = c; o.textContent = c; sCsvCur.append(o);
      });
      lCsvCur.append(sCsvCur);
      expGrid.append(lCsvMonth, lCsvCur);
      expBox.append(expGrid);

      var byP = {};
      partners.forEach(function (p) { byP[p.id] = p; });

      var expActs = el('div', 'pilot-actions');
      var btnLedgerCsv = el('button', 'btn sec', T('Buchungen als CSV exportieren', 'Export ledger CSV'));
      btnLedgerCsv.type = 'button';
      btnLedgerCsv.id = 'gkExportLedgerCsv';
      btnLedgerCsv.addEventListener('click', function () {
        var mf = sCsvMonth.value, cf = sCsvCur.value;
        var rows = [[
          'date_utc', 'period_month', 'partner_code', 'partner_name', 'partner_email',
          'entry_type', 'billing_month', 'stripe_invoice_id', 'currency',
          'net_amount', 'net_minor', 'rate_percent', 'commission_amount', 'commission_minor',
          'status', 'payout_id', 'note',
        ].join(',')];
        var count = 0;
        ledger.forEach(function (e) {
          var ym = String(e.createdAt || '').slice(0, 7);
          var cur = String(e.currency || '').toUpperCase();
          if (mf && ym !== mf) return;
          if (cf !== 'ALL' && cur !== cf) return;
          var p = byP[e.partnerId];
          count++;
          rows.push([
            csvCell(e.createdAt || ''),
            csvCell(ym),
            csvCell(p ? p.partnerCode : ''),
            csvCell(p ? p.displayName : ''),
            csvCell(p ? p.contactEmail : ''),
            csvCell(e.entryType || ''),
            csvCell(e.billingMonthIndex == null ? '' : e.billingMonthIndex, true),
            csvCell(e.stripeInvoiceId || ''),
            csvCell(cur),
            csvCell(toDec(e.netMinor), true),
            csvCell(Math.trunc(Number(e.netMinor) || 0), true),
            csvCell(((Number(e.rateBps) || 0) / 100).toFixed(2), true),
            csvCell(toDec(e.commissionMinor), true),
            csvCell(Math.trunc(Number(e.commissionMinor) || 0), true),
            csvCell(e.status || ''),
            csvCell(e.payoutId || ''),
            csvCell(e.note || ''),
          ].join(','));
        });
        var tag = (mf || 'alle') + '-' + (cf === 'ALL' ? 'alle' : cf);
        downloadCsv('partner-buchungen-' + tag + '.csv', rows.join('\r\n') + '\r\n');
        msgBox.dataset.error = 'false';
        msgBox.textContent = T('Buchungs-CSV exportiert (' + count + ' Zeilen).', 'Ledger CSV exported (' + count + ' rows).');
      });

      var btnPayoutsCsv = el('button', 'btn sec', T('Auszahlungen als CSV exportieren', 'Export payouts CSV'));
      btnPayoutsCsv.type = 'button';
      btnPayoutsCsv.id = 'gkExportPayoutsCsv';
      btnPayoutsCsv.addEventListener('click', function () {
        var mf = sCsvMonth.value, cf = sCsvCur.value;
        var rows = [[
          'period_month', 'paid_at_utc', 'partner_code', 'partner_name', 'partner_email',
          'currency', 'entry_count', 'total_amount', 'total_minor', 'payment_reference', 'note',
        ].join(',')];
        var count = 0;
        payouts.forEach(function (po) {
          var ym = String(po.periodMonth || '');
          var cur = String(po.currency || '').toUpperCase();
          if (mf && ym !== mf) return;
          if (cf !== 'ALL' && cur !== cf) return;
          var p = byP[po.partnerId];
          count++;
          rows.push([
            csvCell(ym),
            csvCell(po.paidAt || ''),
            csvCell(p ? p.partnerCode : ''),
            csvCell(p ? p.displayName : ''),
            csvCell(p ? p.contactEmail : ''),
            csvCell(cur),
            csvCell(Math.trunc(Number(po.entryCount) || 0), true),
            csvCell(toDec(po.totalMinor), true),
            csvCell(Math.trunc(Number(po.totalMinor) || 0), true),
            csvCell(po.paymentReference || ''),
            csvCell(po.note || ''),
          ].join(','));
        });
        var tag = (mf || 'alle') + '-' + (cf === 'ALL' ? 'alle' : cf);
        downloadCsv('partner-auszahlungen-' + tag + '.csv', rows.join('\r\n') + '\r\n');
        msgBox.dataset.error = 'false';
        msgBox.textContent = T('Auszahlungs-CSV exportiert (' + count + ' Zeilen).', 'Payouts CSV exported (' + count + ' rows).');
      });

      expActs.append(btnLedgerCsv, btnPayoutsCsv);
      expBox.append(expActs);
      pPay.append(expBox);
    })();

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

    var lInvLang = el('label', null, T('E-Mail-Sprache', 'Invite email language'));
    var sInvLang = el('select'); sInvLang.id = 'gkInviteLang';
    [['de', 'Deutsch (DE)'], ['en', 'English (EN)']].forEach(function (pair) {
      var opt = document.createElement('option'); opt.value = pair[0]; opt.textContent = pair[1]; opt.selected = pair[0] === (en ? 'en' : 'de'); sInvLang.append(opt);
    });
    lInvLang.append(sInvLang);

    invGrid.append(lInvEmail, lInvCode, lInvName, lInvRef, lInvLang);
    invForm.append(invGrid);

    var lSendMail = el('label', 'pilot-sim-check');
    var cSendMail = el('input');
    cSendMail.type = 'checkbox';
    cSendMail.id = 'gkInviteSendMail';
    cSendMail.checked = true;
    lSendMail.append(cSendMail, el('span', null, T(
      'Einladungs-E-Mail mit Konto-, Demo- und Teilnahmebedingungen-Link direkt über Brevo senden',
      'Send invitation email with account, demo, and terms links directly via Brevo'
    )));
    invForm.append(lSendMail);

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
        lang: sInvLang.value,
        send_email: cSendMail.checked,
      };
      if (sInvRef.value) payload.referred_by_partner_id = sInvRef.value;
      var res = await apiCall('whitelabel-partner-admin', token, payload);
      if (res.ok) {
        var mailInfo = !cSendMail.checked
          ? T('Partner eingeladen (ohne E-Mail-Versand).', 'Partner invited (without sending email).')
          : (res.data && res.data.emailSent
            ? T('Partner eingeladen und Einladungs-E-Mail erfolgreich gesendet.', 'Partner invited and invitation email sent.')
            : T('Partner eingeladen, E-Mail-Versand fehlgeschlagen (' + ((res.data && res.data.emailError) || 'Provider') + ').', 'Partner invited, email delivery failed (' + ((res.data && res.data.emailError) || 'provider') + ').'));
        await reloadAdmin(mailInfo);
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
      [T('Partner', 'Partner'), T('Code', 'Code'), T('Geworben von', 'Referred by'), T('Bedingungen', 'Terms'), T('Bestätigt', 'Confirmed'), T('Stufe / 20-%-Level', 'Tier / 20% level'), T('Freigegeben', 'Approved'), T('Lebenslang', 'Lifetime'), T('White-Label', 'White-Label'), T('Status', 'Status')].forEach(function (lbl, i) {
        paHr.append(el('th', (i === 4 || i === 5) ? 'num' : null, lbl));
      });
      paHead.append(paHr); paTbl.append(paHead);
      var paBody = el('tbody');
      partners.forEach(function (p) {
        var tr = el('tr');
        var apprText = (p.balances || []).map(function (b) { return fmtMoney(b.approvedMinor, b.currency); }).join(' · ') || '–';
        var tdTerms = el('td');
        tdTerms.append(p.termsAcceptedAt
          ? el('span', 'pilot-pill ok', fmtDate(p.termsAcceptedAt))
          : el('span', 'pilot-pill muted', T('Offen', 'Pending')));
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
        // Lebenslange Provision: nur Dan als Admin; Einschalten verlangt eine Begründung und steht im Prüfprotokoll.
        var tdLife = el('td');
        var lifeBtn = el('button', 'btn', p.lifetimeCommission ? T('Aktiv · ausschalten', 'On · turn off') : T('Einschalten', 'Turn on'));
        lifeBtn.type = 'button';
        lifeBtn.setAttribute('aria-label', T('Lebenslange Provision für ', 'Lifetime commission for ') + p.partnerCode);
        lifeBtn.addEventListener('click', async function () {
          var enable = !p.lifetimeCommission, reason = '';
          if (enable) {
            reason = window.prompt(T('Warum bekommt ' + p.partnerCode + ' die lebenslange Provision? (kurze Begründung)', 'Why does ' + p.partnerCode + ' get lifetime commission? (short reason)')) || '';
            if (reason.trim().length < 3) return;
          } else if (!window.confirm(T('Lebenslange Provision für ' + p.partnerCode + ' ausschalten? Neue Rechnungen zählen dann wieder nur im Standardumfang.', 'Turn off lifetime commission for ' + p.partnerCode + '? New invoices then count under the standard rule only.'))) return;
          lifeBtn.disabled = true;
          var res = await apiCall('whitelabel-partner-admin', token, { action: 'set_lifetime_commission', partner_id: p.id, enabled: enable, reason: reason });
          if (res.ok) await reloadAdmin(enable ? T('Lebenslange Provision eingeschaltet.', 'Lifetime commission turned on.') : T('Lebenslange Provision ausgeschaltet.', 'Lifetime commission turned off.'));
          else { msgBox.dataset.error = 'true'; msgBox.textContent = T('Änderung fehlgeschlagen.', 'Change failed.'); lifeBtn.disabled = false; }
        });
        tdLife.append(lifeBtn);
        // White-Label: ab Stufe 3 automatisch, sonst nur durch Freischaltung von Hand (Begründung, Prüfprotokoll).
        var tdWl = el('td');
        var wlState = p.whitelabelAllowed ? (p.whitelabelUnlocked ? T('Freigeschaltet (von Hand)', 'Unlocked (manual)') : T('Ab Stufe 3 frei', 'Open from tier 3')) : T('Gesperrt (Stufe ' + (p.stage || 1) + ')', 'Locked (tier ' + (p.stage || 1) + ')');
        tdWl.append(el('div', 'pilot-note', wlState));
        var wlBtn = el('button', 'btn', p.whitelabelUnlocked ? T('Freischaltung entfernen', 'Remove unlock') : T('White-Label freischalten', 'Unlock White-Label'));
        wlBtn.type = 'button';
        wlBtn.setAttribute('aria-label', T('White-Label-Freischaltung für ', 'White-Label unlock for ') + p.partnerCode);
        wlBtn.addEventListener('click', async function () {
          var enable = !p.whitelabelUnlocked, reason = '';
          if (enable) {
            reason = window.prompt(T('Warum wird White-Label für ' + p.partnerCode + ' freigeschaltet? (kurze Begründung)', 'Why is White-Label unlocked for ' + p.partnerCode + '? (short reason)')) || '';
            if (reason.trim().length < 3) return;
          } else if (!window.confirm(T('Freischaltung für ' + p.partnerCode + ' entfernen? Danach gilt wieder Stufe 3.', 'Remove unlock for ' + p.partnerCode + '? Tier 3 applies again.'))) return;
          wlBtn.disabled = true;
          var res = await apiCall('whitelabel-partner-admin', token, { action: 'set_whitelabel_unlock', partner_id: p.id, enabled: enable, reason: reason });
          if (res.ok) await reloadAdmin(enable ? T('White-Label freigeschaltet.', 'White-Label unlocked.') : T('Freischaltung entfernt.', 'Unlock removed.'));
          else { msgBox.dataset.error = 'true'; msgBox.textContent = T('Änderung fehlgeschlagen.', 'Change failed.'); wlBtn.disabled = false; }
        });
        tdWl.append(wlBtn);
        if (p.status === 'invited') {
          var resendBtn = el('button', 'btn sec pilot-resend-btn', T('Mail erneut', 'Resend mail'));
          resendBtn.type = 'button';
          resendBtn.addEventListener('click', async function () {
            resendBtn.disabled = true;
            var res = await apiCall('whitelabel-partner-admin', token, { action: 'resend_invite_email', partner_id: p.id, lang: en ? 'en' : 'de' });
            if (res.ok && res.data && res.data.emailSent) {
              msgBox.dataset.error = 'false';
              msgBox.textContent = T('Einladungs-E-Mail an ' + p.contactEmail + ' gesendet.', 'Invitation email sent to ' + p.contactEmail + '.');
            } else {
              msgBox.dataset.error = 'true';
              msgBox.textContent = T('E-Mail-Versand fehlgeschlagen.', 'Email delivery failed.');
            }
            resendBtn.disabled = false;
          });
          tdSel.append(resendBtn);
        }
        var tierNote = fmtPct(p.progress.activeTier.rateBps) + (p.progress.activeTier.unlockedByPartnerReferral ? T(' (Partner-Level)', ' (Partner level)') : '');
        tr.append(
          el('td', null, p.displayName + ' (' + p.contactEmail + ')'),
          el('td', null, p.partnerCode),
          el('td', null, p.referredByPartnerCode || '–'),
          tdTerms,
          el('td', 'num', String(p.confirmedCustomersCount)),
          el('td', 'num', tierNote),
          el('td', null, apprText),
          tdLife,
          tdWl,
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
      if (admRes.ok && admRes.data) { renderAdmin(admRes.data, token); runExt('admin', adminBox, token); }
      return; // Strenge Rollentrennung: Admin sieht Admin-Bereich, keine Vermischung mit Partner-Mandanten.
    }

    var pRes = await apiCall('whitelabel-partner', token).catch(function () { return { ok: false }; });
    if (seq !== renderSeq) return;
    if (pRes.ok && pRes.data && pRes.data.partner) { renderPartner(pRes.data, token); runExt('partner', partnerBox, token); }
  }

  window.addEventListener('gk:account-user', function (ev) {
    handleAccountUser(ev && ev.detail);
  });
  if (window.__gkAccountUser) {
    handleAccountUser(window.__gkAccountUser);
  }
})();
