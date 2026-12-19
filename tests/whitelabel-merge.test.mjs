import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const built = spawnSync('python3', ['scripts/build_embed.py'], { encoding: 'utf8' });
assert.equal(built.status, 0, built.stderr || built.stdout);

for (const file of ['einbinden/index.html', 'en/embed/index.html']) {
  const html = readFileSync(file, 'utf8');
  assert.ok(!html.includes('<<<<<<<'), `${file}: unresolved merge marker`);
  for (const currency of ['EUR', 'GBP', 'CHF', 'USD']) {
    assert.match(html, new RegExp(`<option>${currency}</option>`), `${file}: ${currency} missing`);
  }
  assert.ok(!html.includes('<option>CAD</option>'), `${file}: CAD wurde am 19.12.2026 entfernt`);
  assert.match(html, /src="\/whitelabel-pricing\.js(?:\?[^"]+)?"/, `${file}: Stripe pricing client missing`);
  assert.match(html, /src="\/billing-config\.js(?:\?[^"]+)?"/, `${file}: billing feature gates missing`);
  assert.match(html, /data-wl-inquiry="professional"/, `${file}: Stripe Professional path missing`);
  assert.match(html, /data-wl-inquiry="business"/, `${file}: Stripe Business path missing`);
  assert.ok(!html.includes('data-wise'), `${file}: Wise buttons are removed from the white-label pages`);
  assert.ok(!html.includes('wise.com'), `${file}: no Wise link on the page`);
  assert.match(html, /data-wl-interval="month"/, `${file}: monthly term button missing`);
  assert.match(html, /data-wl-interval="year"/, `${file}: annual term button missing`);
  assert.match(html, /data-wl-inquiry="agency"/, `${file}: Agency quote request missing`);
}

const pricingClient = readFileSync('whitelabel-pricing.js', 'utf8');
assert.match(pricingClient, /Authorization:\s*['`]Bearer /, 'White-label offer request must pass the publishable key in Authorization');
assert.match(pricingClient, /whitelabelCheckoutEnabled/, 'Stripe checkout must be feature gated');
assert.doesNotMatch(pricingClient, /\bwise\b/i, 'Wise prices and orders are gone from the pricing client');
assert.match(pricingClient, /ANNUAL_PRICES/, 'Annual prices come from the shared policy');
assert.match(pricingClient, /whitelabel-license/, 'Licence and domain management client missing');
assert.match(pricingClient, /returnTo:'whitelabel'/, 'Stripe customer portal must return to licence management');
assert.match(pricingClient, /add_domain/, 'Domain registration client missing');
const checkoutSource = readFileSync('supabase/functions/whitelabel-checkout/index.ts', 'utf8');
assert.ok(!checkoutSource.includes('consent_collection'), 'White-label checkout must not demand a terms URL that does not exist');
assert.ok(checkoutSource.includes('custom_text'), 'White-label checkout must state the licence scope at payment');
const billingConfig = readFileSync('billing-config.js', 'utf8');
assert.match(billingConfig, /whitelabelCheckoutEnabled:\s*true/, 'Stripe checkout was approved on 01.12.2026');
assert.match(billingConfig, /whitelabelWiseEnabled:\s*false/, 'Wise stays off on the white-label pages (Dan, 11.12.2026)');
assert.match(billingConfig, /whitelabel_pro_monthly:\s*79/, 'Professional regular price mismatch');
assert.match(billingConfig, /whitelabel_business_monthly:\s*199/, 'Business regular price mismatch');

console.log('White-label merge: five Stripe currencies, monthly/annual term buttons and no Wise on the pages (DE/EN).');

// Jahrespreise in der Konfiguration müssen den festgelegten Preisen entsprechen (Dan, 11.12.2026)
{
 const {ANNUAL_PRICES}=await import('../whitelabel-policy.mjs');
 assert.match(billingConfig,new RegExp(`whitelabel_pro_yearly:\\s*${ANNUAL_PRICES.EUR.professional/100}\\b`),'Professional Jahrespreis weicht von der Policy ab');
 assert.match(billingConfig,new RegExp(`whitelabel_business_yearly:\\s*${ANNUAL_PRICES.EUR.business/100}\\b`),'Business Jahrespreis weicht von der Policy ab');
}
