/* Bezahlweg (Stripe über Supabase Edge Functions), mit nachgestellten Server-Antworten:
   ausgeschaltet keine Kaufknöpfe, eingeschaltet Plus-Fenster (Jahr vorausgewählt), direkte Registrierung ohne Konto,
   Weiterleitung zur Stripe-Checkout-Seite, Danke-Seite für Plus und Arbeitsbuch-Download, Arbeitsbuch-Kaufknopf. */
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  await require("./whitelabel-wise-ui")();
  await require("./whitelabel-interval-ui")();
  await require("./whitelabel-embed-ui")();
  await require("./whitelabel-guest-ui")();
  await require("./whitelabel-offer-ui")();
  await require("./account-chip")();
  await require("./partner-render")();
  const engine=process.env.GK_TEST_BROWSER==='webkit'?require('playwright').webkit:chromium; const base=process.env.GK_TEST_BASE||'http://localhost:8765'; const b = await engine.launch(); const bad = [];
  const cfg = fs.readFileSync(__dirname + '/../billing-config.js', 'utf8');
  const appSource = fs.readFileSync(__dirname + '/../app/index.html', 'utf8');
  if (!appSource.includes('Stripe wird geöffnet …') || !appSource.includes('Opening Stripe …') || !appSource.includes('Dein gewählter Tarif wird sicher vorbereitet.')) bad.push('Plus-Klick zeigt keinen klaren Kassenstatus');
  async function page(enabled, statusBody, plusEnabled = enabled, reportEnabled = plusEnabled) {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', locale: 'de-DE' }); const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    p.setDefaultTimeout(60000);
    await p.route('**/billing-config.js*', r => r.fulfill({ contentType: 'text/javascript', body: cfg.replace(/enabled: (true|false)/, 'enabled: '+enabled).replace(/plusEnabled: (true|false)/, 'plusEnabled: '+plusEnabled).replace(/reportEnabled: (true|false)/, 'reportEnabled: '+reportEnabled) }));
    p.calls = [];
    await p.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => { const u = r.request().url(); p.calls.push(u.split('/v1/')[1] + ' ' + (r.request().postData() || '')); if (/billing-checkout/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_test_mock' }) }); if (/billing-status/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(statusBody || {}) }); return r.fulfill({ status: 404, body: '{}' }); });
    await p.route('https://checkout.stripe.com/**', r => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe Checkout (Test)</h1>' }));
    return p;
  }
  // Arbeitsbuch-Verkauf allein darf Plus und Reports nicht öffnen.
  let workbookOnly = await page(true, {}, false);
  await workbookOnly.goto(base + '/app/?lang=de#plus');
  await workbookOnly.locator('#plusGo').waitFor();
  if (!(await workbookOnly.locator('#plusGo').isDisabled())) bad.push('Arbeitsbuch-Freigabe öffnet Plus');
  await workbookOnly.evaluate(() => { const st=JSON.parse(localStorage.getItem('geldkompass.v3')||'{}');st.mode='own';localStorage.setItem('geldkompass.v3',JSON.stringify(st)); });
  await workbookOnly.goto(base + '/app/?lang=de&wb_check=own#data');
  await workbookOnly.locator('#frCard').filter({hasText:'Dein Freiheits-Report'}).waitFor();
  if (!(await workbookOnly.locator('#frCard').innerText()).includes('Bald erhältlich')) bad.push('Eigene Daten für Report-Sperrprüfung nicht geladen');
  if (await workbookOnly.locator('[data-fr-buy]').count()) bad.push('Arbeitsbuch-Freigabe öffnet Reports');
  await workbookOnly.context().close();
  // 1) ausgeschaltet
  let p = await page(false);
  await p.goto(base + '/app/?lang=de#plus'); await p.waitForTimeout(1500);
  let d = await p.evaluate(() => { const x = document.getElementById('plusDlg'); return x ? { open: x.open, dis: x.querySelector('#plusGo').disabled, msg: x.querySelector('#plusMsg').innerText } : null; });
  if (!d || !d.open || !d.dis || !/eingerichtet|Kauf wird gerade freigeschaltet/.test(d.msg)) bad.push('Ausgeschaltet: Plus-Fenster falsch: ' + JSON.stringify(d));
  await p.goto(base + '/arbeitsbuch/'); await p.waitForTimeout(600);
  if (!(await p.evaluate(() => document.getElementById('abBuy').hidden))) bad.push('Ausgeschaltet: Arbeitsbuch-Kaufknopf sichtbar');
  // 2) eingeschaltet, ohne Konto
  p = await page(true);
  await p.goto(base + '/app/?lang=de#plus'); await p.waitForTimeout(1500);
  if (p.errs.length) console.log('ERRS', p.errs); d = await p.evaluate(() => { const x = document.getElementById('plusDlg'); if (!x) return { yearly: false, text: 'kein Dialog ' + location.hash + ' ' + !!window.GK_BILLING }; return { yearly: x.querySelector('input[value=plus_yearly]').checked, text: x.innerText }; });
  if (!d.yearly || !/49,95\s€ pro Jahr/.test(d.text) || !/5,95\s€ pro Monat/.test(d.text) || !/4,16\s€ im Monat/.test(d.text)) bad.push('Plus-Fenster Preise/Vorauswahl falsch: ' + d.text.replace(/\n/g, ' | ').slice(0, 300));
  // Plus-Abo ohne Konto: erst bezahlen (Gastkauf), danach Konto anlegen.
  const goText = await p.locator('#plusGo').innerText();
  if (/Konto erstellen/.test(goText)) bad.push('Plus-Abo ohne Konto zeigt noch "Konto erstellen": ' + goText);
  await p.click('#plusGo');
  await p.waitForURL(/checkout\.stripe\.com/, { timeout: 5000 }).catch(() => bad.push('Plus-Abo ohne Konto führt nicht zur Kasse: ' + p.url()));
  if (!p.calls.some(c => /billing-checkout/.test(c) && /plus_yearly/.test(c))) bad.push('Plus-Abo ohne Konto: Kasse nicht aufgerufen ' + JSON.stringify(p.calls));
  { const call = p.calls.find(c => /billing-checkout/.test(c) && /plus_yearly/.test(c)) || ''; const st = await p.context().storageState(); const org = (st.origins || []).find(o => o.origin === new URL(base).origin) || { localStorage: [] }; const sec = (org.localStorage.find(x => x.name === 'gk-plus-secret') || {}).value || '';
    const want = require('crypto').createHash('sha256').update(sec).digest('hex'); if (!/^[a-f0-9]{64}$/.test(sec) || !call.includes('"claim_hash":"' + want + '"')) bad.push('Plus-Gastkauf ohne Kaufgeheimnis/Hash: ' + call.slice(0, 200)); }
  // Pässe (5/10 Jahre) brauchen weiter erst das Konto.
  await p.goto(base + '/app/?lang=de#plus'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const r = document.querySelector('#plusDlg input[value=plus_5y]'); if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } });
  if (!/Konto erstellen/.test(await p.locator('#plusGo').innerText())) bad.push('Plus-Pass ohne Konto muss zuerst zum Konto führen');
  // Stufe Max: eigener Tarifsatz, kein Gratis-Test, Gastkauf geht als max_yearly zur Kasse.
  await p.goto(base + '/app/?lang=de&stufe=max#plus'); await p.waitForTimeout(1500);
  await p.click('#plusDlg [data-plan-tier=max] >> nth=0');
  const mx = await p.locator('#plusDlg').innerText();
  if (!/99,95\s€ pro Jahr/.test(mx) || !/12,95\s€ pro Monat/.test(mx) || !/Freiheits-Report/.test(mx)) bad.push('Max-Tarife falsch: ' + mx.replace(/\n/g, ' | ').slice(0, 300));
  if (/kostenlos testen/.test(await p.locator('#plusGo').innerText())) bad.push('Max verspricht einen Gratis-Test');
  await p.click('#plusGo'); await p.waitForURL(/checkout\.stripe\.com/, { timeout: 5000 }).catch(() => bad.push('Max ohne Konto führt nicht zur Kasse'));
  if (!p.calls.some(c => /billing-checkout/.test(c) && /max_yearly/.test(c))) bad.push('Max: Kasse nicht mit max_yearly aufgerufen ' + JSON.stringify(p.calls));
  // Arbeitsbuch als Gast → Stripe Checkout
  await p.goto(base + '/arbeitsbuch/'); await p.waitForTimeout(600);
  if (await p.evaluate(() => document.getElementById('abBuy').hidden)) bad.push('Eingeschaltet: Arbeitsbuch-Kaufknopf fehlt');
  else { await p.click('#abBuy'); await p.waitForURL('https://checkout.stripe.com/**', { timeout: 5000 }).catch(() => bad.push('Keine Weiterleitung zu Stripe Checkout')); if (!p.calls.some(c => /billing-checkout .*"item":"workbook"/.test(c))) bad.push('Arbeitsbuch-Checkout falsch aufgerufen: ' + p.calls); }
  await p.goto(base + '/arbeitsbuch/'); await p.waitForTimeout(600);
  if (!/WhatsApp-Kanal/.test(await p.evaluate(() => (document.querySelector('.abcode') || {}).innerText || ''))) bad.push('Arbeitsbuch ohne Kanal-Hinweis zum Rabattcode');
  // Aktionslink ?code=KOMPASS20 → Preis 7,96 € (20 % auf 9,95 €) angezeigt und Code an den Server übergeben
  p = await page(true);
  await p.goto(base + '/arbeitsbuch/?code=kompass20'); await p.waitForTimeout(600);
  const pr = await p.evaluate(() => document.getElementById('abBuy').innerText + ' | ' + (document.querySelector('.abcode') || {}).innerText);
  if (!/7,96/.test(pr) || !/KOMPASS20/.test(pr)) bad.push('Aktionslink zeigt keinen Rabatt: ' + pr);
  await p.click('#abBuy'); await p.waitForURL('https://checkout.stripe.com/**', { timeout: 5000 }).catch(() => {});
  if (!p.calls.some(c => /"code":"KOMPASS20"/.test(c))) bad.push('Aktionscode nicht an Checkout übergeben: ' + p.calls);
  // 3) Danke-Seite
  p = await page(true, { kind: 'gk_workbook_de', status: 'paid', download: 'https://example.com/arbeitsbuch.pdf?token=x' });
  await p.goto(base + '/plus/danke/?lang=de&session_id=cs_test_' + 'a'.repeat(30)); await p.waitForTimeout(1500);
  const wb = await p.evaluate(() => { const a = document.querySelector('#thxState a'); return a ? a.href : document.getElementById('thxState').innerText; });
  if (!/arbeitsbuch\.pdf/.test(wb)) bad.push('Danke-Seite ohne Download: ' + wb);
  p = await page(true, { kind: 'plus', status: 'active' });
  await p.goto(base + '/plus/danke/?lang=de&session_id=cs_test_' + 'b'.repeat(30)); await p.waitForTimeout(1500);
  if (!/Plus ist aktiv/.test(await p.evaluate(() => document.getElementById('thxState').innerText))) bad.push('Danke-Seite: Plus nicht bestätigt');
  // Dankeschön: nach dem Arbeitsbuch-Kauf 30 Tage Plus gratis → Link in die App, Plus-Fenster zeigt das Angebot
  p = await page(true, { kind: 'gk_workbook_de', status: 'paid', download: 'https://example.com/arbeitsbuch.pdf?token=x' });
  const sid = 'cs_test_' + 'c'.repeat(30);
  await p.goto(base + '/plus/danke/?lang=de&session_id=' + sid); await p.waitForTimeout(1500);
  const tg = await p.evaluate(() => { const a = document.getElementById('trialGo'); return a ? a.getAttribute('href') : ''; });
  if (!tg.includes('trial=' + sid) || !/30 Tage kostenlos/.test(await p.evaluate(() => document.getElementById('thxState').innerText))) bad.push('Danke-Seite ohne 30-Tage-Angebot: ' + tg);
  else { await p.goto(base + '' + tg); await p.waitForTimeout(1500);
    const td = await p.evaluate(() => { const x = document.getElementById('plusDlg'); return x ? x.querySelector('#plusGo').innerText + ' | ' + ((x.querySelector('.plustrial') || {}).innerText || '') : 'kein Dialog'; });
    if (!/Kostenloses Konto erstellen/.test(td) || !/ersten 30 Tage sind kostenlos/.test(td)) bad.push('Plus-Fenster führt Gast mit Gratis-Angebot nicht zuerst zum Konto: ' + td); }
  p = await page(true, { kind: 'plus', status: 'trialing' });
  await p.goto(base + '/plus/danke/?lang=de&session_id=' + 'cs_test_' + 'd'.repeat(30)); await p.waitForTimeout(1500);
  if (!/kostenlose Plus-Testzeit läuft/.test(await p.evaluate(() => document.getElementById('thxState').innerText))) bad.push('Danke-Seite: Testphase nicht bestätigt');
  await b.close();
  if (bad.length) { console.error('Bezahlweg FEHLER', bad); process.exit(1); }
  console.log('Bezahlweg: ausgeschaltet ohne Kaufknöpfe, Plus-Fenster (Jahr vorausgewählt, 49,95 € / 5,95 €), Anmeldung nötig, Arbeitsbuch-Checkout, Danke-Seite mit Download und Plus-Bestätigung, 30 Tage Plus gratis für Arbeitsbuch-Käufer');
})();
