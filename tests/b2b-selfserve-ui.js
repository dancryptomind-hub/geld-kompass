/* Run with existing Playwright; no downloads. GK_TEST_EXECUTABLE_PATH is optional.
 * Local recorder fallback: GK_TEST_FFMPEG_PATH=/opt/homebrew/bin/ffmpeg.
 * GK_TEST_PROOF_DIR selects artifacts (default /private/tmp/gk-b2b-proof).
 * GK_TEST_RECORDING=1 adds two 1280px videos; GK_TEST_SCREENSHOTS=0 disables screenshots.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
let packagePath;
try { packagePath = require.resolve('playwright/package.json'); }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  packagePath = require.resolve('/private/tmp/gk-acceptance/node_modules/playwright/package.json');
}
const proof = process.env.GK_TEST_PROOF_DIR || '/private/tmp/gk-b2b-proof';
const record = process.env.GK_TEST_RECORDING === '1';
const takeScreenshots = process.env.GK_TEST_SCREENSHOTS !== '0';
fs.mkdirSync(proof, { recursive: true });
if (process.env.GK_TEST_FFMPEG_PATH) {
  // Reuse an installed executable, without installing or altering Playwright.
  const core = path.join(path.dirname(packagePath), '..', 'playwright-core');
  const revision = JSON.parse(fs.readFileSync(path.join(core, 'browsers.json'))).browsers.find(b => b.name === 'ffmpeg').revision;
  const runtime = path.join(proof, 'runtime');
  const dir = path.join(runtime, `ffmpeg-${revision}`);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, process.platform === 'darwin' ? 'ffmpeg-mac' : process.platform === 'win32' ? 'ffmpeg-win64.exe' : 'ffmpeg-linux');
  if (!fs.existsSync(target)) fs.symlinkSync(process.env.GK_TEST_FFMPEG_PATH, target);
  process.env.PLAYWRIGHT_BROWSERS_PATH = runtime;
}
const { chromium } = require(path.dirname(packagePath));
// Locator assertions without @playwright/test or browser-side eval polling.
function expect(locator, negate = false) {
  const check = async (read, expected, message) => {
    const deadline = Date.now() + 10000;
    let actual;
    do {
      actual = await read();
      const matches = expected instanceof RegExp ? expected.test(String(actual)) : actual === expected;
      if (matches !== negate) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    assert.fail(`${message}: expected ${negate ? 'not ' : ''}${expected}, received ${actual}`);
  };
  return {
    get not() { return expect(locator, !negate); },
    toHaveCount: value => check(() => locator.count(), value, 'count'),
    toHaveText: value => check(() => locator.innerText(), value, 'text'),
    toContainText: value => check(async () => (await locator.innerText()).includes(value), true, `contains ${value}`),
    toHaveValue: value => check(() => locator.inputValue(), value, 'value'),
    toHaveAttribute: (name, value) => check(() => locator.getAttribute(name), value, `attribute ${name}`),
    toHaveClass: value => check(() => locator.getAttribute('class'), value, 'class'),
    toBeDisabled: () => check(() => locator.isDisabled(), true, 'disabled'),
    toBeVisible: () => locator.waitFor({ state: negate ? 'hidden' : 'visible', timeout: 10000 }),
    toBeHidden: () => locator.waitFor({ state: negate ? 'visible' : 'hidden', timeout: 10000 })
  };
}
const base = new URL(process.env.GK_TEST_BASE || 'http://127.0.0.1:8876');
const report = [];
const money = (lang, currency, amount) => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-GB', { style: 'currency', currency }).format(amount);

async function overflow(page, label) {
  const result = await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth }));
  assert(result.width <= result.viewport + 1, `${label}: horizontal overflow ${JSON.stringify(result)}`);
}
async function screenshot(page, name) {
  if (!takeScreenshots) return null;
  // Two captures after scrolling avoid treating a stale first frame as evidence.
  await page.screenshot();
  const target = path.join(proof, `${name}.png`);
  await page.screenshot({ path: target });
  return target;
}
async function decision(page, lang, width, shots) {
  const pick = (key, value) => page.locator(`#b2b-${key}`).selectOption(value);
  const fill = (key, value) => page.locator(`#b2b-${key}`).fill(String(value));
  const recommendation = page.locator('#b2bDecision .b2b-recommendation');
  const costs = page.locator('#b2bDecision .b2b-comparison');
  await expect(recommendation).toHaveCount(0);
  await expect(costs.locator('.b2b-own-cost')).toHaveCount(0);
  await expect(page.locator('#b2bDecision fieldset')).toHaveCount(2);
  for (const id of ['websites', 'domains', 'branding', 'attribution', 'reseller', 'development', 'rate', 'maintenance']) {
    await expect(page.locator(`label[for="b2b-${id}"]`)).toHaveCount(1);
  }
  await expect(page.locator('#b2bDecision .b2b-result')).toHaveAttribute('aria-live', 'polite');
  await pick('websites', 'own'); await pick('branding', 'yes');
  for (const invalid of ['0', '1.5', '']) {
    await fill('domains', invalid); await expect(recommendation).toHaveCount(0);
    await expect(page.locator('#b2bDecision .b2b-cta')).toHaveCount(0);
  }
  await fill('domains', 1); await pick('branding', 'no');
  await expect(recommendation).toHaveText('Professional');
  await page.locator('#b2b-attribution').check();
  await expect(recommendation).toHaveText(lang === 'de' ? 'Kostenlos mit Anbieterhinweis' : 'Free with provider attribution');
  await expect(page.locator('#b2bDecision .b2b-cta')).toHaveAttribute('href', '#ebCode');
  await pick('branding', 'yes');
  for (const [domains, name] of [[3, 'Professional'], [4, 'Business'], [10, 'Business'], [11, lang === 'de' ? 'Individuelle Vereinbarung' : 'Individual agreement']]) {
    await fill('domains', domains); await expect(recommendation).toHaveText(name);
    await expect(page.locator('#b2bDecision .b2b-cta')).toHaveAttribute('href', '#ebPricing');
  }
  const custom = lang === 'de' ? 'Individuelle Vereinbarung' : 'Individual agreement';
  await fill('domains', 1); await pick('branding', 'no'); await pick('websites', 'clients');
  await expect(recommendation).toHaveText(custom);
  await pick('websites', 'own'); await page.locator('#b2b-reseller').check();
  await expect(recommendation).toHaveText(custom);
  await page.locator('#b2b-reseller').uncheck(); await pick('branding', 'yes'); await fill('domains', 3);
  await page.locator('#wlCurrency').selectOption('EUR');
  await fill('development', 20); await fill('rate', 80); await fill('maintenance', 1);
  await expect(costs.locator('.b2b-own-cost')).toContainText(money(lang, 'EUR', 2560));
  await expect(costs.locator('.b2b-license-cost')).toContainText(money(lang, 'EUR', 948));
  await page.locator('#b2bDecision').scrollIntoViewIfNeeded(); await overflow(page, 'decision');
  shots.push(await screenshot(page, `decision-${lang}-${width}-eur`));
  await page.locator('#wlCurrency').selectOption('USD');
  await expect(costs.locator('.b2b-license-cost')).toContainText(money(lang, 'USD', 1068));
  await expect(costs.locator('.b2b-own-cost')).toContainText(money(lang, 'USD', 2560));
  for (const key of ['development', 'rate', 'maintenance']) {
    const old = await page.locator(`#b2b-${key}`).inputValue();
    await fill(key, ''); await expect(costs.locator('.b2b-own-cost')).toHaveCount(0);
    await expect(costs.locator('.b2b-license-cost')).toHaveCount(0); await fill(key, old);
  }
  for (const key of ['development', 'rate', 'maintenance']) await fill(key, 0);
  await expect(costs.locator('.b2b-own-cost')).toContainText(money(lang, 'USD', 0));
  await expect(costs.locator('.b2b-license-cost')).toContainText(money(lang, 'USD', 1068));
  await pick('branding', 'no');
  await expect(costs.locator('.b2b-license-cost')).toContainText(money(lang, 'USD', 0));
  await page.locator('#b2b-reseller').check();
  await expect(costs.locator('.b2b-license-cost')).toHaveText(lang === 'de' ? 'Lizenzkosten: nach individueller Vereinbarung.' : 'Licence costs: by individual agreement.');
  await page.locator('#b2b-reseller').uncheck(); await pick('branding', 'yes');
  await page.locator('#wlCurrency').selectOption('EUR');
  await fill('development', 20); await fill('rate', 80); await fill('maintenance', 1);
}
async function savedState(page) {
  const values = {};
  for (const id of ['ebCalc', 'ebLang', 'ebCur', 'ebTheme', 'ebCode']) values[id] = await page.locator(`#${id}`).inputValue();
  values.src = await page.locator('#ebFrame').getAttribute('src');
  values.mode = await page.locator('#ebPrevBox').getAttribute('class');
  values.pressed = await page.locator('[data-ebmode]').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-pressed')));
  return values;
}
async function demo(page, lang, width, shots, recording = false) {
  const panel = page.locator('#b2bDemo');
  const button = (de, en) => panel.getByRole('button', { name: lang === 'de' ? de : en, exact: true });
  // Non-default settings prove restoration of every field and branding mode.
  await page.locator('#ebCalc').selectOption('4'); await page.locator('#ebLang').selectOption('de');
  await page.locator('#ebCur').selectOption('CHF'); await page.locator('#ebTheme').selectOption('');
  await page.locator('[data-ebmode="wl"]').click();
  const before = await savedState(page);
  await button('Geführte Vorführung starten', 'Start guided demonstration').click();
  await expect(page.locator('#ebCalc')).toHaveValue('1');
  await expect(page.locator('#ebFrame')).toHaveAttribute('src', /\/rechner\/notgroschen-rechner\//);
  await expect(page.frameLocator('#ebFrame').locator('body')).toBeVisible();
  const frameStart = await page.locator('#ebFrame').getAttribute('src');
  const codeStart = await page.locator('#ebCode').inputValue();
  await expect(page.locator('[data-ebmode="std"]')).toHaveAttribute('aria-pressed', 'true');
  for (let step = 1; step <= 4; step++) {
    if (step > 1) await button('Weiter', 'Next').click();
    await expect(panel.locator('.b2b-status')).toContainText(lang === 'de' ? `Schritt ${step} von 4` : `Step ${step} of 4`);
    await expect(panel.locator('.b2b-step[aria-current="step"]')).toHaveCount(1);
    assert.equal(await panel.locator('.b2b-step[aria-current="step"]').evaluate(node => [...node.parentElement.children].indexOf(node)), step - 1);
    if (step === 2) {
      await page.locator('#ebLang').selectOption('en'); await page.locator('#ebCur').selectOption('GBP');
      await expect(page.locator('#ebFrame')).toHaveAttribute('src', /\/en\/calculators\/emergency-fund-calculator\/\?embed=1&cur=GBP/);
      await expect(page.locator('#ebCode')).toHaveValue(/https:\/\/geld-kompass.com\/en\/calculators\/emergency-fund-calculator\/\?embed=1&cur=GBP/);
      assert.notEqual(await page.locator('#ebFrame').getAttribute('src'), frameStart);
      assert.notEqual(await page.locator('#ebCode').inputValue(), codeStart);
      await expect(page.frameLocator('#ebFrame').locator('html')).toHaveAttribute('lang', 'en');
    }
    if (step === 3) {
      await button('Dunkle Farben ausprobieren', 'Try dark design').click();
      await expect(page.locator('#ebTheme')).toHaveValue('dark');
      await expect(page.locator('#ebFrame')).toHaveAttribute('src', /cur=GBP&theme=dark/);
      await expect(page.locator('#ebCode')).toHaveValue(/cur=GBP&theme=dark/);
      await button('Markenbeispiel zeigen', 'Show branding example').click();
      await expect(page.locator('#ebPrevBox')).toHaveClass(/\bwl\b/);
      await expect(page.locator('[data-ebmode="wl"]')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.eb-wl')).toBeVisible();
      await expect(page.locator('#ebCode')).not.toHaveValue(/[?&]brand=/);
    }
    if (step === 4) {
      await expect(button('Weiter', 'Next')).toBeDisabled();
      await expect(panel.locator('a[href="#b2bDecision"]')).toBeVisible();
      await expect(panel.locator('a[href="#ebPricing"]')).toBeVisible();
    }
    await panel.scrollIntoViewIfNeeded(); await overflow(page, `demo step ${step}`);
    if (!recording || step === 3) shots.push(await screenshot(page, `${recording ? 'recording' : 'demo'}-${lang}-${width}-step${step}`));
    if (recording) await page.waitForTimeout(2000); // Deliberate viewing time, never a readiness assertion.
  }
  await button('Beenden und meine Auswahl wiederherstellen', 'End and restore my settings').click();
  assert.deepEqual(await savedState(page), before, 'end must restore exact inputs, frame URL, code and mode');
  await expect(panel.locator('.b2b-status')).toContainText(lang === 'de' ? 'wiederhergestellt' : 'restored');
  await expect(panel.locator('.b2b-demo-content')).toBeHidden();
  await expect(button('Erneut starten', 'Start again')).toBeVisible();
  await overflow(page, 'restored');
}


async function websiteCheck(page, lang, width, entry) {
  const root = page.locator('#b2bWebsiteCheck');
  const output = root.locator('.b2b-result');
  const status = root.locator('[role="status"]:not(#b2b-newsletter-status)');
  const submit = root.getByRole('button', { name: lang === 'de' ? 'Meine Website prüfen' : 'Check my website', exact: true });
  const consent = root.locator('#b2b-check-request');
  const address = root.locator('#b2b-website-url');
  const newsletter = root.locator('#b2b-newsletter-consent');
  const email = root.locator('#b2b-newsletter-email');
  const newsletterStatus = root.locator('#b2b-newsletter-status');
  const newsletterRequests = [];
  let newsletterMode = 'failure';
  await page.context().route('**/functions/v1/newsletter', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': '*' } });
    assert.equal(route.request().method(), 'POST');
    assert(route.request().headers().apikey, 'publishable API key required');
    const body = route.request().postDataJSON(); newsletterRequests.push(body);
    assert.deepEqual(body, { action: 'subscribe', email: 'reader@example.com', lang, consent: true });
    if (newsletterMode === 'network') return route.abort('failed');
    return route.fulfill({ status: newsletterMode === 'failure' ? 503 : newsletterMode === 'rate' ? 429 : newsletterMode === 'success' ? 202 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: newsletterMode === 'malformed' ? 'invalid' : JSON.stringify({ ok: newsletterMode === 'success' }) });
  });
  assert.equal(await newsletter.isChecked(), false, 'newsletter must be unchecked by default');
  assert.equal(await newsletter.getAttribute('required'), null);
  assert.equal(await email.isVisible(), false);
  assert.equal(await email.isDisabled(), true);
  const payload = '<img src=x onerror=alert(1)>';
  let mode = 'success', requests = 0;
  entry.websiteCheck = { requests: [], dialogs: [], passed: false };
  const dialogHandler = async dialog => { entry.websiteCheck.dialogs.push(dialog.message()); await dialog.dismiss(); };
  page.on('dialog', dialogHandler);
  // This exact mocked endpoint takes precedence over the default external abort.
  // No website-check, auth or billing request reaches a real service.
  await page.context().route('**/functions/v1/website-check', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': '*' } });
    assert.equal(route.request().method(), 'POST'); requests++;
    const body = route.request().postDataJSON();
    entry.websiteCheck.requests.push({ mode, body });
    assert.deepEqual(body, { url: 'https://example.com/', requested: true });
    if (mode === 'network') return route.abort('failed');
    return route.fulfill({ status: mode === 'rate' ? 429 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(mode === 'rate' ? { error: 'rate_limited' } : {
      checkedAt: '2026-12-13T12:00:00Z', url: 'https://example.com/', report: {
        inputStatus: 'html', title: payload, viewport: true, calculatorEvidence: false, embedEvidence: false, evidence: []
      }
    }) });
  });
  await expect(submit).toBeVisible();
  await address.fill('https://example.com/');
  await expect(consent).toHaveAttribute('required', '');
  await submit.click();
  await page.waitForTimeout(200);
  assert.equal(requests, 0, 'unchecked required request must prevent POST');
  await consent.check();
  await address.fill('https://example.com/?private=value');
  await submit.click();
  await expect(status).toContainText(lang === 'de' ? 'ohne Zugangsdaten' : 'without login details');
  assert.equal(requests, 0, 'query input must prevent POST');
  await address.fill('https://example.com/');
  for (const purpose of ['own', 'clients']) {
    await root.locator('#b2b-website-purpose').selectOption(purpose);
    await submit.click();
    await expect(status).toContainText(lang === 'de' ? 'Geprüft am' : 'Checked at');
    await expect(output).toContainText(payload);
    await expect(output.locator('img,script,iframe')).toHaveCount(0);
    if (purpose === 'own') {
      await expect(output).toContainText(lang === 'de' ? 'Für eigene Unternehmenswebsites' : 'For your own company websites');
      await expect(output.locator('a[href="#b2bDecision"]')).toHaveCount(1);
    } else {
      await expect(output).toContainText(lang === 'de' ? 'Professional und Business enthalten keine Kundenwebsite-Rechte.' : 'Professional and Business do not include client-site rights.');
      await expect(output.locator('a[href="#ebPricing"]')).toHaveCount(1);
    }
    await expect(output).toContainText(lang === 'de' ? 'nicht „nicht vorhanden“' : 'does not mean absent');
  }
  assert.equal(requests, 2);
  assert.equal(newsletterRequests.length, 0, 'no newsletter without explicit consent');
  await newsletter.check();
  await expect(email).toBeVisible(); await expect(email).toHaveAttribute('required', '');
  await submit.click(); await page.waitForTimeout(150);
  assert.equal(requests, 2, 'email is required only for selected newsletter');
  assert.equal(newsletterRequests.length, 0);
  await email.fill('reader@example.com');
  for (const failureMode of ['failure', 'false', 'malformed', 'network', 'rate']) {
    newsletterMode = failureMode;
    const before = newsletterRequests.length;
    await submit.click();
    await expect(newsletterStatus).toContainText(failureMode === 'rate' ? (lang === 'de' ? 'Newsletter-Limit' : 'newsletter limit') : (lang === 'de' ? 'nicht abgeschlossen' : 'could not be completed'));
    await expect(status).toContainText(lang === 'de' ? 'Geprüft am' : 'Checked at');
    await expect(output).toContainText(payload);
    await page.waitForTimeout(200);
    assert.equal(newsletterRequests.length, before + 1, 'no automatic newsletter retry');
  }
  newsletterMode = 'success'; await submit.click();
  await expect(newsletterStatus).toContainText(lang === 'de' ? 'Anfrage angenommen' : 'Request received');
  const signedUp = newsletterRequests.length;
  await submit.click(); await expect(status).toContainText(lang === 'de' ? 'Geprüft am' : 'Checked at');
  await page.waitForTimeout(200);
  assert.equal(newsletterRequests.length, signedUp, 'repeated check must not resend successful signup');
  await newsletter.uncheck();
  assert.equal(await email.isDisabled(), true); assert.equal(await email.getAttribute('required'), null);
  await submit.click(); await expect(status).toContainText(lang === 'de' ? 'Geprüft am' : 'Checked at');
  assert.equal(newsletterRequests.length, signedUp);
  entry.websiteCheck.newsletter = { requests: newsletterRequests.length, passed: true };
  await root.scrollIntoViewIfNeeded(); await overflow(page, 'website report');
  entry.screenshots.push(await screenshot(page, `website-${lang}-${width}`));
  const beforeFailure = requests;
  mode = 'network'; await submit.click();
  await expect(status).toContainText(lang === 'de' ? 'keine negative Bewertung' : 'not a negative assessment');
  await expect(output.locator('p')).toHaveCount(0);
  assert.equal(requests, beforeFailure + 1);
  mode = 'rate'; await submit.click();
  await expect(status).toContainText(lang === 'de' ? 'Prüflimit' : 'checking limit');
  await page.waitForTimeout(2000); // Observe only the mock; never retry a 429.
  assert.equal(requests, beforeFailure + 2, '429 must not be retried automatically');
  await expect(output.locator('p')).toHaveCount(0);
  assert.deepEqual(entry.websiteCheck.dialogs, [], 'untrusted title must never execute');
  entry.websiteCheck.passed = true;
  page.off('dialog', dialogHandler);
}


