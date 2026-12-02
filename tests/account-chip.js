/* Kopfzeile zeigt sofort, ob man angemeldet ist (DE/EN); ohne Sitzung "Anmelden". */
const { chromium } = require('playwright');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch(), bad = [];
  const session = { currentSession: { access_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email: 'kunde@example.com', email_confirmed_at: '2026-12-02T10:00:00Z', is_anonymous: false } } };
  for (const [path, inTxt, outTxt] of [['/einbinden/', 'Angemeldet', 'Anmelden'], ['/en/embed/', 'Signed in', 'Sign in']]) {
    for (const signedIn of [true, false]) {
      const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage(); const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      if (signedIn) await c.addInitScript(s => localStorage.setItem('gk.account.v1', JSON.stringify(s)), session);
      await p.goto(base + path, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(500);
      const chip = p.locator('header.top .gk-acct');
      const n = await chip.count(), t = n ? (await chip.innerText()).replace(/\s+/g, ' ') : '';
      if (n !== 1) bad.push(path + (signedIn ? ' angemeldet' : ' abgemeldet') + ': Chip-Anzahl ' + n);
      else if (signedIn && !(t.includes(inTxt) && t.includes('kunde@example.com'))) bad.push(path + ': angemeldet falsch: ' + t);
      else if (!signedIn && t.trim() !== outTxt) bad.push(path + ': abgemeldet falsch: ' + t);
      else if (!/^\/(en\/)?konto|\/konto\//.test(new URL(await chip.getAttribute('href'), base).pathname)) bad.push(path + ': Chip führt nicht zum Konto');
      if (errs.length) bad.push(path + ': JS-Fehler ' + errs);
      await c.close();
    }
  }
  await b.close();
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('Account chip: signed-in state visible in header (DE/EN).');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
