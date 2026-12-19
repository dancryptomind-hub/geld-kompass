/* Partner-Links und E-Mail-Liste des Geld-Kompass Pro.
   Solange ein Eintrag null ist, wird an dieser Stelle NICHTS angezeigt.
   Eintragen, sobald Impressum steht und das Partnerprogramm bestätigt ist, z. B.:
   broker: {url:'https://…', name:'Name', de:'Text deutsch', en:'English text'}
   newsletter: {action:'https://…/subscribe', field:'EMAIL'}   (Formular-Adresse des E-Mail-Anbieters)
   Je Sprache ein anderer Partner: tagesgeld: {de: {url:…, name:…, de:'…'}, en: {url:…, name:…, en:'…'}}
   (fehlt eine Sprache, bleibt der Platz dort leer).
   Plätze auf den Seiten: <div data-partner="broker"></div> usw. */
window.GK_PARTNER = {
  broker: null,      /* App: Sparplan-Rechner („Sparplan anlegen“) */
  /* Wise (Partnerize, Konto geldkompasspro, freigegeben 17.12.2026). Dans Entscheidung 19.12.2026: Link je nach Land des Besuchers (Zeitzone):
     Großbritannien = Kampagne mit Auszahlung in GBP, EU und Schweiz = EUR, alle anderen = USD. */
  /* In der Android-App (Play) ausgeblendet, bis Wise die App als Werbefläche bestätigt (Frage an Wise vom 17.12.2026). */
  fx: {name:'Wise', byRegion:{gb:'https://wise.prf.hn/click/camref:1110l3vKG2', eu:'https://wise.prf.hn/click/camref:1110l3vKFZ', other:'https://wise.prf.hn/click/camref:1110l3vH3y'}, pubref:true,
    de:'Geld ins Ausland senden: Wise zeigt dir vor dem Senden die Gebühr und den Wechselkurs.',
    en:'Sending money abroad? Wise shows you the fee and the exchange rate before you send.'},  /* Währungsrechner (App und Rechnerseiten): Geld ins Ausland senden */
  kredit: null,      /* App: „Umschulden prüfen“ */
  versicherung: null, /* Festung: Turm „Versicherungen“ fehlt (BU-/Haftpflicht-Vergleich) */
  tagesgeld: null,   /* Festung: Turm „Notgroschen“ fehlt (Tagesgeld) */
  wallet: {links:[{url:'https://shop.ledger.com/?r=1e97005dc72e', name:'Ledger'},{url:'https://onekey.so/r/G3MP1J', name:'OneKey'}],
    de:'Krypto auf einer Börse gehört der Börse. Mit einer Hardware-Wallet liegen deine Schlüssel bei dir.',
    en:'Crypto on an exchange is held by the exchange. With a hardware wallet, you keep the keys yourself.'},  /* Festung: Krypto liegt auf einer Börse; Bitcoin-Rechner */
  /* Krypto-Börse (Bitget): deutsch und englisch (Dans Entscheidung 06.12.2026: für Leser außerhalb der EU, Bitget hat keine MiCA-Zulassung).
     Britische Besucher (Zeitzone Europe/London) sehen den Kasten nicht: Werbung für Krypto-Börsen an Leser in Großbritannien ist streng geregelt (FCA). */
  boerse: {url:'https://partner.bitget.com/bg/WQNQEN', name:'Bitget', hideTz:['Europe/London'],
    de:'Bitcoin kaufen und verkaufen über eine Krypto-Börse.',
    en:'Buy and sell Bitcoin on a crypto exchange. Check that the service may be offered in your country.',
    risk:{de:'Krypto schwankt stark, ein Totalverlust ist möglich. Lege nur Geld an, auf das du verzichten kannst.',
          en:'Crypto prices swing widely and you can lose everything. Only use money you can afford to lose. Not available in every country, and not offered to readers in the UK.'}},
  /* CHECK24 (Partner-ID 1182014), nur deutsch. Text nach AIDA: Aufmerksamkeit (a), Interesse (i), Wunsch (d), Handlung = die Knöpfe.
     Bewusst ohne Preis- oder Ersparnisversprechen (UWG): nur Aussagen, die für jeden Leser stimmen. */
  internet: {only:'de', links:[{url:'https://a.check24.net/misc/click.php?pid=1182014&aid=18&deep=dsl-anbieterwechsel&cat=4', name:'Günstigeren Internet-Tarif finden'}],
    aida:{a:'Zahlst du für dein Internet noch den Preis vom Vertragsabschluss?',
          i:'Nach der Mindestlaufzeit enden oft Neukundenrabatte, und der Tarif läuft einfach weiter.',
          d:'Ein Vergleich zeigt dir in wenigen Minuten, welche Anschlüsse bei dir möglich sind und was sie kosten. Kostenlos und unverbindlich. Was du sparst, ist Geld für deine Freiheitstage.'},
    de:'Internet-Tarife vergleichen.'},
  /* Kfz-Vergleich (Tarifcheck, Partner-ID 207896), nur deutsch. Lädt erst nach dem Klick. In Safari/iPhone (Drittanbieter-Cookies gesperrt) öffnet der Knopf stattdessen den Vergleich in neuem Tab. */
  kfz: {only:'de', widget:{id:'kfz-iframe', src:'https://www.tarifcheck-partnerprogramm.de/widgets/207896/kfz-iframe/kfz-iframe.js', note:'Mit dem Klick lädt der Kfz-Vergleich von Tarifcheck; dabei werden Daten an den Anbieter übertragen.',
    fallback:{url:'https://form.partner-versicherung.de/show2.php?aid=1226&cid=6&partner_id=207896&insurance_id=6&deviceoutput=desktop', pixel:'https://a.partner-versicherung.de/click.php?pixel=yes&partner_id=207896&cid=6&aid=1226&tracking=', note:'Der Vergleich öffnet sich in einem neuen Tab bei CHECK24; dabei werden Daten an den Anbieter übertragen.'}}, name:'Kfz-Versicherung vergleichen',
    aida:{a:'Läuft deine Kfz-Versicherung einfach jedes Jahr weiter?',
          i:'Die Beiträge unterscheiden sich je nach Anbieter, Fahrzeug und Wohnort. Wer nie vergleicht, weiß nicht, was er verpasst.',
          d:'Der Vergleich zeigt dir in wenigen Minuten Tarife für dein Fahrzeug. Kostenlos und unverbindlich. Was du sparst, ist Geld für deine Freiheitstage.'},
    de:'Kfz-Versicherung vergleichen.'},
  /* Girokonto (Tarifcheck, Partner-ID 207896), nur deutsch. Der Vergleich von Tarifcheck lädt erst nach dem Klick: vorher gehen keine Anfragen an Dritte.
     widget: Platz-Kennung und Skript genau wie von Tarifcheck vorgegeben. Die Seite braucht dafür die Hosts in scripts/csp.py (PAGE_HOSTS). */
  girokonto: {only:'de', widget:{id:'tcpp-iframe-giro', src:'https://form.partner-versicherung.de/widgets/207896/tcpp-iframe-giro/giro-iframe.js',
    /* Safari/iPhone sperren Cookies von Drittanbietern: der eingebettete Vergleich zeigt dort nur „Bitte aktivieren Sie die Cookies“. Dort öffnet der Knopf denselben Vergleich (gleiche Partner-Kennung wie im Einbau) in einem neuen Tab und meldet den Klick wie das Anbieter-Skript. */
    fallback:{url:'https://girokonto.check24.de/vergleich/?scope=TARIFCHECK&cpid=tarifcheck24&cpref=207896_1226_', pixel:'https://a.partner-versicherung.de/click.php?pixel=yes&partner_id=207896&cid=22&aid=1226&tracking=', note:'Der Vergleich öffnet sich in einem neuen Tab bei CHECK24; dabei werden Daten an den Anbieter übertragen.'}}, name:'Girokonten vergleichen',
    aida:{a:'Zahlst du für dein Girokonto jeden Monat Gebühren?',
          i:'Viele Konten kosten Kontoführung, Girocard oder Kreditkarte. Oft gibt es ein Konto, das dasselbe gratis anbietet.',
          d:'Ein Vergleich zeigt dir in wenigen Minuten, welche Konten ohne Grundgebühr zu dir passen. Kostenlos und unverbindlich. Was du sparst, ist Geld für deine Freiheitstage.'},
    de:'Girokonten vergleichen.'},
  /* Handytarife (CHECK24, Partner-ID 1182014), nur deutsch. Vergleich lädt erst nach dem Klick; in Safari/iPhone öffnet der Knopf den Handytarif-Vergleich in neuem Tab. */
  mobilfunk: {only:'de', widget:{id:'c24pp-mobileservice-iframe', src:'https://files.check24.net/widgets/auto/1182014/c24pp-mobileservice-iframe/sim-only-iframe.js', note:'Mit dem Klick lädt der Handytarif-Vergleich von CHECK24; dabei werden Daten an den Anbieter übertragen.',
    fallback:{url:'https://a.check24.net/misc/click.php?pid=1182014&aid=18&deep=handytarife&cat=7', note:'Der Vergleich öffnet sich in einem neuen Tab bei CHECK24; dabei werden Daten an den Anbieter übertragen.'}}, name:'Handytarife vergleichen',
    aida:{a:'Zahlst du für deinen Handyvertrag noch den alten Preis?',
          i:'Nach der Mindestlaufzeit läuft der Tarif oft unverändert weiter, obwohl es längst neue Angebote gibt.',
          d:'Ein Vergleich zeigt dir in wenigen Minuten Handy- und SIM-only-Tarife. Kostenlos und unverbindlich. Was du sparst, ist Geld für deine Freiheitstage.'},
    de:'Handytarife vergleichen.'},
  energie: {only:'de', links:[{url:'https://a.check24.net/misc/click.php?pid=1182014&aid=18&deep=stromanbieter-wechseln&cat=1', name:'Strompreis prüfen'},{url:'https://a.check24.net/misc/click.php?pid=1182014&aid=18&deep=gasanbieter-wechseln&cat=3', name:'Gaspreis prüfen'}],
    aida:{a:'Wann hast du zuletzt deinen Strom- und Gastarif verglichen?',
          i:'Wer nie wechselt, bleibt oft in der teuren Grundversorgung. Der Tarif läuft einfach weiter.',
          d:'Ein Vergleich zeigt dir in wenigen Minuten, was dein Tarif im Vergleich kostet. Kostenlos und unverbindlich. Was du sparst, ist Geld für deine Freiheitstage.'},
    de:'Strom- und Gastarife vergleichen.'},
  streaming: null,  /* Abos: Spar-Check „Abos & Streaming“ (z. B. Abo-Manager) */
  ruhestand: null,  /* Stresstest/Entnahmeplan: „Du lebst vom Vermögen“ (Honorarberatung / Ruhestandsplanung, Termin-Lead) */
  broker2: null,    /* Entnahmeplan: Konto für Topf 1/2 (Tagesgeld/Festgeld mit hohem Zins) */
  nomad: null,      /* Nomaden-Modus, Auswandern-Seiten & Vergleiche (DE/EN): Auslandskrankenversicherung (z. B. SafetyWing, Genki) */
  steuer: null,     /* Depot-Steuerhinweis, Steuer-Rechner & Vergleiche (DE/sprachspezifisch): Steuer-Software (z. B. WISO Steuer, Taxfix, Smartsteuer) */
  edelmetall: null, /* Depot (physisches Gold/Silber) & Vergleiche (DE/EN): Edelmetall-Händler (z. B. Philoro, Degussa, BullionVault) */
  esim: null,       /* Nomaden-Modus & Auswandern-Seiten (DE/EN): Reise-eSIM (z. B. Airalo) */
  /* App „Zum Buch“ und Rechnerseiten: E-Mail-Liste je Sprache (Brevo, Double-Opt-in). de: noch keine Liste -> nichts anzeigen */
  newsletter: {en: {action: 'https://31e773d5.sibforms.com/serve/MUIFAHvkiQ5mL5471TZlz3flwifiJ092LqGRk37Lcv0DXbmRo5YQ8Ax8MYOfn55BgLc1kFuhr44nl09uqufYP6c8gonTMeathDs6wSdf9RWierZrTUIsm0_uppZLtCodzTX-2VBJU8G7rjWVIhLeAC06arCWrLoY0991CCigOqHer7e9ck0AFIHSyKz_ddg5qK3M7ZIUZ5YK7AsMAw==',
    field: 'EMAIL', hidden: {locale: 'en', html_type: 'simple'}, trap: 'email_address_check',
    title: 'Money in real numbers: one clear calculation a month by email'},
    de: {action: 'https://31e773d5.sibforms.com/serve/MUIFAPNxLYM8GFLqQwXN2EWl9tjxAon-7bdPzzweLdA-b_lSjjgu6EiZ4z7punlcSJu7zTIbaekNBdRGXItjwYs_hU6kPy39wG7n7-rP-yHgriNS5-iXkj3DHQkbxKwyk2jozDXjKzplbcGHUAn4r1KbiK2wOV_8kVKtydEGzj20qsTiQ_wDmA1ouZl0yDnNL07vtf-QX5lASmCOiA==',
    field: 'EMAIL', hidden: {locale: 'de', html_type: 'simple'}, trap: 'email_address_check',
    title: 'Geld in echten Zahlen: einmal im Monat eine klare Rechnung per E-Mail'}}
};
(function(){
  var P=window.GK_PARTNER;
  function lang2(){return (document.documentElement.lang||'de').slice(0,2);}
  function en(){return lang2()==='en';}
  function isPlay(){try{return new URLSearchParams(location.search).get('quelle')==='play'||String(document.referrer||'').indexOf('android-app://')===0||sessionStorage.getItem('gk-play')==='1';}catch(e){return false;}}
  function inApp(){return location.pathname.indexOf('/app')===0;}
  function webkit(){var u=navigator.userAgent||'';return /iPad|iPhone|iPod/.test(u)||(/Safari/.test(u)&&!/Chrome|Chromium|CriOS|FxiOS|Android|Edg/.test(u))||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
  function tz(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch(e){return '';}}
  /* Partner mit byRegion: Link nach Zeitzone wählen (gb = Europe/London, eu = EU-Länder und Schweiz, sonst other). */
  var EU_TZ=['Europe/Amsterdam','Europe/Athens','Europe/Berlin','Europe/Bratislava','Europe/Brussels','Europe/Bucharest','Europe/Budapest','Europe/Busingen','Europe/Copenhagen','Europe/Dublin','Europe/Helsinki','Europe/Lisbon','Europe/Ljubljana','Europe/Luxembourg','Europe/Madrid','Europe/Malta','Europe/Mariehamn','Europe/Nicosia','Europe/Paris','Europe/Prague','Europe/Riga','Europe/Rome','Europe/Sofia','Europe/Stockholm','Europe/Tallinn','Europe/Vienna','Europe/Vilnius','Europe/Warsaw','Europe/Zagreb','Europe/Zurich','Europe/Vaduz','Atlantic/Canary','Atlantic/Madeira','Atlantic/Azores','Africa/Ceuta','Asia/Nicosia','Asia/Famagusta'];
  function region(){var t=tz();if(t==='Europe/London'||t==='Europe/Belfast')return 'gb';return EU_TZ.indexOf(t)>-1?'eu':'other';}
  /* pubref: Partnerize-Unterkennung = Seite des Klicks (z. B. rechner-eur-in-gbp), damit Partnerize zeigt, welche Stelle Kunden bringt. */
  function pageRef(){var p=String(location.pathname||'').replace(/^\/+|\/+$/g,'').replace(/[^a-zA-Z0-9]+/g,'-').slice(0,60);return p||'start';}
  function byRegion(c){var r=c.byRegion,u=r[region()]||r.other,o={};for(var k in c)if(k!=='byRegion'&&k!=='pubref')o[k]=c[k];o.url=c.pubref?u+'/pubref:'+pageRef():u;return o;}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function render(root){var curL=lang2(),play=isPlay(),app=inApp();(root||document).querySelectorAll('[data-partner]').forEach(function(box){var k=box.getAttribute('data-partner'),c=P[k];if(c&&c.byRegion)c=byRegion(c);if((k==='boerse'||k==='kredit'||k==='fx')&&play)c=null;if(c&&k==='newsletter'&&!c.action)c=c[en()?'en':'de'];if(c&&!c.url&&!c.links&&!c.action&&!c.widget&&(typeof c.de==='object'||typeof c.en==='object'||typeof c[curL]==='object'))c=c[curL]||(en()?c.en:null)||null;if(c&&c.only&&c.only!==curL)c=null;if(c&&c.hideTz&&c.hideTz.indexOf(tz())>-1)c=null;if(!c){box.innerHTML='';box.hidden=true;return;}box.hidden=false;
    if(k==='newsletter'){var hid='';Object.keys(c.hidden||{}).forEach(function(n){hid+='<input type="hidden" name="'+esc(n)+'" value="'+esc(c.hidden[n])+'">';});if(c.trap)hid+='<input type="text" name="'+esc(c.trap)+'" value="" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">';
      box.innerHTML='<form class="gk-news" action="'+esc(c.action)+'" method="post" target="_blank">'+hid+'<b>'+esc(c.title||(en()?'Free workbook pages (German) + monthly money check by email':'Kostenlose Arbeitsbuch-Seiten + monatlicher Geld-Check per E-Mail'))+'</b><div class="gk-news-row"><input type="email" name="'+esc(c.field||'EMAIL')+'" required placeholder="'+(en()?'Your email':'Deine E-Mail')+'" autocomplete="email"><button type="submit">'+(en()?'Sign up':'Eintragen')+'</button></div><small class="gk-news-msg" role="status" hidden></small><small>'+(en()?'No spam, unsubscribe any time. See our':'Kein Spam, jederzeit abmeldbar. Mehr in der')+' <a href="/datenschutz/">'+(en()?'privacy notice':'Datenschutzerklärung')+'</a>.</small></form>';news(box.querySelector('form'));return;}
    if(c.widget&&c.widget.fallback&&(webkit()||app||play)){var fb=c.widget.fallback;box.innerHTML='<div class="gk-partner"><b class="gk-aida">'+esc(c.aida.a)+'</b><p>'+esc(c.aida.i)+'</p><p>'+esc(c.aida.d)+'</p><div class="gk-btns"><a class="gk-btn gk-out" href="'+esc(fb.url)+'" target="_blank" rel="noopener sponsored">'+esc(c.name)+' →</a></div><small class="gk-disc"><a href="/werbung/">Anzeige</a> · Wir erhalten ggf. eine Provision, für dich ändert sich der Preis nicht. Keine Anlageberatung. '+esc(fb.note)+' (<a href="/datenschutz/">Datenschutz</a>).</small></div>';box.querySelector('.gk-out').addEventListener('click',function(){try{if(fb.pixel)new Image().src=fb.pixel;}catch(e){}});return;}
    if(c.widget){box.innerHTML='<div class="gk-partner"><b class="gk-aida">'+esc(c.aida.a)+'</b><p>'+esc(c.aida.i)+'</p><p>'+esc(c.aida.d)+'</p><div class="gk-btns"><button type="button" class="gk-btn gk-load">'+esc(c.name)+' →</button></div><div class="gk-widget" hidden></div><small class="gk-disc"><a href="/werbung/">Anzeige</a> · Wir erhalten ggf. eine Provision, für dich ändert sich der Preis nicht. Keine Anlageberatung. '+esc(c.widget.note||'Mit dem Klick lädt der Vergleich von Tarifcheck; dabei werden Daten an den Anbieter übertragen.')+' (<a href="/datenschutz/">Datenschutz</a>).</small></div>';widget(box,c.widget);return;}
    box.innerHTML='<div class="gk-partner">'+(c.aida?'<b class="gk-aida">'+esc(c.aida.a)+'</b><p>'+esc(c.aida.i)+'</p><p>'+esc(c.aida.d)+'</p>':'<p>'+esc(en()?(c.en||c.de):c.de)+'</p>')+'<div class="gk-btns">'+(c.links||[{url:c.url,name:c.name}]).map(function(l){return '<a class="gk-btn" href="'+esc(l.url)+'" target="_blank" rel="noopener sponsored">'+esc(l.name)+' →</a>';}).join('')+'</div>'+(c.risk?'<small>'+esc(en()?(c.risk.en||c.risk.de):c.risk.de)+'</small>':'')+'<small class="gk-disc"><a href="'+(en()?'/werbung/?lang=en':'/werbung/')+'">'+(en()?'Ad':'Anzeige')+'</a> · '+(en()?'We may earn a commission. The price stays the same for you. Not investment advice.':'Wir erhalten ggf. eine Provision, für dich ändert sich der Preis nicht. Keine Anlageberatung.')+'</small></div>';});}
  /* Anmeldung im Hintergrund senden und Brevos Antwort direkt unter dem Feld zeigen.
     Klappt das nicht (alter Browser, Netz), geht das Formular wie bisher in einem neuen Tab ab. */
  function news(f){if(!f||!window.fetch||!window.FormData)return;f.addEventListener('submit',function(e){e.preventDefault();var msg=f.querySelector('.gk-news-msg'),btn=f.querySelector('button');btn.disabled=true;
    fetch(f.action,{method:'POST',body:new FormData(f)}).then(function(r){return r.json();}).then(function(j){msg.textContent=j&&j.message?j.message:'';msg.hidden=!msg.textContent;if(j&&j.success){f.querySelector('.gk-news-row').style.display='none';}else{btn.disabled=false;}})
    .catch(function(){btn.disabled=false;f.submit();});});}
  /* Vergleich des Anbieters erst nach dem Klick laden: Platz anlegen, dann das Skript des Anbieters nachladen. */
  function widget(box,w){var b=box.querySelector('.gk-load');if(!b)return;b.addEventListener('click',function(){if(b.disabled)return;b.disabled=true;var h=box.querySelector('.gk-widget');h.innerHTML='<div id="'+esc(w.id)+'"></div>';h.hidden=false;b.parentNode.style.display='none';var s=document.createElement('script');s.src=w.src;s.async=true;document.head.appendChild(s);});}
  window.GK_partnerRender=render;
  var css=document.createElement('style');css.textContent='.gk-news{position:relative}.gk-partner,.gk-news{border:1px dashed rgba(227,181,90,.45);border-radius:12px;padding:12px 14px;margin-top:12px;display:flex;flex-direction:column;gap:6px;font-size:.9rem}.gk-partner p{margin:0}.gk-partner .gk-aida{font-size:1.05rem;line-height:1.35}.gk-btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:4px}.gk-partner a.gk-btn{display:inline-flex;align-items:center;justify-content:center;padding:12px 20px;border-radius:12px;background:#e3b55a;color:#1b1407;font-weight:800;text-decoration:none;box-shadow:0 2px 10px rgba(227,181,90,.25);transition:filter .15s,transform .15s}.gk-partner a.gk-btn:hover,.gk-partner a.gk-btn:focus-visible{filter:brightness(1.08);transform:translateY(-1px)}.gk-partner button.gk-btn{display:inline-flex;align-items:center;justify-content:center;padding:12px 20px;border-radius:12px;border:0;background:#e3b55a;color:#1b1407;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 2px 10px rgba(227,181,90,.25);transition:filter .15s,transform .15s}.gk-partner button.gk-btn:hover,.gk-partner button.gk-btn:focus-visible{filter:brightness(1.08);transform:translateY(-1px)}.gk-widget{margin-top:6px;max-height:720px;overflow:auto;border-radius:10px}.gk-partner small.gk-disc{font-size:.66rem;opacity:.55;line-height:1.35}.gk-partner small.gk-disc a{color:inherit;font-weight:700;text-decoration:underline}.gk-partner small,.gk-news small{opacity:.7;font-size:.75rem}.gk-news-row{display:flex;gap:8px;flex-wrap:wrap}.gk-news input{flex:1 1 200px;padding:9px 11px;border-radius:9px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit}.gk-news button{padding:9px 14px;border-radius:9px;border:0;background:#e3b55a;color:#1b1407;font-weight:800}.gk-news .gk-news-msg{opacity:1;font-size:.85rem;font-weight:700}';
  document.head.appendChild(css);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){render();});else render();
})();
