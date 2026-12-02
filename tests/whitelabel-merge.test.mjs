import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const built = spawnSync('python3', ['scripts/build_embed.py'], { encoding: 'utf8' });
assert.equal(built.status, 0, built.stderr || built.stdout);

for (const file of ['einbinden/index.html', 'en/embed/index.html']) {
  const html = readFileSync(file, 'utf8');
  assert.ok(!html.includes('<<<<<<<'), `${file}: unresolved merge marker`);
  for (const currency of ['EUR', 'GBP', 'CHF', 'USD', 'CAD']) {
    assert.match(html, new RegExp(`<option>${currency}</option>`), `${file}: ${currency} missing`);
  }
  assert.match(html, /src="\/whitelabel-pricing\.js"/, `${file}: Stripe pricing client missing`);
  assert.match(html, /src="\/billing-config\.js"/, `${file}: billing feature gates missing`);
  assert.match(html, /data-wl-inquiry="professional"/, `${file}: Stripe Professional path missing`);
  assert.match(html, /data-wl-inquiry="business"/, `${file}: Stripe Business path missing`);
  assert.match(html, /src="\/embed-payment\.js"/, `${file}: Wise payment client missing`);
  assert.match(html, /data-wise="offer"/, `${file}: Wise offer missing`);
  assert.match(html, /data-wise="professional"/, `${file}: Wise Professional path missing`);
  assert.match(html, /data-wise="business"/, `${file}: Wise Business path missing`);
  assert.ok(!html.includes('wise.com/pay/'), `${file}: no payment link without a saved order`);
  assert.match(html, /subject=White-Label%20Agency%20Wise/, `${file}: Agency quote request missing`);
}

const pricingClient = readFileSync('whitelabel-pricing.js', 'utf8');
assert.match(pricingClient, /Authorization:\s*['`]Bearer /, 'White-label offer request must pass the publishable key in Authorization');
assert.match(pricingClient, /whitelabelCheckoutEnabled/, 'Stripe checkout must be feature gated');
assert.match(pricingClient, /whitelabelWiseEnabled/, 'Wise checkout must be feature gated');
assert.match(pricingClient, /whitelabel-license/, 'Licence and domain management client missing');
assert.match(pricingClient, /returnTo:'whitelabel'/, 'Stripe customer portal must return to licence management');
assert.match(pricingClient, /add_domain/, 'Domain registration client missing');
const checkoutSource = readFileSync('supabase/functions/whitelabel-checkout/index.ts', 'utf8');
assert.ok(!checkoutSource.includes('consent_collection'), 'White-label checkout must not demand a terms URL that does not exist');
assert.ok(checkoutSource.includes('custom_text'), 'White-label checkout must state the licence scope at payment');
const billingConfig = readFileSync('billing-config.js', 'utf8');
assert.match(billingConfig, /whitelabelCheckoutEnabled:\s*true/, 'Stripe checkout was approved on 01.12.2026');
assert.match(billingConfig, /whitelabelWiseEnabled:\s*true/, 'Wise checkout was approved on 30.11.2026');
assert.ok(pricingClient.includes(`closest('[data-wise="offer"],[data-wise="professional"],[data-wise="business"]')`), 'Every self-service Wise button must create an order first');
assert.match(billingConfig, /whitelabel_pro_monthly:\s*79/, 'Professional regular price mismatch');
assert.match(billingConfig, /whitelabel_business_monthly:\s*199/, 'Business regular price mismatch');

console.log('White-label merge: five Stripe currencies and guarded Wise payment paths generated in DE/EN.');
