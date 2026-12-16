const assert = require('node:assert/strict');
const J = require('../journey.js');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765';
const backup = (date = '2024-02-29') => ({
  app: 'geld-kompass', v: 6, own: {
    entries: [{ id: 'example', title: 'Sample booking', amount: 180, type: 'expense', freq: 'once', cat: 'Lebensmittel', date }],
    items: [{ id: 'example-item', name: 'Savings', value: 12, tx: [{ d: '', k: 'open', a: 12 }] }],
    hold: [], debts: []
  }, calc: { ffCost: 9876 }, notes: { 1: 'Ordinary test note' }
});
assert.equal(J.validateBackup(backup()).own.entries[0].date, '2024-02-29');
for (const date of ['2023-02-29', '2026-04-31', 'unknown', '2026-1-01', 20261216]) {
  assert.throws(() => J.validateBackup(backup(date)), /Datum/);
}
const legacy = backup();
legacy.v = 1;
delete legacy.own.entries[0].date;
assert.doesNotThrow(() => J.validateBackup(legacy));
for (const field of ['realized', 'stays']) {
  const bad = backup();
  bad.own[field] = [{ [field === 'stays' ? 'd' : 'date']: 'invalid date' }];
  assert.throws(() => J.validateBackup(bad), /Datum/);
}
const badTx = backup();
badTx.own.items[0].tx[0].d = '2026-06-31';
assert.throws(() => J.validateBackup(badTx), /Datum/);
(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.route('**/*', r => new URL(r.request().url()).origin === new URL(BASE).origin ? r.continue() : r.abort());
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(BASE + '/app/?lang=de#data');
    await p.locator('#bkText').fill(JSON.stringify(backup('invalid date')));
    await p.locator('#bkRestore').click();
    assert.match(await p.locator('#bkMsg').innerText(), /Ungültiges Datum/);
    assert.equal(await p.locator('#applyRestore').count(), 0);
    await p.locator('#bkText').fill(JSON.stringify(backup()));
    await p.locator('#bkRestore').click();
    await p.locator('#applyRestore').click();
    assert.match(await p.locator('#bkMsg').innerText(), /Sicherung übernommen/);
    const own = () => p.evaluate(() => JSON.parse(localStorage.getItem('geldkompass.v3')));
    assert.equal((await own()).own.entries[0].title, 'Sample booking');
    const hasCopy = await p.evaluate(() => !!localStorage.getItem('geld-kompass-vor-wiederherstellung'));
    assert.equal(hasCopy, true);
    await p.evaluate(() => {
      localStorage.setItem('geld-kompass-fxcalc', JSON.stringify({ f: 'EUR', t: 'USD', a: '56431' }));
      localStorage.setItem('gk-hide', '1');
    });
    const other = await ctx.newPage();
    await other.goto(BASE + '/app/?lang=de#data');
    await other.locator('#bkText').fill(JSON.stringify(backup()));
    await other.locator('#bkRestore').click();
    await other.locator('#applyRestore').waitFor();
    await p.locator('#resetBtn').click();
    await Promise.all([p.waitForEvent('load'), other.waitForEvent('load'), p.locator('#resYes').click()]);
    await other.locator('#resetBtn').waitFor();
    assert.equal(await other.locator('#applyRestore').count(), 0, 'another open tab discards the staged restore');
    assert.equal(await other.locator('#bkText').inputValue(), '');
    await p.locator('#resetBtn').waitFor();
    const state = await own();
    assert.deepEqual(state.own.entries, []);
    assert.deepEqual(state.own.items, []);
    assert.deepEqual(state.notes, {});
    assert.equal(state.calc.ffCost, null);
    const storage = await p.evaluate(() => ({
      backup: localStorage.getItem('geld-kompass-vor-wiederherstellung'),
      summary: localStorage.getItem('geld-kompass-summary'),
      fx: localStorage.getItem('geld-kompass-fxcalc'),
      privacy: localStorage.getItem('gk-hide'),
    }));
    assert.equal(storage.backup, null);
    assert.equal(storage.summary, null);
    assert.doesNotMatch(storage.fx || '', /56431/);
    assert.equal(storage.privacy, '1');
    assert.deepEqual(errors, []);
    await ctx.close();
    console.log('Local backup date validation and full app reset passed');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
