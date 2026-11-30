import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';

const source=readFileSync('supabase/functions/whitelabel-maintenance/index.ts','utf8');
const licence=readFileSync('supabase/functions/whitelabel-license/index.ts','utf8');
assert.match(source,/req\.method!==["']POST["']/,'Maintenance must only accept POST');
assert.match(source,/WHITELABEL_MAINTENANCE_CRON_SECRET/,'Maintenance secret missing');
assert.match(source,/x-cron-secret/,'Maintenance secret header missing');
assert.match(source,/billing\.reconcile_whitelabel_licenses\(\)/,'Licence reconciliation call missing');
assert.match(source,/refreshWhiteLabelEntitlement/,'Updated account entitlement must be refreshed');
assert.doesNotMatch(source,/whiteLabelEmail|api\.resend\.com/,'Maintenance must not send email directly');
assert.match(licence,/license\.status==='past_due'&&grace>now/,'Paid licence actions must stop exactly when grace expires');
console.log('White-label maintenance: secret-protected reconciliation and entitlement refresh are present.');
