/* Angebotsanzeige: Während eines Fensters steht der alte Preis durchgestrichen, der Angebotspreis groß und eine Plakette mit dem Namen des Angebots
   direkt an der Karte. Endet das Fenster, verschwindet alles ohne Neuladen; beginnt das nächste, erscheint es mit eigenem Namen. Zeit: Genf. */
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
module.exports = async function () {
  const { catalog } = await import(pathToFileURL(path.join(__dirname, '..', 'whitelabel-policy.mjs')).href);
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const b = await chromium.launch();
  const bad = [];
  const check = (ok, name) => { if (!ok) bad.push(name); };

  async function open(url, start) {
    const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 1100, height: 1000 } }); // Euro-Region (seit 19.12.2026 Währung nach Region)
    const p = await c.newPage();
    p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await p.clock.install({ time: new Date(start) });
    await c.route('**/*', async r => {
      const u = r.request().url();
      if (u.includes('/functions/v1/whitelabel-offer')) {
        const now = await p.evaluate(() => Date.now());
        return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(catalog(now)) });
      }
      return u.startsWith(base) ? r.continue() : r.abort();
    });
    await p.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await p.waitForTimeout(600);
    return p;
  }
  const state = p => p.evaluate(() => {
    const card = document.querySelector('[data-wl-price="professional"]')?.parentElement;
    const visible = el => !!el && el.getClientRects().length > 0;
    return {
      price: card?.querySelector('[data-wl-price]')?.innerText.replace(/\s+/g, ' ').trim(),
      now: card?.querySelector('[data-wl-price] strong')?.innerText.trim() || '',
      struck: [...(card?.querySelectorAll('s, del') || [])].filter(visible).map(e => e.innerText.trim()),
      badge: card?.querySelector('.eb-offer-badge') && visible(card.querySelector('.eb-offer-badge')) ? card.querySelector('.eb-offer-badge').innerText.trim() : '',
      sale: card?.querySelector('.eb-sale') && visible(card.querySelector('.eb-sale')) ? card.querySelector('.eb-sale').innerText.replace(/\s+/g, ' ').trim() : '',
      banner: visible(document.getElementById('wlOffer')) ? document.getElementById('wlOffer').innerText.replace(/\s+/g, ' ') : '',
      wise: visible(document.getElementById('gk-seasonal-offer')) ? document.getElementById('gk-seasonal-offer').innerText.replace(/\s+/g, ' ') : '',
      business: document.querySelector('[data-wl-price="business"]')?.innerText.trim(),
    };
  });
  const later = async (p, iso) => { await p.clock.setSystemTime(new Date(iso)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(600); };

  try {
    for (const [url, de] of [['/einbinden/', true], ['/en/embed/', false]]) {
      const p = await open(url, '2026-12-01T12:00:00Z');
      let s = await state(p);
      check(/79/.test(s.struck.join(' ')), url + ': alter Preis 79 nicht durchgestrichen (' + JSON.stringify(s.struck) + ')');
      check(/39/.test(s.now), url + ': Angebotspreis 39 nicht groß sichtbar (' + s.price + ')');
      check(/ersten Monat|first month/i.test(s.banner) && !/12 (Zahlungen|payments)/i.test(s.banner), url + ': Angebot muss auf den ersten Monat beschränkt sein');
      check(s.badge.includes('Black Friday'), url + ': Plakette fehlt (' + s.badge + ')');
      check(/SALE/.test(s.sale) && /51/.test(s.sale), url + ': SALE-Siegel mit -51 % fehlt (' + s.sale + ')');
      check(s.business.includes('199'), url + ': Business darf sich nicht ändern');
      check(!/Berlin/i.test(s.banner), url + ': Berlin steht noch im Angebotstext');
      check(de ? /Genfer Zeit/.test(s.banner) : /Geneva time/.test(s.banner), url + ': Genfer Zeit fehlt (' + s.banner + ')');
      check(/7\.? (Dezember|December) 2026|7 December 2026/.test(s.banner) && /23:59/.test(s.banner), url + ': Enddatum 7. Dezember 23:59 fehlt (' + s.banner + ')');

      await later(p, '2026-12-08T09:00:00Z');
      s = await state(p);
      check(s.struck.length === 0 && s.badge === '' && s.sale === '' && s.banner === '' && /79/.test(s.price), url + ': Angebot bleibt nach Ende sichtbar ' + JSON.stringify(s));

      await later(p, '2026-12-24T09:00:00Z');
      s = await state(p);
      check(/39/.test(s.now) && /79/.test(s.struck.join(' ')), url + ': Weihnachts-Fenster erscheint nicht wieder');
      check(de ? /Weihnacht/i.test(s.badge) : /Christmas/i.test(s.badge), url + ': Weihnachts-Plakette fehlt (' + s.badge + ')');
      check(s.badge !== 'Black Friday' && !/Black/.test(s.banner), url + ': Black-Friday-Text im Weihnachts-Fenster');

      await p.selectOption('#wlCurrency', 'USD');
      s = await state(p);
      check(s.struck.length === 0 && s.badge === '' && s.sale === '' && /89/.test(s.price), url + ': Angebot darf nur in Euro gelten (' + s.price + ')');
      check(p.errs.length === 0, url + ': JS-Fehler ' + p.errs[0]);
      await p.context().close();
    }
    // Angebots-Siegel darf auf dem Handy nicht über den Rand ragen (live gefunden: 3 px bei 320/390 px).
    for (const url of ['/einbinden/', '/en/embed/']) for (const width of [320, 390]) {
      const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width, height: 900 } });
      const p = await c.newPage();
      await p.clock.install({ time: new Date('2026-12-04T10:00:00Z') });
      await c.route('**/*', async r => { const u = r.request().url(); if (u.includes('/functions/v1/whitelabel-offer')) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(catalog(Date.parse('2026-12-04T10:00:00Z'))) }); return u.startsWith(base) ? r.continue() : r.abort(); });
      await p.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 90000 }); await p.waitForTimeout(600);
      const vis = await p.locator('.eb-sale').isVisible();
      let worst = 0;
      for (const ms of [0, 600, 1200, 1800]) { await p.clock.runFor(ms ? 600 : 0); worst = Math.max(worst, await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); }
      check(vis, url + ' ' + width + ': SALE-Siegel fehlt im Angebot');
      check(worst <= 0, url + ' ' + width + ': Seite ' + worst + ' px zu breit (SALE-Siegel)');
      await c.close();
    }
    // Währung nach Region: GitHub Pages kennt kein Land, also entscheidet die Zeitzone des Browsers. UK-Besucher sehen Pfund.
    for (const [tz, cur, url] of [['Europe/London', 'GBP', '/en/embed/'], ['Europe/London', 'GBP', '/einbinden/'], ['Europe/Zurich', 'CHF', '/en/embed/'], ['America/New_York', 'USD', '/en/embed/'], ['Europe/Berlin', 'EUR', '/einbinden/'], ['Asia/Bangkok', 'USD', '/en/embed/'], ['America/Toronto', 'USD', '/en/embed/'], ['Europe/Paris', 'EUR', '/en/embed/']]) {
      const c = await b.newContext({ serviceWorkers: 'block', timezoneId: tz, viewport: { width: 1100, height: 1000 } });
      const p = await c.newPage(); const errs = []; const trace = [];
      p.on('pageerror', e => errs.push(e.message));
      await c.route('**/*', async r => {
        const u = r.request().url();
        if (u.includes('/cdn-cgi/')) trace.push(u);
        if (u.includes('/functions/v1/whitelabel-offer')) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(catalog(Date.parse('2026-12-10T09:00:00Z'))) });
        return u.startsWith(base) ? r.continue() : r.abort();
      });
      await p.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await p.waitForTimeout(600);
      const v = await p.inputValue('#wlCurrency');
      const price = (await p.locator('[data-wl-price="professional"]').innerText()).replace(/\s+/g, ' ');
      check(v === cur, tz + ' ' + url + ': Währung ' + v + ' statt ' + cur);
      if (cur === 'GBP') check(/£\s?79|79\s?£/.test(price), tz + ' ' + url + ': Preis nicht in Pfund (' + price + ')');
      check(trace.length === 0, tz + ': Anfrage an nicht vorhandenen Länderdienst ' + trace[0]);
      check(errs.length === 0, tz + ' ' + url + ': JS-Fehler ' + errs[0]);
      await c.close();
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label offers: marked 79 -> 39, Geneva time, disappears and returns per window (DE/EN); currency by region (UK = GBP).');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
