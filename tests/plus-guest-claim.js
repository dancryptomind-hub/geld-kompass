/* Plus ohne Konto gekauft (auch mit Testzeit): Die Danke-Seite führt zu „Konto anlegen“ / „Anmelden“ und merkt sich den Kaufbeleg.
   Nach der Anmeldung schickt die App den Beleg mit, damit der Kauf auch bei anderer Konto-E-Mail zugeordnet wird. */
const { chromium } = require('playwright');
const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765';
const SID = 'cs_live_' + 'a'.repeat(40);
(async () => {
  const b = await chromium.launch(); const bad = [];
  async function danke(status) {
    const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await c.route('**/*', r => { const u = r.request().url(); if (u.startsWith(BASE)) return r.continue();
      if (u.includes('/functions/v1/billing-status')) return r.fulfill({ json: status, headers: { 'access-control-allow-origin': '*' } });
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      return r.abort(); });
    await p.goto(BASE + '/plus/danke/?lang=de&session_id=' + SID); await p.waitForTimeout(1800);
    const out = await p.evaluate(() => ({ text: document.body.innerText, signup: (document.querySelector('a[href*="action=signup"][href*="next=plus"]') || {}).href || '', login: [...document.querySelectorAll('a')].some(a => /\/konto\/\?lang=de&next=plus$/.test(a.getAttribute('href') || '')), claim: localStorage.getItem('gk-plus-claim') }));
    out.errs = errs; await c.close(); return out;
  }
  for (const st of ['trialing', 'active']) {
    const g = await danke({ kind: 'plus', guest: true, status: st });
    if (!/Letzter Schritt/.test(g.text)) bad.push(st + ' Gast: kein Hinweis auf Konto');
    if (!g.signup || !g.login) bad.push(st + ' Gast: Knöpfe Konto anlegen/Anmelden fehlen');
    if (g.claim !== SID) bad.push(st + ' Gast: Kaufbeleg nicht gemerkt: ' + g.claim);
    if (st === 'trialing' && !/Testzeit läuft/.test(g.text)) bad.push('Testzeit-Hinweis fehlt');
    if (g.errs.length) bad.push('JS-Fehler Danke-Seite: ' + g.errs[0]);
  }
  const k = await danke({ kind: 'plus', guest: false, status: 'trialing' });
  if (/Letzter Schritt/.test(k.text) || k.claim) bad.push('Mit Konto gekauft: Gast-Hinweis darf nicht erscheinen');

  // App: angemeldet, bestätigte E-Mail, Beleg gemerkt -> billing-claim mit session_id, danach Beleg gelöscht
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const calls = [];
  await c.addInitScript(sid => { const exp = Math.floor(Date.now() / 1000) + 3600; localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 }));
    if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('gk-plus-claim', sid); localStorage.setItem('gk-plus-secret', 'd'.repeat(64)); }
    localStorage.setItem('gk.account.v1', JSON.stringify({ access_token: 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify({ sub: 'u1', exp })) + '.x', refresh_token: 'r', expires_at: exp, expires_in: 3600, token_type: 'bearer', user: { id: 'u1', email: 'andere@adresse.de', aud: 'authenticated', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: {} } })); }, SID);
  await c.route('**/*', r => { const u = r.request().url(); if (u.startsWith(BASE)) return r.continue();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (u.includes('/auth/v1/user')) return r.fulfill({ json: { id: 'u1', email: 'andere@adresse.de', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: {}, aud: 'authenticated' }, headers: cors });
    if (u.includes('/functions/v1/')) { calls.push(u.split('/v1/')[1] + ' ' + (r.request().postData() || '')); return r.fulfill({ json: u.includes('billing-claim') ? { claimed: 1 } : {}, headers: cors }); }
    return r.abort(); });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/app/?lang=de#plus'); await p.waitForTimeout(3500);
  const claim = calls.find(x => x.startsWith('billing-claim'));
  if (!claim) bad.push('App ruft billing-claim nicht auf: ' + calls.join(' | '));
  else if (!claim.includes(SID) || !claim.includes('d'.repeat(64))) bad.push('billing-claim ohne Kaufnachweis (Session + Geheimnis): ' + claim);
  if (await p.evaluate(() => localStorage.getItem('gk-plus-claim') || localStorage.getItem('gk-plus-secret'))) bad.push('Kaufnachweis nach Übernahme nicht gelöscht');
  if (errs.length) bad.push('JS-Fehler App: ' + errs[0]);
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('OK plus-guest-claim (Danke-Seite führt Gäste zum Konto, App übergibt Kaufbeleg)');
})();
