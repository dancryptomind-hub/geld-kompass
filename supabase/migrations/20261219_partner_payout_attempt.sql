-- Echter Stripe-Test hat gezeigt: Nach einer zurückgebuchten Überweisung lieferte derselbe Idempotenz-Schlüssel dieselbe (zurückgebuchte) Überweisung
-- zurück, und der Beleg wäre als bezahlt markiert worden. Jeder neue Auszahlungsversuch bekommt deshalb einen eigenen Schlüssel (Zähler je Beleg).
begin;
alter table billing.whitelabel_partner_statements add column if not exists payout_attempt integer not null default 0 check (payout_attempt >= 0);
create or replace function billing.reopen_partner_statement(p_statement uuid, p_error text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare s billing.whitelabel_partner_statements%rowtype;
begin
  select * into s from billing.whitelabel_partner_statements where id = p_statement for update;
  if s.id is null or s.status <> 'paid' then return false; end if;
  update billing.whitelabel_partner_ledger set status = 'approved', payout_id = null, paid_at = null where statement_id = s.id and status = 'paid';
  update billing.whitelabel_partner_payouts set status = 'reversed', payment_reference = payment_reference || '#zurueck-' || substr(id::text, 1, 8), note = coalesce(note, '') || ' · zurückgebucht' where id = s.payout_id;
  update billing.whitelabel_partner_statements set status = 'issued', payout_id = null, payout_method = null, payout_reference = null, stripe_transfer_id = null,
      payout_status = 'failed', payout_error = left(coalesce(p_error, ''), 200), paid_at = null, payout_attempt = payout_attempt + 1 where id = s.id;
  insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
    values ('payout_failed:' || s.id::text || ':' || extract(epoch from now())::bigint, s.partner_id, 'payout_failed',
      jsonb_build_object('statement_number', s.statement_number, 'currency', s.currency, 'total_minor', s.total_minor))
    on conflict (event_key) do nothing;
  insert into billing.whitelabel_partner_audit_log (event_type, partner_id, details)
    values ('statement_payout_reopened', s.partner_id, jsonb_build_object('statement_id', s.id, 'number', s.statement_number, 'error', left(coalesce(p_error, ''), 200)));
  return true;
end $$;
revoke execute on function billing.reopen_partner_statement(uuid, text) from public, anon, authenticated;
commit;