async function newsletterLinks(page, lang, width, entry) {
  const token = 'ab'.repeat(32);
  const requests = [];
  let mode = 'success';
  await page.context().route('**/functions/v1/newsletter', async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': '*' } });
    const request = route.request();
    assert.equal(request.method(), 'POST'); assert(request.headers().apikey);
    requests.push(request.postDataJSON());
    if (mode === 'network') return route.abort('failed');
    return route.fulfill({ status: mode === 'rate' ? 429 : mode === 'unavailable' ? 503 : mode === 'expired' ? 410 : mode === 'accepted' ? 202 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: mode === 'malformed' ? 'invalid' : JSON.stringify({ ok: mode === 'success' || mode === 'accepted' }) });
  });
  const go = async fragment => {
    // Each email-link case needs a fresh document. Hash-only navigation does not
    // rerun the script (and a scrubbed URL can otherwise match the next case).
    await page.goto('about:blank');
    await page.goto(new URL('/newsletter/' + fragment, base).href, { waitUntil: 'load' });
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('header:visible .navapp')).toHaveAttribute('href', lang === 'en' ? '/app/?lang=en' : '/app/');
    await expect(page.locator('footer:visible')).toContainText(lang === 'en' ? 'All calculations are model calculations.' : 'Alle Berechnungen sind Modellrechnungen.');
    assert.equal(new URL(page.url()).hash, '', 'remove token fragment');
    assert(!(await page.content()).includes(token), 'token must not enter DOM');
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,nofollow');
    assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
  };
  for (const action of ['confirm', 'unsubscribe']) {
    let before = requests.length;
    // Fragment language must override even a previously saved language.
    await go('#' + action + '=' + token + '&lang=' + lang);
    await page.waitForTimeout(200);
    assert.equal(requests.length, before, 'opening link must never POST');
    const button = page.locator('#newsletter-action');
    const status = page.locator('#newsletter-status');
    await expect(button).toBeVisible();
    for (mode of ['false', 'malformed', 'network', 'unavailable', 'expired', 'rate']) {
      before = requests.length;
      await button.click();
      await expect(status).toContainText(mode === 'rate' ? (lang === 'de' ? 'Zu viele' : 'Too many') : (lang === 'de' ? 'nicht abgeschlossen' : 'could not be completed'));
      await expect(button).not.toBeDisabled();
      await page.waitForTimeout(200);
      assert.equal(requests.length, before + 1, 'errors must not trigger retries');
      assert.deepEqual(requests.at(-1), { action, token });
    }
    mode = action === 'confirm' ? 'success' : 'accepted';
    await button.click();
    await expect(status).toHaveText(action === 'confirm' ? (lang === 'de' ? 'Deine Newsletter-Anmeldung ist bestätigt.' : 'Your newsletter subscription is confirmed.') : (lang === 'de' ? 'Deine Abmeldung ist gespeichert. Die Versandliste wird aktualisiert.' : 'Your unsubscribe request is saved. The mailing list is being updated.'));
    await expect(button).toBeHidden();
    await overflow(page, 'newsletter ' + action);
    entry.screenshots.push(await screenshot(page, `newsletter-${action}-${lang}-${width}`));
    // Reload after scrubbing cannot repeat the action or resurrect the token.
    before = requests.length; await page.reload(); await expect(button).toBeHidden();
    assert.equal(requests.length, before);
  }
  for (const fragment of ['', '#confirm=bad', '#unsubscribe=' + 'g'.repeat(64), '#confirm=' + token + '&unsubscribe=' + token, '#confirm=' + token + '&confirm=' + token]) {
    const before = requests.length;
    await go('?lang=' + lang + fragment);
    await expect(page.locator('#newsletter-action')).toBeHidden();
    assert.equal(requests.length, before, 'invalid/missing token must never POST');
  }
  // Query language is supported when the fragment carries only the token.
  await go('?lang=' + lang + '#confirm=' + token);
  await expect(page.locator('#newsletter-action')).toBeVisible();
  entry.newsletterLinks = { passed: true, requests: requests.length };
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.GK_TEST_EXECUTABLE_PATH ? { executablePath: process.env.GK_TEST_EXECUTABLE_PATH } : {}) });
  try {
    for (const recording of record ? [false, true] : [false]) for (const lang of ['de', 'en']) for (const width of recording ? [1280] : [1280, 390]) {
      const entry = { lang, width, recording, passed: false, pageErrors: [], checkoutPosts: [], externalBlocked: [], screenshots: [] };
      report.push(entry);
      let context, page, video;
      try {
        context = await browser.newContext({ viewport: { width, height: 1000 }, locale: lang === 'de' ? 'de-DE' : 'en-GB', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', ...(recording ? { recordVideo: { dir: proof, size: { width: 1280, height: 1000 } } } : {}) });
        context.on('page', p => p.on('pageerror', error => entry.pageErrors.push(error.message)));
        await context.route('**/*', route => {
          const request = route.request(), url = new URL(request.url());
          if (request.method() === 'POST' && /checkout|billing|auth|stripe|wise|crypto/i.test(url.href)) entry.checkoutPosts.push(url.origin + url.pathname);
          if (url.origin !== base.origin) { entry.externalBlocked.push({ method: request.method(), url: url.origin + url.pathname }); return route.abort('blockedbyclient'); }
          if (request.method() !== 'GET' && request.method() !== 'HEAD') return route.abort('blockedbyclient');
          return route.continue();
        });
        page = await context.newPage(); video = page.video();
        await page.goto(new URL(lang === 'de' ? '/einbinden/' : '/en/embed/', base).href, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('#b2bDecision')).toHaveAttribute('data-b2b-mounted', 'true');
        await expect(page.locator('#b2bDemo')).toHaveAttribute('data-b2b-demo-ready', 'true');
        await overflow(page, 'initial');
        if (!recording) await decision(page, lang, width, entry.screenshots);
        await demo(page, lang, width, entry.screenshots, recording);
        if (!recording) { await websiteCheck(page, lang, width, entry); await newsletterLinks(page, lang, width, entry); }
        assert.deepEqual(entry.checkoutPosts, [], 'no checkout/auth POST may be attempted');
        assert.deepEqual(entry.pageErrors, [], 'uncaught page errors');
        entry.passed = true;
      } catch (error) {
        entry.error = error.stack;
        if (page) entry.screenshots.push(await screenshot(page, `failure-${lang}-${width}-${recording}`).catch(() => null));
      } finally {
        if (context) await context.close();
        if (video) { entry.video = path.join(proof, `demo-${lang}-1280.webm`); await video.saveAs(entry.video); const raw = await video.path(); if (raw !== entry.video) fs.unlinkSync(raw); }
      }
      fs.writeFileSync(path.join(proof, 'results.json'), JSON.stringify(report, null, 2));
      console.log(`${entry.passed ? 'PASS' : 'FAIL'} ${lang} ${width}${recording ? ' recording' : ''}${entry.error ? '\n' + entry.error : ''}`);
    }
  } finally { await browser.close(); }
  const failed = report.filter(entry => !entry.passed);
  console.log(`${report.length - failed.length}/${report.length} combinations passed. Evidence: ${proof}`);
  if (failed.length) process.exitCode = 1;
})().catch(error => {
  fs.writeFileSync(path.join(proof, 'results.json'), JSON.stringify({ launchOrRunError: error.stack, cases: report }, null, 2));
  console.error(error); process.exitCode = 1;
});
