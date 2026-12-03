/* Zwei offene Tabs: Was Tab B speichert, darf Tab A beim nächsten eigenen Speichern nicht mit älteren Zahlen überschreiben.
   Außerdem: kein endloses Hin-und-her-Speichern zwischen den Tabs. */
const { chromium } = require('playwright');
const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); const bad = [], errs = [];
  const setup = await c.newPage();
  await setup.goto(base + '/robots.txt');
  await setup.evaluate(() => {
    localStorage.setItem('geldkompass.v3', JSON.stringify({ mode: 'own', onboarded: 1, calc: {}, own: { entries: [{ id: 'e1', title: 'Gehalt', amount: 2000, type: 'income', cat: 'Gehalt', freq: 'monthly', date: '2026-01-01' }], debts: [], hold: [], items: [] } }));
    localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); localStorage.setItem('geld-kompass-currency', 'EUR');
  });
  await setup.close();
  const A = await c.newPage(), B = await c.newPage();
  for (const p of [A, B]) { p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/app/?lang=de#overview'); await p.waitForTimeout(1500); }
  await A.evaluate(() => { window.__ev = 0; addEventListener('storage', e => { if (e.key === 'geldkompass.v3') window.__ev++; }); });
  await B.evaluate(() => { window.__ev = 0; addEventListener('storage', e => { if (e.key === 'geldkompass.v3') window.__ev++; }); });
  // Tab B: neue Buchung (über den Speicher von B, wie es die App beim Speichern tut)
  await B.evaluate(() => { const S = JSON.parse(localStorage.getItem('geldkompass.v3')); S.own.entries.push({ id: 'e2', title: 'Miete Leipzig', amount: 650, type: 'income', cat: 'Mieteinnahmen', freq: 'monthly', date: '2026-01-03' }); localStorage.setItem('geldkompass.v3', JSON.stringify(S)); });
  await A.waitForTimeout(800);
  // Tab A speichert danach selbst (Berichtsmonat wählen)
  await A.evaluate(() => { const s = document.querySelector('#mrCard [data-mrpick]'); if (!s) throw new Error('Monatswahl fehlt'); s.value = s.options[s.options.length - 1].value; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await A.waitForTimeout(3000);
  const ids = await A.evaluate(() => JSON.parse(localStorage.getItem('geldkompass.v3')).own.entries.map(e => e.id).sort().join(','));
  if (ids !== 'e1,e2') bad.push('Buchung aus Tab B überschrieben: ' + ids);
  const evA = await A.evaluate(() => window.__ev), evB = await B.evaluate(() => window.__ev);
  if (evA + evB > 6) bad.push('Tabs speichern endlos hin und her: ' + evA + '/' + evB + ' Ereignisse in 3,8 s');
  if (errs.length) bad.push('JS-Fehler: ' + errs[0]);
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('OK multi-tab (Buchung aus zweitem Tab bleibt, ' + (evA + evB) + ' Sync-Ereignisse)');
})();
