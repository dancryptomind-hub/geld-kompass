/* White-Label-Lieferung: Auf lizenzierten Domains kein Geld-Kompass-Hinweis, dafür die eigene Marke.
   Ohne Lizenz oder bei Serverfehler bleibt der Anbieterhinweis sichtbar. Alle 12 Rechner in DE und EN. */
const { chromium } = require('playwright');
const fs = require('fs');
module.exports = async function () {
  const base = process.env.GK_TEST_BASE || 'http://localhost:8765';
  const source = fs.readFileSync(__dirname + '/../scripts/build_embed.py', 'utf8');
  const pages = [];
  for (const [de, en] of [['sparplan-rechner', 'savings-plan-calculator'], ['notgroschen-rechner', 'emergency-fund-calculator'], ['freiheitstage-rechner', 'freedom-days-calculator'],
    ['schuldenfrei-rechner', 'debt-free-calculator'], ['schneeball-lawine-rechner', 'debt-snowball-avalanche-calculator'], ['vier-prozent-regel-rechner', '4-percent-rule-calculator'],
    ['kreditkarten-rechner', 'credit-card-payoff-calculator'], ['inflationsrechner', 'inflation-calculator'], ['abo-als-aktie', 'subscription-as-investment'],
    ['waehrungsrechner', 'currency-converter'], ['steuern-nach-wohnsitz', 'taxes-by-residence'], ['immobilienfinanzierung-rechner', 'property-finance-calculator']]) pages.push('/rechner/' + de + '/', '/en/calculators/' + en + '/');
  // Chromium blockiert Rahmen von fremden Seiten auf localhost, daher ein Test-Hostname.
  const app = 'http://gk.example';
  const b = await chromium.launch();
  const bad = [];

  async function embed(path, mode, extra = '') {
    const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin', viewport: { width: 800, height: 1400 } });
    const p = await c.newPage();
    p.errs = []; p.asked = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await c.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith('http://www.kunde.example/')) return r.fulfill({ contentType: 'text/html', body: `<iframe src="${app}${path}?embed=1${extra}" style="width:760px;height:1300px"></iframe>` });
      if (u.includes('/functions/v1/whitelabel-embed')) {
        p.asked.push(new URL(u).searchParams.get('host'));
        return mode === 'error' ? r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '{}' })
          : r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ licensed: mode === 'licensed' }) });
      }
      if (u.startsWith(app)) return r.fetch({ url: base + u.slice(app.length) }).then(response => r.fulfill({ response }));
      return r.abort();
    });
    await p.goto('http://www.kunde.example/', { waitUntil: 'load', timeout: 90000 });
    const frame = p.frames().find(f => f.url().startsWith(app));
    await frame.waitForLoadState('load');
    await p.waitForTimeout(700);
    const state = await frame.evaluate(() => ({
      text: document.body.innerText,
      links: [...document.querySelectorAll('a[href]')].filter(a => a.getClientRects().length && getComputedStyle(a).visibility !== 'hidden' && /geld-kompass\.com|^\//.test(a.getAttribute('href'))).length,
      accent: getComputedStyle(document.documentElement).getPropertyValue('--gold').trim(),
      logos: [...document.querySelectorAll('img')].filter(i => i.getClientRects().length).map(i => i.getAttribute('src')),
      injected: !!document.querySelector('.gkpow b script, .gkpow img[onerror]'),
    }));
    state.errs = p.errs; state.asked = p.asked;
    await c.close();
    return state;
  }

  try {
    const brand = '&brand=' + encodeURIComponent('Muster <b>Beratung</b>') + '&accent=ff0000&logo=' + encodeURIComponent('https://www.kunde.example/logo.png');
    for (const path of pages) {
      const s = await embed(path, 'licensed', brand);
      const hit = s.text.match(/.{0,40}(Geld-Kompass|Money Compass).{0,40}/i);
      if (hit) bad.push(path + ' lizenziert zeigt: ' + hit[0].replace(/\s+/g, ' '));
      if (s.links) bad.push(path + ' lizenziert: ' + s.links + ' sichtbare Geld-Kompass-Links');
      if (!s.text.includes('Muster <b>Beratung</b>')) bad.push(path + ': eigener Name fehlt oder wurde als HTML gelesen');
      if (s.accent.toLowerCase() !== '#ff0000') bad.push(path + ': eigene Farbe fehlt (' + s.accent + ')');
      if (s.asked[0] !== 'www.kunde.example') bad.push(path + ': Domain nicht geprueft ' + s.asked);
      if (s.errs.length) bad.push(path + ' JS-Fehler ' + s.errs[0]);
    }
    for (const [path, lang] of [[pages[0], 'de'], ['/rechner/immobilienfinanzierung-rechner/', 'de'], ['/en/calculators/property-finance-calculator/', 'en']]) for (const mode of ['free', 'error']) {
      const s = await embed(path, mode, brand);
      if (!(lang === 'en' ? /Powered by/i : /Bereitgestellt von/i).test(s.text) || !s.links) bad.push(mode + ': Anbieterhinweis fehlt');
      if (s.text.includes('Muster')) bad.push(mode + ': eigene Marke ohne Lizenz sichtbar');
      if (s.accent.toLowerCase() === '#ff0000') bad.push(mode + ': eigene Farbe ohne Lizenz');
    }
    for (const path of ['/einbinden/', '/en/embed/']) {
      const c = await b.newContext({ serviceWorkers: 'block', timezoneId: 'Europe/Berlin' });
      const p = await c.newPage();
      await p.route('**/assets/supabase-*.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'t'}}})}})};" }));
      await p.route('https://cwznthfefbeglamnwyry.supabase.co/functions/v1/**', r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
        body: r.request().url().includes('whitelabel-license') ? JSON.stringify({ license: { plan: 'professional', status: 'active', provider: 'stripe', domainLimit: 3 }, domains: [] }) : '{}' }));
      await p.goto(base + path, { waitUntil: 'load', timeout: 90000 });
      await p.locator('#wlLicensePanel input[name="wl-name"]').fill('Muster "AG"', { timeout: 5000 }).catch(() => bad.push(path + ': Marken-Felder fehlen'));
      await p.locator('#wlLicensePanel input[name="wl-logo"]').fill('https://firma.example/l.png', { timeout: 2000 }).catch(() => {});
      const code = await p.locator('#ebCode').inputValue();
      if (!code.includes('brand=Muster%20%22AG%22') || !code.includes('logo=https%3A%2F%2Ffirma.example') || !code.includes('title="') || !code.includes('· Muster AG"')) bad.push(path + ': Einbettungscode ohne Marke ' + code.slice(0, 260));
      await c.close();
    }
  } finally { await b.close(); }
  if (bad.length) throw new Error(bad.join('\n'));
  console.log('White-label delivery: 24 embedded calculators branded only on licensed domains.');
};
if (require.main === module) module.exports().catch(e => { console.error(e.message); process.exit(1); });
