import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';

const stripe=readFileSync('supabase/functions/billing-webhook/index.ts','utf8');
for(const event of ['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','invoice.paid','invoice.payment_failed','charge.refunded','charge.dispute.created','charge.dispute.closed','radar.early_fraud_warning.created'])assert.match(stripe,new RegExp(`case ["']${event.replaceAll('.','\\.')}["']`),`Stripe event missing: ${event}`);
assert.match(stripe,/syncWhiteLabelSubscription/,'Stripe subscription synchronisation missing');
assert.match(stripe,/refreshWhiteLabelEntitlement/,'White-label entitlement refresh missing');
assert.match(stripe,/gk_wl_intent/,'White-label checkout expiry/failure mapping missing');

const wise=readFileSync('supabase/functions/wise-webhook/index.ts','utf8');
assert.match(wise,/eventType !== "balances#credit"/,'Only incoming Wise credits may activate licences');
assert.doesNotMatch(wise,/evt\.subscription_id/,'Webhook subscription id must never be used as payment idempotency key');
assert.match(wise,/fulfill_whitelabel_wise/,'Atomic Wise licence fulfilment missing');
console.log('White-label webhooks: Stripe lifecycle coverage and safe Wise credit fulfilment are present.');
