/* Techniktest für den isolierten Kfz-Spiel-Rahmen. Externe Anfragen werden
   vollständig mit Testantworten abgefangen (kein Partnertracking). */
const assert = require('node:assert/strict');

const GUIDE = '/ratgeber/kfz-versicherung-wechseln/';
const WRAPPER = GUIDE + 'werbespiel/';
const SCRIPT = 'https://www.tarifcheck-partnerprogramm.de/widgets/207896/kfz-game-iframe/kfz-game-iframe.js';
const GAME = 'https://www.tarifcheck.de/werbemittel/monster-pursuit/';

async function testTarifcheckWrapper(browser, base, width) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, serviceWorkers: 'block' });
  const guideURL = new URL(GUIDE, base).href;
  const wrapperURL = new URL(WRAPPER, base).href;
  const origin = new URL(base).origin;
  let scriptRequests = 0, gameRequests = 0, failScript = false;
  try {
    await context.route('**/*', route => {
      const url = route.request().url();
      if (url === SCRIPT) {
        scriptRequests++;
        if (failScript) return route.abort();
        return route.fulfill({
          contentType: 'application/javascript',
          body: 'const f=document.createElement("iframe");f.src=' + JSON.stringify(GAME) +
            ';document.getElementById("kfz-game-iframe").appendChild(f);',
        });
      }
      if (url === GAME) {
        gameRequests++;
        return route.fulfill({ contentType: 'text/html', body: '<main>Partner-Testspiel</main>' });
      }
      return new URL(url).origin === origin ? route.continue() : route.abort();
    });

    const page = await context.newPage();
    await page.goto(wrapperURL);
    assert.match(await page.locator('#tc-kfz-status').innerText(), /nur aus dem Kfz-Ratgeber/);
    assert.deepEqual([scriptRequests, gameRequests], [0, 0], 'kein Anbieteraufruf beim Direktaufruf');
    await page.goto(guideURL);
    const button = page.locator('#tc-kfz-toggle'), panel = page.locator('#tc-kfz-panel');
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    assert.equal(await panel.locator('iframe').count(), 0);
    assert.deepEqual([scriptRequests, gameRequests], [0, 0], 'kein Anbieteraufruf beim Öffnen des Ratgebers');

    await button.click();
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    const frame = panel.locator('iframe');
    assert.equal(await frame.getAttribute('src'), WRAPPER);
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-forms allow-popups');
    assert.equal(await frame.getAttribute('referrerpolicy'), 'no-referrer');
    const wrapper = panel.frameLocator('iframe');
    await wrapper.frameLocator('#kfz-game-iframe iframe').getByText('Partner-Testspiel').waitFor();
    await wrapper.locator('#tc-kfz-status').waitFor({ state: 'hidden' });
    const sandboxFrame = page.frames().find(f => f.url() === wrapperURL && f !== page.mainFrame());
    assert.ok(sandboxFrame, 'lokaler Technikrahmen geladen');
    assert.equal(await sandboxFrame.evaluate(() => window.origin), 'null', 'kein Zugriff mit Website-Herkunft');
    assert.deepEqual([scriptRequests, gameRequests], [1, 1], 'genau ein abgefangener Abruf pro URL');

    await button.click();
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    assert.equal(await panel.locator('iframe').count(), 0, 'Schließen entfernt den Technikrahmen');
    failScript = true;
    await button.click();
    const status = panel.frameLocator('iframe').getByText('Das externe Werbespiel konnte nicht geladen werden.');
    await status.waitFor();
    assert.deepEqual([scriptRequests, gameRequests], [2, 1], 'bei Skriptfehler kein Spiel-Abruf');
    console.log(width + ': Tarifcheck-Technikrahmen: nur nach Klick, isoliert, schließbar, Fehler sichtbar (ohne Partneraufruf)');
  } finally {
    await context.close();
  }
}

module.exports = testTarifcheckWrapper;
if (require.main === module) {
  const { chromium } = require('playwright');
  (async () => {
    const browser = await chromium.launch();
    try {
      for (const width of [320, 1440]) {
        await testTarifcheckWrapper(browser, process.env.BASE || 'http://localhost:8765', width);
      }
    } finally {
      await browser.close();
    }
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
