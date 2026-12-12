-- Auszahlung per Stripe Connect (Express). Standardmäßig AUS: Schalter in der Konfiguration UND Umgebungsvariable PARTNER_CONNECT_ENABLED.
-- Rein additiv. Die manuelle Auszahlung bleibt als Rückfall.
begin;

alter table billing.whitelabel_partner_config add column if not exists connect_payouts_enabled boolean not null default false;

create table if not exists billing.whitelabel_partner_connect (
  partner_id uuid primary key references billing.whitelabel_partners(id) on delete cascade,
  stripe_account_id text not null unique,
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  transfers_active boolean not null default false,
  payouts_active boolean not null default false,
  requirements_due boolean not null default false,
  livemode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table billing.whitelabel_partner_connect enable row level security;
revoke all on billing.whitelabel_partner_connect from public, anon, authenticated;

alter table billing.whitelabel_partner_payouts drop constraint if exists whitelabel_partner_payouts_status_check;
alter table billing.whitelabel_partner_payouts add constraint whitelabel_partner_payouts_status_check check (status in ('recorded', 'paid', 'reversed'));
alter table billing.whitelabel_partner_statements add column if not exists payout_error text;

-- Überweisung kam nicht an (zurückgebucht): Buchungen werden wieder "freigegeben", Beleg wieder offen, Status "fehlgeschlagen". Der Beleg bleibt gleich nummeriert.
create or replace function billing.reopen_partner_statement(p_statement uuid, p_error text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare s billing.whitelabel_partner_statements%rowtype;
begin
  select * into s from billing.whitelabel_partner_statements where id = p_statement for update;
  if s.id is null or s.status <> 'paid' then return false; end if;
  update billing.whitelabel_partner_ledger set status = 'approved', payout_id = null, paid_at = null where statement_id = s.id and status = 'paid';
  -- Die Referenz wird frei, damit derselbe Beleg erneut ausgezahlt werden kann (Eindeutigkeit je Partner/Monat/Währung/Referenz).
  update billing.whitelabel_partner_payouts set status = 'reversed', payment_reference = payment_reference || '#zurueck-' || substr(id::text, 1, 8), note = coalesce(note, '') || ' · zurückgebucht' where id = s.payout_id;
  update billing.whitelabel_partner_statements set status = 'issued', payout_id = null, payout_method = null, payout_reference = null, stripe_transfer_id = null,
      payout_status = 'failed', payout_error = left(coalesce(p_error, ''), 200), paid_at = null where id = s.id;
  insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
    values ('payout_failed:' || s.id::text || ':' || extract(epoch from now())::bigint, s.partner_id, 'payout_failed',
      jsonb_build_object('statement_number', s.statement_number, 'currency', s.currency, 'total_minor', s.total_minor))
    on conflict (event_key) do nothing;
  insert into billing.whitelabel_partner_audit_log (event_type, partner_id, details)
    values ('statement_payout_reopened', s.partner_id, jsonb_build_object('statement_id', s.id, 'number', s.statement_number, 'error', left(coalesce(p_error, ''), 200)));
  return true;
end $$;
revoke execute on function billing.reopen_partner_statement(uuid, text) from public, anon, authenticated;

-- Stripe meldet: Auszahlung auf das Bankkonto des Partners ist angekommen bzw. fehlgeschlagen (neuester Beleg "unterwegs" dieses Partners).
create or replace function billing.set_partner_statement_arrival(p_account text, p_ok boolean, p_error text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare sid uuid; pid uuid; num text; cur text; tot integer;
begin
  select partner_id into pid from billing.whitelabel_partner_connect where stripe_account_id = p_account;
  if pid is null then return null; end if;
  select id, statement_number, currency, total_minor into sid, num, cur, tot from billing.whitelabel_partner_statements
    where partner_id = pid and payout_method = 'connect' and payout_status = 'in_transit' order by paid_at limit 1;
  if sid is null then return null; end if;
  if p_ok then
    update billing.whitelabel_partner_statements set payout_status = 'paid', payout_error = null where id = sid;
    insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
      values ('arrived:' || sid::text, pid, 'payout_paid', jsonb_build_object('statement_number', num, 'currency', cur, 'total_minor', tot)) on conflict (event_key) do nothing;
  else
    update billing.whitelabel_partner_statements set payout_status = 'failed', payout_error = left(coalesce(p_error, ''), 200) where id = sid;
    insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
      values ('arrfail:' || sid::text, pid, 'payout_failed', jsonb_build_object('statement_number', num, 'currency', cur, 'total_minor', tot)) on conflict (event_key) do nothing;
  end if;
  return sid;
end $$;
revoke execute on function billing.set_partner_statement_arrival(text, boolean, text) from public, anon, authenticated;

commit;
