/* Partner-Plätze: richtige Links je Sprache, Bitget auf Deutsch und Englisch (nicht für London-Zeitzone), Platz je Sprache mit eigenem Partner,
   Newsletter-Formular je Sprache an die eigene Brevo-Liste (DE: MUIFAPNx…, EN: MUIFAHvk…). */
const { chromium } = require('playwright');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch(); const bad = []; const check = (ok, n) => { if (!ok) bad.push(n); };
  try {
    for (const [path, lang] of [['/rechner/bitcoin-in-euro/', 'de'], ['/en/calculators/btc-to-eur/', 'en']]) {
      const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage();
      await p.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
      await p.waitForFunction(() => typeof window.GK_partnerRender === 'function');
      const r = await p.evaluate(() => {
        const links = k => { const el = document.querySelector('[data-partner="' + k + '"]'); return el && !el.hidden ? [...el.querySelectorAll('a[rel~=sponsored]')].map(a => a.href) : null; };
        window.GK_PARTNER.tagesgeld = { de: { url: 'https://de.example/', name: 'DE-Partner', de: 'Text' }, en: { url: 'https://en.example/', name: 'EN-Partner', en: 'Text' } };
        window.GK_PARTNER.ruhestand = { de: { url: 'https://nur-de.example/', name: 'Nur DE', de: 'Text' } };
        if (!document.querySelector('[data-partner="newsletter"]')) { const n = document.createElement('div'); n.setAttribute('data-partner', 'newsletter'); document.body.appendChild(n); }
        for (const k of ['tagesgeld', 'ruhestand', 'internet', 'energie']) { const d = document.createElement('div'); d.setAttribute('data-partner', k); d.hidden = true; document.body.appendChild(d); }
        window.GK_partnerRender();
        const aida = k => { const el = document.querySelector('[data-partner="' + k + '"]'); return el && !el.hidden ? [...el.querySelectorAll('.gk-partner > *')].map(n => n.tagName + (n.classList.contains('gk-aida') ? '.aida' : '')).join(' ') : null; };
        const btn = k => { const el = document.querySelector('[data-partner="' + k + '"]'); return el && !el.hidden ? el.querySelectorAll('a.gk-btn').length : 0; };
        const ze = document.querySelector('[data-partner="energie"] small.gk-disc');
        return { btnE: btn('energie'), btnI: btn('internet'), ohneGrossesLabel: !document.querySelector('.gk-ad'), hinweis: ze ? ze.textContent : '', hinweisKlein: ze ? parseFloat(getComputedStyle(ze).fontSize) <= 11.5 : false, internet: links('internet'), energie: links('energie'), aidaE: aida('energie'), aidaI: aida('internet'), wallet: links('wallet'), boerse: links('boerse'), tg: links('tagesgeld'), rs: links('ruhestand'), rel: [...document.querySelectorAll('[data-partner] a[rel~=sponsored]')].every(a => a.target === '_blank' && /noopener/.test(a.rel)),
          news: [...document.querySelectorAll('[data-partner="newsletter"] form')].map(f => ({ action: f.action, locale: (f.querySelector('input[name=locale]') || {}).value, email: !!f.querySelector('input[type=email][name=EMAIL][required]'), trap: !!f.querySelector('input[name=email_address_check]') })) };
      });
      check(JSON.stringify(r.wallet) === JSON.stringify(['https://shop.ledger.com/?r=1e97005dc72e', 'https://onekey.so/r/G3MP1J']), path + ': Ledger/OneKey falsch ' + JSON.stringify(r.wallet));
      check(JSON.stringify(r.boerse) === JSON.stringify(['https://partner.bitget.com/bg/WQNQEN']), path + ': Bitget fehlt (' + lang + ') ' + JSON.stringify(r.boerse));
      check(JSON.stringify(r.tg) === JSON.stringify([lang === 'de' ? 'https://de.example/' : 'https://en.example/']), path + ': Partner je Sprache falsch ' + JSON.stringify(r.tg));
      check(lang === 'de' ? JSON.stringify(r.rs) === JSON.stringify(['https://nur-de.example/']) : r.rs === null, path + ': fehlende Sprache nicht leer ' + JSON.stringify(r.rs));
      check(r.rel, path + ': Partner-Links ohne noopener/neuen Tab');
      /* CHECK24 (nur deutsch): DSL, Strom, Gas; Aufbau Aufmerksamkeit > Interesse > Wunsch > Handlung (Knöpfe). */
      const K = 'https://a.check24.net/misc/click.php?pid=1182014&aid=18&deep=';
      if (lang === 'de') {
        check(JSON.stringify(r.internet) === JSON.stringify([K + 'dsl-anbieterwechsel&cat=4']), path + ': DSL-Link falsch ' + JSON.stringify(r.internet));
        check(JSON.stringify(r.energie) === JSON.stringify([K + 'stromanbieter-wechseln&cat=1', K + 'gasanbieter-wechseln&cat=3']), path + ': Strom/Gas-Links falsch ' + JSON.stringify(r.energie));
        check(r.aidaE === 'B.aida P P DIV SMALL' && r.btnE === 2, path + ': AIDA-Aufbau Energie falsch ' + r.aidaE + ' / Knöpfe ' + r.btnE);
        check(r.aidaI === 'B.aida P P DIV SMALL' && r.btnI === 1, path + ': AIDA-Aufbau Internet falsch ' + r.aidaI + ' / Knöpfe ' + r.btnI);
        check(r.ohneGrossesLabel && r.hinweis.startsWith('Anzeige') && r.hinweisKlein, path + ': Kasten: grosses Partner-Label noch da oder Hinweis nicht klein ' + JSON.stringify({ l: r.ohneGrossesLabel, h: r.hinweis, k: r.hinweisKlein }));
      } else check(r.internet === null && r.energie === null, path + ': CHECK24 darf auf Englisch nicht erscheinen');
      /* Volle Adresse samt '==' am Ende: ohne die zwei Zeichen antwortet Brevo nur mit „Invalid token“. */
      const want = lang === 'de' ? '/serve/MUIFAPNxLYM8' : '/serve/MUIFAHvkiQ5m';
      check(r.news.length > 0 && r.news.every(f => f.action.startsWith('https://31e773d5.sibforms.com' + want) && /^https:\/\/31e773d5\.sibforms\.com\/serve\/[A-Za-z0-9_-]{210}==$/.test(f.action) && f.locale === lang && f.email && f.trap), path + ': Newsletter-Formular falsch ' + JSON.stringify(r.news));
      /* Britische Besucher (Zeitzone Europe/London) sehen Bitget nicht, Ledger/OneKey schon. */
      const cl = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/London' }); const pl = await cl.newPage();
      await pl.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      await pl.goto(base + path, { waitUntil: 'load', timeout: 90000 }); await pl.waitForFunction(() => typeof window.GK_partnerRender === 'function');
      const lon = await pl.evaluate(() => { const l = k => { const el = document.querySelector('[data-partner="' + k + '"]'); return el && !el.hidden ? el.querySelectorAll('a[rel~=sponsored]').length : 0; }; return { boerse: l('boerse'), wallet: l('wallet') }; });
      check(lon.boerse === 0 && lon.wallet === 2, path + ': London-Besucher sehen Bitget oder verlieren Ledger/OneKey ' + JSON.stringify(lon));
      await cl.close();
      /* Anmeldung: Antwort von Brevo erscheint unter dem Feld, die Seite bleibt stehen, das Eingabefeld verschwindet. */
      let posted = null;
      await p.route('https://31e773d5.sibforms.com/**', r => { posted = r.request().method(); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ success: true, message: 'TEST-' + lang }) }); });
      const before = p.url();
      const f = p.locator('[data-partner="newsletter"] form').first();
      await f.locator('input[type=email]').fill('pruefung@example.invalid');
      await f.locator('button').click();
      await p.waitForFunction(() => { const m = document.querySelector('[data-partner="newsletter"] .gk-news-msg'); return m && !m.hidden; }, null, { timeout: 15000 }).catch(() => {});
      const after = await f.evaluate(el => ({ msg: el.querySelector('.gk-news-msg').textContent, rowShown: getComputedStyle(el.querySelector('.gk-news-row')).display !== 'none' }));
      check(posted === 'POST' && after.msg === 'TEST-' + lang && !after.rowShown && p.url() === before, path + ': Anmeldung zeigt keine Antwort unter dem Feld ' + JSON.stringify({ posted, after }));
      await c.close();
    }
    /* Tarifcheck-Karten (Girokonto, Kfz, Handytarife): vor dem Klick keine Anfrage an Dritte, nach dem Klick Platz-Kennung und Skript von Tarifcheck. */
    for (const [page, slot, btnText, id, script] of [
      ['/ratgeber/girokonto-gebuehren-sparen/', 'girokonto', /Girokonten vergleichen/, 'tcpp-iframe-giro', 'https://form.partner-versicherung.de/widgets/207896/tcpp-iframe-giro/giro-iframe.js'],
      ['/ratgeber/kfz-versicherung-wechseln/', 'kfz', /Kfz-Versicherung vergleichen/, 'kfz-iframe', 'https://www.tarifcheck-partnerprogramm.de/widgets/207896/kfz-iframe/kfz-iframe.js'],
      ['/ratgeber/handy-internet-sparen/', 'mobilfunk', /Handytarife vergleichen/, 'c24pp-mobileservice-iframe', 'https://files.check24.net/widgets/auto/1182014/c24pp-mobileservice-iframe/sim-only-iframe.js'],
    ]) {
      const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage(); const ext = [];
      await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue(); ext.push(u); return r.abort(); });
      await p.goto(base + page, { waitUntil: 'load', timeout: 90000 });
      await p.waitForFunction(() => typeof window.GK_partnerRender === 'function');
      const vor = ext.filter(u => /partner-versicherung|tarifcheck|check24/.test(u)).length;
      check(vor === 0, slot + ': Anfrage an Tarifcheck schon vor dem Klick (' + vor + ')');
      const btn = p.locator('[data-partner="' + slot + '"] button.gk-load');
      check(await btn.count() === 1 && btnText.test(await btn.textContent()), slot + ': Knopf fehlt');
      check(await p.locator('[data-partner="' + slot + '"] .gk-disc a[href="/werbung/"]').count() === 1, slot + ': Anzeige-Hinweis fehlt');
      await btn.click(); await p.waitForTimeout(800);
      check(await p.locator('#' + id).count() === 1, slot + ': Platz ' + id + ' nicht angelegt');
      check(ext.some(u => u === script), slot + ': Skript von Tarifcheck nicht angefordert');
      await c.close();
    }
    /* Safari (sperrt Drittanbieter-Cookies): der Knopf ist ein Link in neuen Tab statt eingebettetem Vergleich; vor dem Klick keine Anfrage an Dritte. */
    for (const [page, slot, href, pixel] of [
      ['/ratgeber/girokonto-gebuehren-sparen/', 'girokonto', 'https://girokonto.check24.de/vergleich/?scope=TARIFCHECK&cpid=tarifcheck24&cpref=207896_1226_', 'https://a.partner-versicherung.de/click.php?pixel=yes&partner_id=207896'],
      ['/ratgeber/kfz-versicherung-wechseln/', 'kfz', 'https://form.partner-versicherung.de/show2.php?aid=1226&cid=6&partner_id=207896&insurance_id=6&deviceoutput=desktop', 'https://a.partner-versicherung.de/click.php?pixel=yes&partner_id=207896'],
      ['/ratgeber/handy-internet-sparen/', 'mobilfunk', 'https://a.check24.net/misc/click.php?pid=1182014&aid=18&deep=handytarife&cat=7', null],
    ]) {
      const c = await b.newContext({ serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15' }); const p = await c.newPage(); const ext = [];
      await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue(); ext.push(u); return r.abort(); });
      await p.goto(base + page, { waitUntil: 'load', timeout: 90000 });
      await p.waitForFunction(() => typeof window.GK_partnerRender === 'function');
      const a = p.locator('[data-partner="' + slot + '"] a.gk-out');
      check(await a.count() === 1 && await a.getAttribute('href') === href && /sponsored/.test(await a.getAttribute('rel')) && await a.getAttribute('target') === '_blank', slot + ' Safari: Link fehlt oder falsch');
      check(await p.locator('[data-partner="' + slot + '"] button.gk-load').count() === 0, slot + ' Safari: eingebetteter Knopf darf nicht erscheinen');
      check(ext.filter(u => /partner-versicherung|tarifcheck|check24/.test(u)).length === 0, slot + ' Safari: Anfrage an Dritte vor dem Klick');
      await a.evaluate(el => el.addEventListener('click', e => e.preventDefault())); await a.click(); await p.waitForTimeout(500);
      check(!pixel || ext.some(u => u.startsWith(pixel)), slot + ' Safari: Klick wird nicht gemeldet');
      await c.close();
    }
    /* Übersichtsseiten: jede Kachel hat ein Symbol und ein Ziel, das es gibt; der Ratgeber führt in vier Schritten. */
    for (const [page, schritte] of [['/ratgeber/', 4], ['/rechner/', 0], ['/en/calculators/', 0]]) {
      const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage();
      await p.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      await p.goto(base + page, { waitUntil: 'load', timeout: 90000 });
      const r = await p.evaluate(() => ({ cards: [...document.querySelectorAll('main .more.ic a')].map(a => ({ href: a.getAttribute('href'), ico: !!a.querySelector('.ico'), txt: (a.textContent || '').trim().length })), steps: document.querySelectorAll('ol.steps > li.step').length, nums: [...document.querySelectorAll('.step-n')].map(n => n.textContent) }));
      check(r.cards.length > 8 && r.cards.every(k => k.ico && k.txt > 10), page + ': Kachel ohne Symbol oder Text');
      check(r.steps === schritte && (schritte === 0 || r.nums.join() === '1,2,3,4'), page + ': Schritte falsch ' + JSON.stringify([r.steps, r.nums]));
      for (const k of r.cards) { const u = new URL(k.href, base + page); const res = await c.request.get(u.href); check(res.status() === 200, page + ': Ziel fehlt ' + k.href); }
      await c.close();
    }
    /* Alle öffentlichen Seiten: kein altes Kachel-Raster ohne Symbole mehr; Ratgeber mit Partner-Link: Partnerkasten unter der Zahl, kein „Alle Kosten“-Knopf. */
    {
      const fs = require('node:fs'), path = require('node:path'); const alt = [];
      (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['.git', 'node_modules', 'scripts', 'tests', 'vendor', '_Backups', 'app', 'konto'].includes(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) { const s = fs.readFileSync(p, 'utf8'); if (s.includes('<div class="more">') && s.includes('/ui.css')) alt.push(p); } } })('.');
      check(alt.length === 0, 'Altes Kachel-Raster ohne Symbole auf: ' + alt.slice(0, 5).join(', '));
      for (const slug of ['internet-anschluss-guenstiger', 'handy-internet-sparen', 'strom-gas-wechseln', 'kfz-versicherung-wechseln', 'girokonto-gebuehren-sparen']) {
        const s = fs.readFileSync('ratgeber/' + slug + '/index.html', 'utf8');
        check(!s.includes('href="/app/#recurring"') && s.includes('id="rgBridge"') && s.indexOf('id="rgRes"') < s.indexOf('data-partner=') && s.indexOf('data-partner=') < s.indexOf('Rechenbeispiel ohne Gewähr'), slug + ': Partnerkasten nicht im Fokus (Knopf/Brücke/Reihenfolge)');
      }
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error('Partner-Plätze: ' + bad.join('; '));
  console.log('Partner-Plätze: Ledger/OneKey, Bitget DE+EN (London ausgeblendet), Partner je Sprache, Newsletter-Liste je Sprache.');
};
