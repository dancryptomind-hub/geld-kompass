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
  assert.match(html, /data-wl-inquiry="professional"/, `${file}: Stripe Professional path missing`);
  assert.match(html, /data-wl-inquiry="business"/, `${file}: Stripe Business path missing`);
  assert.match(html, /src="\/embed-payment\.js"/, `${file}: Wise payment client missing`);
  assert.match(html, /data-wise="offer"/, `${file}: Wise offer missing`);
  assert.match(html, /data-wise="professional"/, `${file}: Wise Professional path missing`);
  assert.match(html, /data-wise="business"/, `${file}: Wise Business path missing`);
  assert.match(html, /id="ebAgencyConsent"/, `${file}: Agency consent missing`);
}

const pricingClient = readFileSync('whitelabel-pricing.js', 'utf8');
assert.match(pricingClient, /Authorization:\s*['`]Bearer /, 'White-label offer request must pass the publishable key in Authorization');

console.log('White-label merge: five Stripe currencies and guarded Wise payment paths generated in DE/EN.');
