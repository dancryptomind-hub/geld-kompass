/* Selbstauskunft und Monatsvergleich (Max): mit eingeschaltetem Schalter Knöpfe und Dokumente, mit ausgeschaltetem nichts.
   Braucht den Plus-Code (PLUS_BUNDLE), sonst übersprungen. */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const BASE = process.env.GK_TEST_BASE || 'http://localhost:8765';
(async () => {
  const b = await chromium.launch(), bad = [];
  for (const on of [true, false]) {
    const c = await b.newContext({ serviceWorkers: 'block', locale: 'de-DE' });
    if (!(await require('./plus-preview')(c))) { console.log('übersprungen: Plus-Code nur in der CI des privaten Repos'); process.exit(0); }
    const cfg = fs.readFileSync(path.join(__dirname, '..', 'billing-config.js'), 'utf8').replace('mappeEnabled: false', 'mappeEnabled: ' + on).replace('monthCompareEnabled: false', 'monthCompareEnabled: ' + on);
    await c.route(/\/billing-config\.js(\?.*)?$/, r => r.fulfill({ contentType: 'application/javascript', body: cfg }));
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '/app/?lang=de');
    await p.evaluate(() => { const S = JSON.parse(localStorage.getItem('geldkompass.v3') || '{}'); S.mode = 'own'; S.onboarded = 1;
      S.own = S.own || {}; S.own.entries = [{ id: 'a', title: 'Gehalt', type: 'income', cat: 'Gehalt', amount: 3000, freq: 'monthly', date: '2026-01-01' }, { id: 'b', title: 'Miete', type: 'expense', cat: 'Wohnen & Miete', amount: 900, freq: 'monthly', date: '2026-01-01' }];
      localStorage.setItem('geldkompass.v3', JSON.stringify(S)); localStorage.setItem('gk-tour', JSON.stringify({ off: 1, done: 1 })); });
    await p.goto(BASE + '/app/?lang=de&m=1#data'); await p.waitForTimeout(2500);
    const n = await p.locator('#frCard [data-fr-open="mappe"], #frCard [data-fr-open="vergleich"]').count();
    await p.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-plus-buy', 'max'); document.body.appendChild(b); b.click(); b.remove(); }); await p.waitForTimeout(400);
    const liste = await p.locator('#plusDlg').innerText();
    if (/Selbstauskunft|Monatsvergleich/.test(liste) !== on || !/Freiheits-Report/.test(liste)) bad.push('Max-Liste bei Schalter ' + on + ': ' + liste.replace(/\n/g, ' | ').slice(0, 250));
    await p.evaluate(() => document.getElementById('plusDlg').close());
    if (!on) { if (n) bad.push('Schalter aus, trotzdem ' + n + ' Knöpfe'); }
    else if (n !== 2) bad.push('Schalter an, Knöpfe: ' + n);
    else {
      await p.click('#frCard [data-fr-open="mappe"]'); await p.waitForTimeout(600);
      await p.fill('#frDlg [data-mp="name"]', 'Test <i>Person</i>'); await p.waitForTimeout(600);
      const doc = await p.locator('#mpDok').innerText();
      for (const w of ['Selbstauskunft', 'Test <i>Person</i>', 'Beizulegende Nachweise', 'Unterschrift', 'nicht geprüft', '3.000']) if (!doc.includes(w)) bad.push('Selbstauskunft ohne „' + w + '“');
      if (/NaN|undefined|Infinity/.test(doc)) bad.push('Selbstauskunft mit kaputten Werten');
      if (/anerkannt/i.test(doc)) bad.push('Selbstauskunft verspricht Anerkennung');
      await p.click('#frDlg [data-fr-close]'); await p.click('#frCard [data-fr-open="vergleich"]'); await p.waitForTimeout(600);
      const cmp = await p.locator('#frDlg .frdoc').innerText();
      if (!cmp.includes('Monatsvergleich') || !cmp.includes('Veränderung'.toUpperCase()) && !cmp.includes('Veränderung')) bad.push('Monatsvergleich fehlt: ' + cmp.slice(0, 120));
      if (/NaN|undefined/.test(cmp)) bad.push('Monatsvergleich mit kaputten Werten');
    }
    if (errs.length) bad.push('JS-Fehler: ' + errs.join(' | '));
    await c.close();
  }
  await b.close();
  if (bad.length) { console.error('FEHLER:\n' + bad.join('\n')); process.exit(1); }
  console.log('OK Selbstauskunft und Monatsvergleich: an mit Inhalt, aus ohne Knopf');
})();
