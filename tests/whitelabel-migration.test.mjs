import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';

const sql=readFileSync('supabase/migrations/20261130_whitelabel_automation.sql','utf8');
for(const table of ['whitelabel_licenses','whitelabel_domains','whitelabel_checkouts','whitelabel_email_outbox','wise_whitelabel_events'])assert.match(sql,new RegExp(`create table if not exists billing\\.${table}\\b`),`${table} missing`);
assert.match(sql,/plan='professional' and domain_limit=3/,'Professional limit must be 3');
assert.match(sql,/plan='business' and domain_limit=10/,'Business limit must be 10');
assert.match(sql,/if used>=allowed then raise exception 'domain_limit_reached'/,'Domain limit guard missing');
assert.match(sql,/status='past_due' and grace_until>now\(\)/,'Expired grace must block paid domain access immediately');
assert.match(sql,/insert into billing\.wise_whitelabel_events[\s\S]*on conflict\(transfer_id\) do nothing/,'Wise webhook idempotency missing');
assert.match(sql,/pg_advisory_xact_lock/,'Concurrent Wise renewals must be serialized');
assert.match(sql,/greatest\(coalesce\(current_period_end,now\(\)\),now\(\)\)\+case/,'Wise renewal must extend existing term');
assert.match(sql,/attempts<5/,'Email retries must be bounded');
assert.match(sql,/for update skip locked/,'Email claims must be concurrency safe');
assert.match(sql,/p_status in\('active','past_due','suspended','cancelled'\)/,'Pending subscriptions must not produce cancellation mail');
assert.match(sql,/interval '24 hours'/,'Payment grace period must be exactly 24 hours');
assert.match(sql,/coalesce\(billing\.whitelabel_licenses\.grace_until,excluded\.grace_until\)/,'Repeated Stripe webhooks must not restart grace period');
assert.match(sql,/create or replace function billing\.reconcile_whitelabel_licenses\(\)/,'Automatic licence reconciliation missing');
assert.match(sql,/set status='past_due',grace_until=now\(\)\+interval '24 hours'[\s\S]*where l\.provider='wise' and l\.status='active' and l\.current_period_end<=now\(\)/,'Wise expiry must start grace period');
assert.match(sql,/where l\.status='past_due' and l\.grace_until<=now\(\)/,'Past-due licences must be suspended after grace period');
assert.match(sql,/'wise_renewal_due'/,'Wise renewal reminder missing');
assert.match(sql,/state in\('reserved','pending'\) and c\.created_at<=now\(\)-interval '2 days'/,'Stale checkouts must expire automatically');
for(const fn of ['claim_whitelabel_emails\\(integer\\)','reconcile_whitelabel_licenses\\(\\)'])assert.match(sql,new RegExp(`revoke execute on function billing\\.${fn} from public,anon,authenticated`));
console.log('White-label migration: limits, 24-hour grace, automatic suspension, Wise renewal and bounded email queue are present.');

// Jahreslizenz und Partner-Provision (Migration 20261212): additiv, wiederholbar, ohne Obergrenze 3 in der Tabelle.
{
 const y=readFileSync('supabase/migrations/20261212_whitelabel_yearly_partner.sql','utf8');
 assert.match(y,/billing_interval text not null default 'month'/,'Bestehende Lizenzen bleiben Monatsabos');
 assert.match(y,/check \(billing_interval in \('month','year'\)\)/,'Laufzeit nur Monat oder Jahr (keine 5-Jahres-Lizenz)');
 assert.match(y,/lifetime_commission boolean not null default false/,'Lebenslange Provision ist standardmäßig aus');
 assert.match(y,/lifetime_commission_set_by uuid references auth\.users/,'Wer den Schalter gesetzt hat, wird gespeichert');
 assert.doesNotMatch(y,/billing_month_index <= 3|between 1 and 3/,'Die Obergrenze 3 gehört nicht mehr in die Tabelle');
 assert.match(y,/whitelabel_partner_ledger_payment_number_once[\s\S]*\(referral_id, billing_interval, billing_month_index\)/,'Zahlungsnummer darf nie doppelt vergeben werden');
 assert.doesNotMatch(y,/\bdrop (table|column)\b/i,'Migration löscht keine Daten');
 assert.doesNotMatch(y,/five|5.?year|fuenf/i,'Keine 5-Jahres-Lizenz');
 console.log('Jahres-Migration: additiv, Monat als Standard, Lebenslang aus, Zahlungsnummer eindeutig.');
}

// Abrechnung und Krypto-Beleg: nur ergänzen, nie löschen; Mindestbetrag und Belegnummern sind Pflicht.
{
  const fs2 = await import('node:fs');
  for (const f of ['supabase/migrations/20261213_partner_crypto.sql', 'supabase/migrations/20261214_partner_abrechnung.sql', 'supabase/migrations/20261221_partner_onetime_and_local.sql', 'supabase/migrations/20261222_partner_wise.sql', 'supabase/migrations/20261223_partner_tier_countsfor.sql', 'supabase/migrations/20261226_crypto_currency.sql']) {
    const sqlText = fs2.readFileSync(f, 'utf8');
    assert.ok(!/\bdrop\s+table\b|\btruncate\b|\bdelete\s+from\b/i.test(sqlText), f + ' löscht nichts');
  }
  const ab = fs2.readFileSync('supabase/migrations/20261214_partner_abrechnung.sql', 'utf8');
  assert.ok(/min_payout_minor integer not null default 2500/.test(ab), 'Mindestbetrag 25 als Standard');
  assert.ok(/statement_number text not null unique/.test(ab), 'Belegnummer eindeutig');
  assert.ok(/total_minor integer not null check \(total_minor > 0\)/.test(ab), 'kein Beleg ohne Betrag');
  assert.ok(/total_m < min_m then return jsonb_build_object\('status', 'below_minimum'/.test(ab), 'unter Mindestbetrag kein Beleg');
  console.log('Abrechnungs-Migrationen: nur additiv, Mindestbetrag 25, Belegnummer eindeutig.');
}
