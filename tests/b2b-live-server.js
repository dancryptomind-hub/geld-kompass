/* Manual live acceptance: exactly two requested checks of our own public pages.
 * No retries; no checkout, auth, email or other write is allowed. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const proof = process.env.GK_TEST_PROOF_DIR || '/private/tmp/b2b-live-proof';
const origin = 'https://geld-kompass.com';
const endpoint = 'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/website-check';
fs.mkdirSync(proof, { recursive: true });
(async () => {
  const results = [];
  const browser = await chromium.launch();
  try {
    for (const [lang, width, pathname] of [['de', 1280, '/einbinden/'], ['en', 390, '/en/embed/']]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, serviceWorkers: 'block' });
      const entry = { lang, width, url: origin + pathname, errors: [], blockedWrites: [], posts: 0, passed: false };
      results.push(entry);
      const page = await context.newPage();
      page.on('pageerror', error => entry.errors.push(error.message));
      await context.route('**/*', route => {
        const req = route.request(), url = req.url();
        if (url === endpoint && ['POST', 'OPTIONS'].includes(req.method())) {
          if (req.method() === 'POST') {
            entry.posts++;
            assert.equal(entry.posts, 1, 'no automatic retries');
            assert.deepEqual(req.postDataJSON(), { url: entry.url, requested: true });
          }
          return route.continue();
        }
        if (!['GET', 'HEAD'].includes(req.method())) {
          entry.blockedWrites.push(new URL(url).origin + new URL(url).pathname);
          return route.abort();
        }
        if (new URL(url).origin !== origin) return route.abort();
        return route.continue();
      });
      try {
        await page.goto(entry.url, { waitUntil: 'domcontentloaded' });
        const root = page.locator('#b2bWebsiteCheck');
        await root.locator('#b2b-website-url').fill(entry.url);
        await root.locator('input[type="checkbox"]').check();
        const response = page.waitForResponse(r => r.url() === endpoint && r.request().method() === 'POST', { timeout: 20000 });
        await root.getByRole('button', { name: lang === 'de' ? 'Meine Website prüfen' : 'Check my website', exact: true }).click();
        const received = await response;
        entry.status = received.status(); entry.body = await received.json();
        assert.equal(entry.status, 200, 'real backend must succeed; never retry a limit/error');
        assert.equal(entry.body.url, entry.url);
        assert.equal(entry.body.report.inputStatus, 'html');
        assert(entry.body.report.title.length > 10);
        await root.locator('[role="status"]').filter({ hasText: lang === 'de' ? /Geprüft am:/ : /Checked at:/ }).waitFor({ timeout: 10000 });
        const visible = await root.locator('.b2b-result').innerText();
        assert(visible.includes(entry.body.report.title));
        entry.visibleReport = visible;
        assert.deepEqual(entry.errors, []);
        assert.deepEqual(entry.blockedWrites, []);
        assert.equal(entry.posts, 1);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await root.scrollIntoViewIfNeeded();
        await page.screenshot();
        await page.screenshot({ path: path.join(proof, `real-server-${lang}-${width}.png`) });
        entry.passed = true;
        console.log(`PASS real live server ${lang} ${width}: HTTP ${entry.status}, visible title ${entry.body.report.title}`);
      } catch (error) {
        entry.error = error.stack;
        await page.screenshot({ path: path.join(proof, `real-server-FAIL-${lang}-${width}.png`) }).catch(() => {});
        throw error;
      } finally {
        await context.close();
        fs.writeFileSync(path.join(proof, 'real-server-results.json'), JSON.stringify(results, null, 2));
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
