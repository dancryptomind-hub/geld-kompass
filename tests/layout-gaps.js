/* Prüft alle App-Seiten auf Lücken: Karten nebeneinander müssen am Computer gleich hoch sein (Dans Vorgabe 04.11.2026). */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch(); const bad = [];
  for (const w of [1024, 1440]) for (const lang of ['de', 'en']) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } });
    await p.goto((process.env.BASE||'http://localhost:8765')+'/app/?lang=' + lang + '#overview'); await p.waitForTimeout(2000);
    const pages = await p.evaluate(() => [...document.querySelectorAll('section.page')].map(s => s.id.slice(2)));
    for (const pg of pages) {
      await p.evaluate(x => { location.hash = x; }, pg); await p.waitForTimeout(500);
      const r = await p.evaluate(() => { const s = document.querySelector('section.page.on'); if (!s) return []; const out = [];
        s.querySelectorAll(':scope > .g2').forEach(g => { const rows = {}; [...g.children].filter(c => c.offsetParent).forEach(c => { const bb = c.getBoundingClientRect(); const k = Math.round(bb.top); (rows[k] = rows[k] || []).push(bb.height); });
          Object.values(rows).forEach(h => { if (h.length > 1 && Math.max(...h) - Math.min(...h) > 4) out.push(h.map(Math.round).join(' vs ')); }); });
        return out; });
      r.forEach(x => bad.push(w + ' ' + lang + ' ' + pg + ': ' + x));
    }
    await p.close();
  }
  // Exercise the actual unlisted ARIVA entry points with the canonical shell and real embeds.
  for (const width of [390, 1280]) for (const colorScheme of ['light', 'dark']) {
    const p = await b.newPage({viewport:{width,height:900},colorScheme,serviceWorkers:'block'});
    const base = process.env.BASE || 'http://localhost:8765';
    await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    try {
      for (const key of ['notgroschen','schneeball-lawine']) {
        const url = base+'/partner-demo/ariva/'+key+'/';
        const response = await p.goto(url,{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200,url);
        await p.waitForFunction(() => document.querySelector('header.gk-chrome img.gk-logo')?.naturalWidth > 0);
        assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),'noindex,follow');
        assert.ok(await p.locator('main.wrap > section.card iframe').isVisible());
        assert.equal(await p.locator('footer.gk-foot').count(),1);
        assert.equal(await p.locator('main section.card').evaluate(el=>getComputedStyle(el).borderRadius),'20px');
        assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--gk-gold').trim().toLowerCase()),'#e3b55a');
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),url+' horizontal overflow '+width);
        const frame = p.frameLocator('iframe[data-gk]');
        await frame.locator('#big').waitFor({state:'visible'});
        assert.equal(await frame.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--bg').trim().toLowerCase()),colorScheme==='light'?'#f6f3ec':'#0e1730');
        assert.ok(await frame.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth+1),url+' iframe horizontal overflow '+width);
        if (key==='notgroschen') {
          await frame.locator('#cost').fill('1400');
          await frame.locator('#mon').selectOption('3');
          assert.match(await frame.locator('#big').innerText(),/4[.\s]200/);
          await frame.locator('#mon').selectOption('4');
          assert.match(await frame.locator('#big').innerText(),/5[.\s]600/);
        } else {
          await frame.locator('#b1').fill('800'); await frame.locator('#r1').fill('8'); await frame.locator('#m1').fill('40');
          await frame.locator('#b2').fill('2000'); await frame.locator('#r2').fill('20'); await frame.locator('#m2').fill('70');
          await frame.locator('#b3').fill('0'); await frame.locator('#b4').fill('0');
          await frame.locator('#budget').fill('200');
          const before=await frame.locator('#res').innerText(); assert.match(before,/Lawine: Zinsen/);
          await frame.locator('#budget').fill('260');
          assert.notEqual(await frame.locator('#res').innerText(),before);
          await frame.locator('#budget').fill('50');
          assert.match(await frame.locator('#big').innerText(),/Budget zu niedrig/);
        }
        console.log('ARIVA preview OK '+key+' '+width+'px '+colorScheme);
      }
    } finally { await p.close(); }
  }
  // Property finance: production paths, standard page and branded embed.
  require('./property-finance.js');
  for (const [slug,lang,cur] of [
    ['/rechner/immobilienfinanzierung-rechner/','de','EUR'],
    ['/en/calculators/property-finance-calculator/','en','GBP']
  ]) for (const [width,embed,theme] of [[390,true,'light'],[390,true,'dark'],[1280,false,'dark']]) {
    const p=await b.newPage({viewport:{width,height:900},colorScheme:theme,serviceWorkers:'block'});
    const base=process.env.BASE || 'http://localhost:8765';
    await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    try {
      const response=await p.goto(base+slug+'?cur='+cur+(embed?'&embed=1&theme='+theme:''),{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),200);
      assert.equal(await p.locator('html').getAttribute('lang'),lang);
      assert.equal(await p.locator('#gkCur').inputValue(),cur);
      assert.equal(await p.locator('header.gk-chrome img.gk-logo').isVisible(),!embed);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'property page horizontal overflow');
      const fmt=await p.evaluate(([lang,cur])=>[200000,1000,666.67,333.33,-1200,0,-166.67,-40].map(n=>new Intl.NumberFormat(lang==='de'?'de-DE':'en-GB',{style:'currency',currency:cur,minimumFractionDigits:2,maximumFractionDigits:2}).format(n)),[lang,cur]);
      const ids=['loan','payment','interest','principal','cash1','cash-rented','stress-rented'];
      assert.deepEqual(await Promise.all(ids.map(id=>p.locator('#'+id).innerText())),fmt.slice(0,7));
      assert.equal(await p.locator('#rent-month').innerText(),'3');
      assert.equal(await p.locator('#stress-month').innerText(),'6');
      assert.equal(await p.locator('#payoff-base').innerText(),lang==='de'?'27 Jahre, 7 Monate':'27 years, 7 months');
      assert.equal(await p.locator('#payoff-stress').innerText(),lang==='de'?'25 Jahre, 2 Monate':'25 years, 2 months');
      await p.locator('#years').fill('1');
      assert.equal(await p.locator('#payoff-base').innerText(),lang==='de'?'27 Jahre, 7 Monate':'27 years, 7 months');
      await p.locator('#initialRepayment').fill('0');
      assert.equal(await p.locator('#payoff-base').innerText(),lang==='de'?'Keine Tilgung':'No principal repayment');
      await p.locator('#initialRepayment').fill('2');
      await p.locator('#equity').fill('275000');
      assert.equal(await p.locator('#payoff-base').innerText(),lang==='de'?'Kein Darlehen':'No mortgage');
      await p.locator('#equity').fill('75000');
      await p.locator('#years').fill('10');
      await p.locator('#propertyTax').fill('40');
      assert.equal(await p.locator('#cash-rented').innerText(),fmt[7]);
      await p.locator('#rentStart').fill('0');
      assert.equal(await p.locator('#cash-rented').innerText(),'–');
      await p.locator('#price').fill('invalid');
      assert.equal(await p.locator('#property-error').isVisible(),true);
      assert.equal(await p.locator('#property-results').isVisible(),false);
      await p.locator('#price').fill('250000');
      assert.equal(await p.locator('#property-results').isVisible(),true);
      console.log('Property finance browser OK',lang,width,embed,theme);
    } finally { await p.close(); }
  }
  // Test the property calculator through both actual White-Label offer pages.
  for (const [offer,lang,cur,theme,width] of [['/einbinden/','de','EUR','light',390],['/en/embed/','en','GBP','dark',1280]]) {
    const p=await b.newPage({viewport:{width,height:900},serviceWorkers:'block'});
    const base=process.env.BASE || 'http://localhost:8765';
    await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    try {
      assert.equal((await p.goto(base+offer+'?lang='+lang,{waitUntil:'domcontentloaded'})).status(),200);
      assert.equal(await p.locator('#ebCalc option').count(),12);
      assert.equal(await p.locator('header.gk-chrome img.gk-logo').isVisible(),true);
      await p.locator('#ebLang').selectOption(lang);
      await p.locator('#ebCur').selectOption(cur);
      await p.locator('#ebTheme').selectOption(theme);
      await p.locator('#ebCalc').selectOption('11');
      const calc=lang==='de'?'/rechner/immobilienfinanzierung-rechner/':'/en/calculators/property-finance-calculator/';
      const expected=calc+'?embed=1&cur='+cur+'&theme='+theme;
      assert.equal(await p.locator('#ebFrame').getAttribute('src'),expected);
      assert.ok((await p.locator('#ebCode').inputValue()).includes('https://geld-kompass.com'+expected));
      const f=p.frameLocator('#ebFrame');
      assert.equal(await f.locator('html').getAttribute('lang'),lang);
      assert.equal(await f.locator('#gkCur').inputValue(),cur);
      const payoff=lang==='de'?'27 Jahre, 7 Monate':'27 years, 7 months';
      await f.locator('#payoff-base').filter({hasText:payoff}).waitFor();
      const before=await f.locator('#cash-rented').innerText();
      await f.locator('#rent').fill('1500');
      assert.notEqual(await f.locator('#cash-rented').innerText(),before);
      await p.locator('[data-ebmode="wl"]').click();
      assert.equal(await p.locator('.eb-wl').isVisible(),true);
      assert.equal(await p.locator('#ebFrame').getAttribute('src'),expected);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      // Poll with locator.evaluate: Playwright's waitForFunction uses eval and is blocked by the site's real CSP.
      const frame=p.locator('#ebFrame');
      const deadline=Date.now()+7500;
      let size;
      do {
        size=await frame.evaluate(f=>({height:f.clientHeight, content:f.contentDocument?.documentElement.scrollHeight}));
        if (size.content && size.height>=size.content-2) break;
        await new Promise(resolve=>setTimeout(resolve,100));
      } while (Date.now()<deadline);
      assert.ok(size.content && size.height>=size.content-2,
        `offer iframe resized to content (${lang}: frame=${size.height}, content=${size.content})`);
      console.log('Property finance offer and branding preview OK',lang,width,theme);
    } finally { await p.close(); }
  }
  await b.close();
  if (bad.length) { console.error('Lücken zwischen Karten:\n' + bad.join('\n')); process.exit(1); }
  console.log('Layout: keine Lücken zwischen Kartenpaaren (1024/1440 px, DE/EN)');
})().catch(error=>{ console.error(error); process.exit(1); });
