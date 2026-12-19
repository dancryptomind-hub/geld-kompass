/* Krypto-Zahlung: ein Knopf, dann Münze (BTC, USDT, USDC), bei Stablecoins das Netz, dann Betrag, Adresse und QR-Code.
   Freigeschaltet wird auf dem Server erst nach bestätigtem Eingang; diese Seite fragt nur den Stand ab.
   Aufruf: GK_cryptoPay({ item:'workbook' } | { plan:'professional', interval:'year' }, { lang, token, title, eur }) */
(function () {
  var NETS = {
    USDT: ['solana', 'bsc', 'optimism', 'ethereum'],
    USDC: ['solana', 'base', 'bsc', 'optimism', 'ethereum']
  };
  var NET = {
    bitcoin: { n: 'Bitcoin', c: '#f7931a' }, ethereum: { n: 'Ethereum', c: '#8c9eff' }, bsc: { n: 'BNB Chain', c: '#f0b90b' },
    solana: { n: 'Solana', c: '#14f195' }, optimism: { n: 'Optimism', c: '#ff0420' }, base: { n: 'Base', c: '#2f6bff' }
  };
  /* Ungefähre Netzgebühr für eine Überweisung, die der Absender zusätzlich zahlt (Stand 18.12.2026, gemessen: Gaspreise der Netze,
     Kraken-Kurse, mempool.space; ERC-20-Überweisung ca. 65.000 Gas, Bitcoin ca. 140 vB). Obergrenzen für Andrang-Zeiten, auf Deutsch in Euro, auf Englisch in US-Dollar (Kraken EUR/USD 1,07). */
  var FEE = {
    bitcoin: ['ca. 0,20–3 €', 'approx. $0.25–3.50'], ethereum: ['ca. 0,01–3 €', 'approx. $0.01–3.50'], bsc: ['unter 0,05 €', 'under $0.06'],
    solana: ['unter 0,01 €', 'under $0.01'], optimism: ['unter 0,05 €', 'under $0.06'], base: ['unter 0,05 €', 'under $0.06']
  };
  var warmed = false;
  var COIN = { BTC: { n: 'Bitcoin', s: 'BTC', c: '#f7931a', g: '₿' }, USDT: { n: 'Tether', s: 'USDT', c: '#26a17b', g: 'T' }, USDC: { n: 'USD Coin', s: 'USDC', c: '#2775ca', g: '$' } };
  var CSS = '.gkc{border:1px solid var(--line,rgba(227,181,90,.3));border-radius:20px;background:var(--card,#16244a);color:var(--ink,#f4f1ea);padding:0;width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;font:inherit}' +
    '.gkc::backdrop{background:rgba(5,10,25,.72)}.gkc-in{padding:20px 20px 18px;display:flex;flex-direction:column;gap:12px}' +
    '.gkc-h{display:flex;align-items:center;justify-content:space-between;gap:10px}.gkc-h h2{margin:0;font-size:19px}.gkc-x{background:none;border:0;color:inherit;font-size:20px;cursor:pointer;padding:4px 8px;border-radius:10px}' +
    '.gkc-sub{margin:0;color:var(--muted,#a9b2c6);font-size:14px;line-height:1.45}.gkc-list{display:flex;flex-direction:column;gap:8px}' +
    '.gkc-opt{display:flex;align-items:center;gap:12px;width:100%;text-align:left;font:inherit;color:inherit;background:var(--card2,#1b2c57);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:12px 14px;cursor:pointer}' +
    '.gkc-opt:hover,.gkc-opt:focus-visible{border-color:var(--gold,#e3b55a)}.gkc-opt b{display:block;font-size:15px}.gkc-opt small{display:block;color:var(--muted,#a9b2c6);font-size:12.5px;margin-top:2px}.gkc-opt .gkc-go{margin-left:auto;opacity:.6}' +
    '.gkc-ic{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff;font-size:17px}.gkc-dot{flex:none;width:12px;height:12px;border-radius:50%}' +
    '.gkc-back{align-self:flex-start;background:none;border:0;color:var(--gold,#e3b55a);font:inherit;font-weight:600;cursor:pointer;padding:0}' +
    '.gkc-field{display:flex;flex-direction:column;gap:6px;font-size:14px}.gkc-field input{font:inherit;padding:11px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:#0e1730;color:inherit}' +
    '.gkc-box{background:#0e1730;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:4px}.gkc-box span{color:var(--muted,#a9b2c6);font-size:12.5px}' +
    '.gkc-row{display:flex;align-items:center;gap:8px}.gkc-row code{font-size:15px;word-break:break-all;flex:1;font-family:ui-monospace,Menlo,monospace}.gkc-amt code{font-size:22px;font-weight:800;color:var(--gold,#e3b55a)}' +
    '.gkc-copy{flex:none;font:inherit;font-size:13px;font-weight:700;border:1px solid var(--gold,#e3b55a);background:none;color:var(--gold,#e3b55a);border-radius:10px;padding:6px 10px;cursor:pointer}' +
    '.gkc-qr{align-self:center;width:188px;height:188px;background:#fff;border-radius:14px;padding:8px}.gkc-warn{font-size:13px;line-height:1.45;color:#ffd58a;background:rgba(227,181,90,.1);border-radius:12px;padding:10px 12px;margin:0}' +
    '.gkc-st{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:600}.gkc-st i{width:10px;height:10px;border-radius:50%;background:var(--gold,#e3b55a);animation:gkcp 1.4s infinite}.gkc-st.ok i{background:#2ecc71;animation:none}' +
    '@keyframes gkcp{50%{opacity:.25}}.gkc-err{color:#ff9d8a;font-size:14px;margin:0}.gkc .btn{width:100%}';

  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  window.GK_cryptoPay = function (order, opts) {
    opts = opts || {};
    var en = opts.lang === 'en', T = function (de, e) { return en ? e : de; };
    var cur = (!!order.item && window.GK_currency && window.GK_currency()) || 'eur', usd = cur === 'usd'; // Krypto rechnet in Euro oder Dollar
    if (cur === 'gbp' || cur === 'chf') return; // Knopf ist dort ausgeblendet
    var B = window.GK_BILLING || {}, needEmail = !opts.token && !!order.item && /^(workbook|report)$/.test(order.item);
    if (!document.getElementById('gkc-css')) { var st = document.createElement('style'); st.id = 'gkc-css'; st.textContent = CSS; document.head.appendChild(st); }
    var dlg = document.createElement('dialog'); dlg.className = 'gkc'; dlg.setAttribute('aria-label', T('Mit Krypto zahlen', 'Pay with crypto'));
    var body = document.createElement('div'); body.className = 'gkc-in'; dlg.appendChild(body);
    document.body.appendChild(dlg);
    var timer = null, email = '', pick = null;
    function close() { clearTimeout(timer); try { dlg.close(); } catch (e) {} dlg.remove(); }
    dlg.addEventListener('close', function () { clearTimeout(timer); dlg.remove(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    function head(title, sub) {
      body.innerHTML = '';
      var h = el('<div class="gkc-h"><h2>' + esc(title) + '</h2><button type="button" class="gkc-x" aria-label="' + T('Schließen', 'Close') + '">✕</button></div>');
      h.querySelector('button').onclick = close; body.appendChild(h);
      if (sub) body.appendChild(el('<p class="gkc-sub">' + sub + '</p>'));
    }
    function icon(c) { return '<span class="gkc-ic" style="background:' + COIN[c].c + '">' + COIN[c].g + '</span>'; }

    function money(eur, dollar) { return usd ? (dollar ? '$' + String(dollar) : '') : (eur ? String(eur).replace('.', en ? '.' : ',') + ' €' : ''); }

    /* Laufzeit wählen (Plus/Max: 1, 5 oder 10 Jahre): ein Preis je Laufzeit, einmal zahlen, keine Verlängerung. */
    function stepDuration() {
      head(T('Laufzeit wählen', 'Choose duration'), esc(opts.title || ''));
      var list = el('<div class="gkc-list"></div>');
      opts.durations.forEach(function (d) {
        var b = el('<button type="button" class="gkc-opt"><span><b>' + esc(d.label) + ' · ' + esc(money(d.eur, d.usd)) + '</b><small>' + T('Einmal zahlen, keine automatische Verlängerung', 'Pay once, no automatic renewal') + '</small></span><span class="gkc-go">›</span></button>');
        b.onclick = function () { pick = d; stepCoin(); };
        list.appendChild(b);
      });
      body.appendChild(list);
    }

    function stepCoin() {
      head(T('Mit Krypto zahlen', 'Pay with crypto'), esc(pick ? pick.title : opts.title || '') + (money(pick ? pick.eur : opts.eur, pick ? pick.usd : opts.usd) ? ' · ' + esc(money(pick ? pick.eur : opts.eur, pick ? pick.usd : opts.usd)) : ''));
      if (pick) { var again = el('<button type="button" class="gkc-back">‹ ' + T('Andere Laufzeit', 'Other duration') + '</button>'); again.onclick = stepDuration; body.insertBefore(again, body.children[1]); }
      if (needEmail) {
        var f = el('<label class="gkc-field">' + T('Deine E-Mail-Adresse (für Beleg und Download)', 'Your email address (for receipt and download)') + '<input type="email" autocomplete="email" required></label>');
        var warn = el('<p class="gkc-err" id="gkc-mail-err" role="alert" hidden></p>'), input = f.querySelector('input');
        input.value = email; input.setAttribute('aria-describedby', 'gkc-mail-err');
        input.oninput = function () { email = this.value.trim(); warn.hidden = true; this.removeAttribute('aria-invalid'); };
        body.appendChild(f); body.appendChild(warn);
      }
      var list = el('<div class="gkc-list"></div>');
      ['BTC', 'USDT', 'USDC'].forEach(function (c) {
        var sub = c === 'BTC' ? T('Bitcoin-Netzwerk · Netzgebühr ' + FEE.bitcoin[0], 'Bitcoin network · network fee ' + FEE.bitcoin[1]) : T(NETS[c].length + ' Netzwerke zur Wahl', NETS[c].length + ' networks to choose from');
        var b = el('<button type="button" class="gkc-opt">' + icon(c) + '<span><b>' + COIN[c].n + ' · ' + COIN[c].s + '</b><small>' + sub + '</small></span><span class="gkc-go">›</span></button>');
        b.onclick = function () {
          // Der Grund steht sichtbar unter dem Feld: die Browser-Blase fehlt in vielen Handy-Browsern und bei "a@b" ganz.
          if (needEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
            warn.textContent = email ? T('Die E-Mail-Adresse ist unvollständig, zum Beispiel name@beispiel.de.', 'The email address is incomplete, for example name@example.com.')
              : T('Bitte gib zuerst oben deine E-Mail-Adresse ein.', 'Please enter your email address above first.');
            warn.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); warn.scrollIntoView({ block: 'nearest' }); return;
          }
          if (c === 'BTC') create('BTC', 'bitcoin'); else stepNet(c);
        };
        list.appendChild(b);
      });
      body.appendChild(list);
    }

    function stepNet(c) {
      head(T(COIN[c].s + ': Netzwerk wählen', COIN[c].s + ': choose network'), T('Wähle das Netzwerk, auf dem deine Wallet ' + COIN[c].s + ' hält. Sendest du über ein anderes Netz, kommt die Zahlung nicht an.', 'Choose the network your wallet holds ' + COIN[c].s + ' on. Funds sent over a different network will not arrive.'));
      var back = el('<button type="button" class="gkc-back">‹ ' + T('Andere Münze', 'Other coin') + '</button>'); back.onclick = stepCoin; body.insertBefore(back, body.children[1]);
      var list = el('<div class="gkc-list"></div>');
      NETS[c].forEach(function (n) {
        var fee = T('Netzgebühr ' + FEE[n][0], 'network fee ' + FEE[n][1]);
        var b = el('<button type="button" class="gkc-opt"><span class="gkc-dot" style="background:' + NET[n].c + '"></span><span><b>' + NET[n].n + '</b><small>' + COIN[c].s + ' · ' + fee + '</small></span><span class="gkc-go">›</span></button>');
        b.onclick = function () { create(c, n); };
        list.appendChild(b);
      });
      body.appendChild(list);
    }

    function call(fn, init) {
      var h = { apikey: B.apikey, 'Content-Type': 'application/json' };
      if (opts.token) h.Authorization = 'Bearer ' + opts.token;
      return fetch(B.functions + fn, Object.assign({ headers: h }, init)).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
    }

    function create(c, n) {
      head(T('Zahlung wird vorbereitet', 'Preparing payment'), T('Einen Moment, der aktuelle Kurs wird geholt …', 'One moment, fetching the current rate …'));
      var ref = null, camp = null; try { ref = localStorage.getItem('gk-wl-partner-ref') || null; camp = localStorage.getItem('gk-wl-partner-campaign') || null; } catch (e) {}
      var payload = Object.assign({}, pick ? { item: pick.item } : order, { asset: c, network: n, lang: en ? 'en' : 'de' }, usd ? { currency: 'usd' } : {}, needEmail ? { email: email } : {}, ref ? { partner_ref: ref, partner_campaign: camp } : {});
      call('crypto-checkout', { method: 'POST', body: JSON.stringify(payload) }).then(function (j) {
        if (j.reference) return showPay(j, c);
        var msg = j.error === 'login_required' ? T('Bitte melde dich zuerst an und bestätige deine E-Mail-Adresse.', 'Please sign in and confirm your email address first.')
          : j.already ? T('Das ist bei dir schon aktiv.', 'This is already active for you.')
          : j.error === 'founders_sold_out' ? T('Die Gründer-Plätze sind vergeben.', 'The founder spots are taken.')
          : T('Das hat nicht geklappt. Bitte versuch es gleich noch einmal.', 'That did not work. Please try again in a moment.');
        failed(msg, j.error === 'login_required');
      }).catch(function () { failed(T('Keine Verbindung. Bitte versuch es gleich noch einmal.', 'No connection. Please try again in a moment.')); });
    }

    function failed(msg, login) {
      head(T('Mit Krypto zahlen', 'Pay with crypto'));
      body.appendChild(el('<p class="gkc-err">' + esc(msg) + '</p>'));
      if (login) body.appendChild(el('<a class="btn pri" href="/konto/?lang=' + (en ? 'en' : 'de') + '&action=signup">' + T('Konto erstellen oder anmelden', 'Create account or sign in') + '</a>'));
      var b = el('<button type="button" class="btn">' + T('Zurück', 'Back') + '</button>'); b.onclick = stepCoin; body.appendChild(b);
    }

    function copyRow(label, value, cls) {
      var box = el('<div class="gkc-box ' + (cls || '') + '"><span>' + esc(label) + '</span><div class="gkc-row"><code></code><button type="button" class="gkc-copy">' + T('Kopieren', 'Copy') + '</button></div></div>');
      box.querySelector('code').textContent = value;
      var btn = box.querySelector('button');
      btn.onclick = function () {
        (navigator.clipboard ? navigator.clipboard.writeText(value) : Promise.reject()).then(function () { btn.textContent = T('Kopiert', 'Copied'); setTimeout(function () { btn.textContent = T('Kopieren', 'Copy'); }, 1600); }).catch(function () {});
      };
      return box;
    }

    function showPay(j, c) {
      head(T('Jetzt bezahlen', 'Pay now'), T('Sende genau diesen Betrag über <b>' + esc(j.network_label) + '</b>. Die letzten Stellen ordnen deine Zahlung dieser Bestellung zu.', 'Send exactly this amount via <b>' + esc(j.network_label) + '</b>. The last digits match your payment to this order.'));
      body.appendChild(copyRow(T('Betrag', 'Amount') + ' · ' + COIN[c].s + ' (' + j.network_label + ')', j.amount, 'gkc-amt'));
      body.appendChild(copyRow(T('An diese Adresse', 'To this address'), j.address));
      if (j.qr_svg) { var img = document.createElement('img'); img.className = 'gkc-qr'; img.alt = T('QR-Code mit Adresse', 'QR code with address'); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(j.qr_svg); body.appendChild(img); }
      body.appendChild(el('<p class="gkc-warn">' + (c === 'BTC'
        ? T('Netzgebühr kommt obendrauf: Es muss genau dieser Betrag ankommen. Bei Zahlung von einer Börse den Betrag inklusive Abzug prüfen.', 'The network fee comes on top: exactly this amount must arrive. When paying from an exchange, check that nothing is deducted.')
        : T('Nur ' + COIN[c].s + ' über ' + esc(j.network_label) + ' senden. Netzgebühr kommt obendrauf: Es muss genau dieser Betrag ankommen.', 'Only send ' + COIN[c].s + ' via ' + esc(j.network_label) + '. The network fee comes on top: exactly this amount must arrive.')) + '</p>'));
      var st = el('<div class="gkc-st"><i></i><span></span></div>'); body.appendChild(st);
      var until = Date.parse(j.expires_at);
      body.appendChild(el('<p class="gkc-sub">' + T('Bestellnummer', 'Order number') + ': ' + esc(j.reference) + '</p>'));
      try { localStorage.setItem('gk.crypto.last', JSON.stringify({ ref: j.reference, at: Date.now() })); } catch (e) {}
      function label(t) { st.querySelector('span').textContent = t; }
      function tick() {
        var left = Math.max(0, Math.round((until - Date.now()) / 60000));
        label(left > 0 ? T('Warte auf deine Zahlung … Kurs gilt noch ' + left + ' Min.', 'Waiting for your payment … rate valid for ' + left + ' more min.') : T('Warte auf deine Zahlung …', 'Waiting for your payment …'));
      }
      tick();
      function poll() {
        call('crypto-status?ref=' + encodeURIComponent(j.reference), { method: 'GET' }).then(function (s) {
          if (s.status === 'paid') return done(s);
          if (s.status === 'detected') label(T('Zahlung gesehen. Warte auf Bestätigung im Netz …', 'Payment seen. Waiting for network confirmation …')); else tick();
          timer = setTimeout(poll, 15000);
        }).catch(function () { timer = setTimeout(poll, 20000); });
      }
      timer = setTimeout(poll, 15000);
    }

    function done(s) {
      head(T('Zahlung bestätigt', 'Payment confirmed'));
      body.appendChild(el('<div class="gkc-st ok"><i></i><span>' + T('Danke! Deine Zahlung ist angekommen.', 'Thank you! Your payment has arrived.') + '</span></div>'));
      if (s.download) body.appendChild(el('<a class="btn pri" href="' + esc(s.download) + '">' + T('Arbeitsbuch herunterladen (PDF)', 'Download workbook (PDF)') + '</a>'));
      else if (/^max_/.test(s.item)) body.appendChild(el('<p class="gkc-sub">' + T('Max ist in deinem Konto freigeschaltet.', 'Max is now unlocked in your account.') + '</p>'));
      else if (/^plus_/.test(s.item)) body.appendChild(el('<p class="gkc-sub">' + T('Plus ist in deinem Konto freigeschaltet.', 'Plus is now unlocked in your account.') + '</p>'));
      else if (/^whitelabel_/.test(s.item)) body.appendChild(el('<p class="gkc-sub">' + T('Deine White-Label-Lizenz ist aktiv. Du kannst jetzt deine Domains eintragen.', 'Your white-label licence is active. You can now add your domains.') + '</p>'));
      var b = el('<button type="button" class="btn">' + T('Fertig', 'Done') + '</button>'); b.onclick = function () { close(); if (opts.onPaid) opts.onPaid(s); }; body.appendChild(b);
    }

    if (opts.durations && opts.durations.length) stepDuration(); else stepCoin();
    dlg.showModal();
    /* Der Server schläft, wenn länger niemand bestellt hat: ein leerer Anruf beim Öffnen weckt ihn, bis die Münze gewählt ist. */
    if (!warmed) { warmed = true; call('crypto-checkout', { method: 'GET' }).catch(function () {}); }
  };
  /* Knöpfe auf den Seiten: data-crypto-item="workbook" oder data-crypto-plan="professional" (+ data-crypto-interval).
     Sichtbar nur, wenn die Krypto-Zahlung eingeschaltet ist. Anmeldung wird aus der gespeicherten Sitzung gelesen. */
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem('gk.account.v1') || 'null'), u = s && (s.currentSession || s);
      if (u && u.access_token && u.user && !u.user.is_anonymous && (!u.expires_at || u.expires_at * 1000 > Date.now() + 30000)) return u.access_token;
    } catch (e) {}
    return '';
  }
  window.GK_cryptoSession = session;
  function wire() {
    // Krypto rechnet nur in Euro oder Dollar (Kraken-Kurse); bei Pfund und Franken bleibt der Knopf weg.
    var on = !!(window.GK_BILLING && window.GK_BILLING.cryptoEnabled) && !/^(gbp|chf)$/.test((window.GK_currency && window.GK_currency()) || 'eur');
    document.querySelectorAll('[data-crypto-item],[data-crypto-plan]').forEach(function (b) { if (on) { b.hidden = false; b.style.display = ''; } });
    if (!on) return;
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-crypto-item],[data-crypto-plan]');
      if (!b) return;
      e.preventDefault();
      var en = (document.documentElement.lang || '').indexOf('en') === 0, d = b.dataset;
      var order = d.cryptoItem ? { item: d.cryptoItem } : { plan: d.cryptoPlan, interval: d.cryptoInterval || 'year' };
      window.GK_cryptoPay(order, { lang: en ? 'en' : 'de', token: session(), title: d.cryptoTitle || '', eur: d.cryptoEur || '', usd: d.cryptoUsd || '' });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
