/* Independent browser contract checks: the approved amounts are literal fixtures. */
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path');
module.exports=async function(){
 const b=await (process.env.GK_TEST_BROWSER==='webkit'?webkit:chromium).launch();
 const expected={offer:39,professional:79,business:199};
 const base=process.env.GK_TEST_BASE||'http://localhost:8765';
 const {catalog}=await import(pathToFileURL(path.join(__dirname,'..','whitelabel-policy.mjs')).href);
 try{
 for(const lang of ['de','en'])for(const width of [320,390,820,1440]){
  const c=await b.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
  const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  // Das Angebot kommt vom Server (gleiche Regel wie im Betrieb), nicht aus der Seite.
  await c.route('**/*',async r=>{const u=r.request().url();if(u.includes('/functions/v1/whitelabel-offer'))return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(catalog(await p.evaluate(()=>Date.now())))});return u.startsWith(base)?r.continue():r.abort();});
  await p.clock.install({time:new Date('2026-11-28T12:00:00Z')});
  await p.goto(base+(lang==='de'?'/einbinden/':'/en/embed/')+'?lang='+lang,{waitUntil:'domcontentloaded',timeout:90000});
  await p.locator('[data-wise=offer]:enabled').waitFor();
  for(const [idx,interval] of ['mo','yr'].entries()){
   await p.locator('[data-ebbill='+interval+']').click();
   for(const [key,amount] of Object.entries(expected))assert.ok((await p.locator('[data-wise='+key+']').textContent()).includes(String(amount*(idx?12:1))));
   assert.equal(await p.locator('[data-ebbill='+interval+']').getAttribute('aria-pressed'),'true');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,lang+' '+width+' overflow');
   if(process.env.GK_EMBED_SCREENSHOTS){await p.locator('#ebPricing').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.GK_EMBED_SCREENSHOTS+'/'+lang+'-'+width+'-'+interval+'.png',fullPage:true});}
  }
  assert.equal((await p.content()).includes('wise.com/pay/'),false,'no payment link without a saved order');
  for(const [instant,visible] of [['2026-11-26T22:59:59Z',false],['2026-11-26T23:00:00Z',true],['2026-12-07T22:59:59Z',true],['2026-12-07T23:00:00Z',false],['2026-12-19T22:59:59Z',false],['2026-12-19T23:00:00Z',true],['2027-01-01T22:59:59Z',true],['2027-01-01T23:00:00Z',false]]){
   await p.clock.setSystemTime(new Date(instant));
   await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(400);
   assert.equal(await p.locator('#gk-seasonal-offer').isVisible(),visible,instant);
   assert.equal(await p.locator('[data-wise=offer]').isEnabled(),visible,instant+' offer button');
   assert.equal(await p.locator('[data-wise=professional]').isVisible(),!visible,instant+' regular button');
  }
  assert.deepEqual(errors,[]);await c.close();
 }
 console.log('Embed EUR: DE/EN, 4 widths, monthly/yearly, no static payment links, all offer-window boundaries passed.');
 }finally{await b.close();}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exit(1);});
