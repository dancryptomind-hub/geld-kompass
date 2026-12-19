-- Partner-Abrechnung: Stammdaten, nummerierte Monatsabrechnung, Mindestbetrag mit Übertrag, Auszahlungsstatus, Mail-Warteschlange.
-- Rein additiv. Die bisherige manuelle Auszahlungs-Erfassung bleibt unverändert nutzbar.
-- Rollback: neue Tabellen/Spalten/Funktionen entfernen; bestehende Buchungen behalten ihre Werte.
begin;

alter table billing.whitelabel_partner_config add column if not exists min_payout_minor integer not null default 2500;
alter table billing.whitelabel_partner_config drop constraint if exists whitelabel_partner_config_min_payout_check;
alter table billing.whitelabel_partner_config add constraint whitelabel_partner_config_min_payout_check check (min_payout_minor between 100 and 1000000);
alter table billing.whitelabel_partner_config add column if not exists auto_statements boolean not null default false;

-- 1) Stammdaten (privat oder Firma). Bankdaten liegen bewusst NICHT hier (Auszahlung über Stripe Connect bzw. Wise durch den Admin).
create table if not exists billing.whitelabel_partner_profiles (
  partner_id uuid primary key references billing.whitelabel_partners(id) on delete cascade,
  kind text not null check (kind in ('private', 'company')),
  legal_name text not null check (length(trim(legal_name)) between 2 and 160),
  company_name text check (company_name is null or length(trim(company_name)) between 2 and 160),
  street text not null check (length(trim(street)) between 3 and 160),
  postal_code text not null check (length(trim(postal_code)) between 2 and 20),
  city text not null check (length(trim(city)) between 2 and 100),
  country text not null check (country ~ '^[A-Z]{2}$'),
  tax_id text check (tax_id is null or length(trim(tax_id)) between 3 and 40),
  vat_registered boolean not null default false,
  lang text not null default 'de' check (lang in ('de', 'en')),
  confirmed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'private' or company_name is not null)
);
alter table billing.whitelabel_partner_profiles enable row level security;
revoke all on billing.whitelabel_partner_profiles from public, anon, authenticated;

-- 2) Fortlaufende Belegnummern (lückenlos je Jahr; Vergabe nur zusammen mit dem Beleg in derselben Transaktion).
create table if not exists billing.whitelabel_partner_counters (
  name text primary key,
  last_value integer not null default 0
);
alter table billing.whitelabel_partner_counters enable row level security;
revoke all on billing.whitelabel_partner_counters from public, anon, authenticated;

create or replace function billing.next_partner_document_number(p_prefix text, p_year integer)
returns text language plpgsql security invoker set search_path = '' as $$
declare n integer; key text := p_prefix || '-' || p_year::text;
begin
  insert into billing.whitelabel_partner_counters (name, last_value) values (key, 1)
    on conflict (name) do update set last_value = billing.whitelabel_partner_counters.last_value + 1
    returning last_value into n;
  return key || '-' || lpad(n::text, 6, '0');
end $$;
revoke execute on function billing.next_partner_document_number(text, integer) from public, anon, authenticated;

-- 3) Monatsabrechnung (Provisionsabrechnung/Gutschrift).
create table if not exists billing.whitelabel_partner_statements (
  id uuid primary key default gen_random_uuid(),
  statement_number text not null unique,
  partner_id uuid not null references billing.whitelabel_partners(id) on delete restrict,
  period_month text not null check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  currency text not null check (currency in ('EUR', 'GBP', 'CHF', 'USD', 'CAD')),
  total_minor integer not null check (total_minor > 0),
  entry_count integer not null check (entry_count > 0),
  carryover_in_minor integer not null default 0,
  partner_snapshot jsonb not null,
  lines jsonb not null,
  status text not null default 'issued' check (status in ('issued', 'paid', 'void')),
  payout_method text check (payout_method is null or payout_method in ('manual', 'connect')),
  payout_status text not null default 'open' check (payout_status in ('open', 'in_transit', 'paid', 'failed')),
  payout_id uuid references billing.whitelabel_partner_payouts(id) on delete restrict,
  payout_reference text,
  stripe_transfer_id text unique,
  is_test boolean not null default false,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists whitelabel_partner_statements_partner_idx on billing.whitelabel_partner_statements(partner_id, issued_at desc);
alter table billing.whitelabel_partner_statements enable row level security;
revoke all on billing.whitelabel_partner_statements from public, anon, authenticated;

alter table billing.whitelabel_partner_ledger add column if not exists statement_id uuid references billing.whitelabel_partner_statements(id) on delete restrict;
do $$
begin
  -- Alles, was schon vor dieser Funktion freigegeben war, löst keine Nachricht aus (nur beim ersten Lauf).
  if not exists (select 1 from information_schema.columns where table_schema = 'billing' and table_name = 'whitelabel_partner_ledger' and column_name = 'approved_notified_at') then
    alter table billing.whitelabel_partner_ledger add column approved_notified_at timestamptz;
    update billing.whitelabel_partner_ledger set approved_notified_at = now() where status in ('approved', 'paid');
  end if;
end $$;
alter table billing.whitelabel_partner_ledger add column if not exists statement_id uuid references billing.whitelabel_partner_statements(id) on delete restrict;
create index if not exists whitelabel_partner_ledger_statement_idx on billing.whitelabel_partner_ledger(statement_id) where statement_id is not null;

-- 4) Mail-Warteschlange für Partner (freigegeben / Abrechnung / unterwegs).
create table if not exists billing.whitelabel_partner_outbox (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  template text not null check (template in ('commission_approved', 'statement_issued', 'payout_in_transit', 'payout_paid', 'payout_failed')),
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists whitelabel_partner_outbox_open_idx on billing.whitelabel_partner_outbox(created_at) where sent_at is null;
alter table billing.whitelabel_partner_outbox enable row level security;
revoke all on billing.whitelabel_partner_outbox from public, anon, authenticated;

-- 5) Abrechnung erstellen: alle freigegebenen, noch nicht abgerechneten Buchungen (auch aus früheren Monaten = Übertrag).
--    Unter dem Mindestbetrag entsteht KEIN Beleg; die Buchungen bleiben offen und wandern in den nächsten Monat.
create or replace function billing.issue_partner_statement(
  p_partner uuid, p_period text, p_currency text, p_include_test boolean, p_issued_by uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  cur text := upper(trim(p_currency)); min_m integer; end_ts timestamptz; total_m integer; cnt integer; carry integer;
  prof billing.whitelabel_partner_profiles%rowtype; par billing.whitelabel_partners%rowtype; sid uuid := gen_random_uuid();
  num text; lines_json jsonb;
begin
  if p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'invalid_period_month'; end if;
  if cur not in ('EUR', 'GBP', 'CHF', 'USD', 'CAD') then raise exception 'invalid_currency'; end if;
  select * into par from billing.whitelabel_partners where id = p_partner for update;
  if par.id is null then raise exception 'partner_not_found'; end if;
  end_ts := (p_period || '-01')::date + interval '1 month';
  select min_payout_minor into min_m from billing.whitelabel_partner_config where id = 'default';
  min_m := coalesce(min_m, 2500);

  select coalesce(sum(commission_minor), 0)::integer, count(*)::integer,
         coalesce(sum(commission_minor) filter (where coalesce(approved_at, created_at) < (p_period || '-01')::date), 0)::integer
    into total_m, cnt, carry
    from billing.whitelabel_partner_ledger
    where partner_id = p_partner and currency = cur and status = 'approved' and payout_id is null and statement_id is null
      and coalesce(approved_at, created_at) < end_ts and (p_include_test or is_test = false);
  if cnt = 0 then return jsonb_build_object('status', 'no_entries'); end if;
  if total_m < min_m then return jsonb_build_object('status', 'below_minimum', 'total_minor', total_m, 'min_minor', min_m, 'entry_count', cnt); end if;
  select * into prof from billing.whitelabel_partner_profiles where partner_id = p_partner;
  if prof.partner_id is null then return jsonb_build_object('status', 'profile_missing', 'total_minor', total_m); end if;

  select jsonb_agg(jsonb_build_object(
      'entry_id', l.id, 'date', to_char(coalesce(l.approved_at, l.created_at) at time zone 'UTC', 'YYYY-MM-DD'),
      'kind', l.entry_type, 'plan', r.plan, 'interval', l.billing_interval, 'customer', 'K-' || upper(substr(l.referral_id::text, 1, 8)),
      'net_minor', l.net_minor, 'rate_bps', l.rate_bps, 'commission_minor', l.commission_minor,
      'provider', l.payment_provider, 'payment_ref', l.payment_ref, 'fx_asset', l.fx_asset, 'fx_rate_eur', l.fx_rate_eur, 'note', l.note
    ) order by coalesce(l.approved_at, l.created_at), l.id)
    into lines_json
    from billing.whitelabel_partner_ledger l join billing.whitelabel_partner_referrals r on r.id = l.referral_id
    where l.partner_id = p_partner and l.currency = cur and l.status = 'approved' and l.payout_id is null and l.statement_id is null
      and coalesce(l.approved_at, l.created_at) < end_ts and (p_include_test or l.is_test = false);

  num := billing.next_partner_document_number(case when p_include_test then 'GK-PT' else 'GK-P' end, split_part(p_period, '-', 1)::integer);
  insert into billing.whitelabel_partner_statements (id, statement_number, partner_id, period_month, currency, total_minor, entry_count, carryover_in_minor,
      partner_snapshot, lines, is_test, issued_by)
    values (sid, num, p_partner, p_period, cur, total_m, cnt, greatest(carry, 0),
      jsonb_build_object('partner_code', par.partner_code, 'display_name', par.display_name, 'kind', prof.kind, 'legal_name', prof.legal_name,
        'company_name', prof.company_name, 'street', prof.street, 'postal_code', prof.postal_code, 'city', prof.city, 'country', prof.country,
        'tax_id', prof.tax_id, 'vat_registered', prof.vat_registered, 'lang', prof.lang),
      lines_json, p_include_test, p_issued_by);
  update billing.whitelabel_partner_ledger set statement_id = sid
    where partner_id = p_partner and currency = cur and status = 'approved' and payout_id is null and statement_id is null
      and coalesce(approved_at, created_at) < end_ts and (p_include_test or is_test = false);
  insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
    values ('statement:' || sid::text, p_partner, 'statement_issued', jsonb_build_object('statement_number', num, 'currency', cur, 'total_minor', total_m, 'period_month', p_period))
    on conflict (event_key) do nothing;
  insert into billing.whitelabel_partner_audit_log (event_type, partner_id, actor_user_id, details)
    values ('statement_issued', p_partner, p_issued_by, jsonb_build_object('statement_id', sid, 'number', num, 'currency', cur, 'total_minor', total_m, 'entry_count', cnt));
  return jsonb_build_object('status', 'issued', 'statement_id', sid, 'statement_number', num, 'total_minor', total_m, 'entry_count', cnt);
end $$;
revoke execute on function billing.issue_partner_statement(uuid, text, text, boolean, uuid) from public, anon, authenticated;

-- 6) Abrechnung als bezahlt markieren (manuell oder per Stripe Connect). Erst hier werden die Buchungen "bezahlt".
create or replace function billing.mark_partner_statement_paid(
  p_statement uuid, p_method text, p_reference text, p_by uuid, p_transfer_id text default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare s billing.whitelabel_partner_statements%rowtype; pid uuid; ref_clean text := trim(p_reference);
begin
  if p_method not in ('manual', 'connect') then raise exception 'invalid_method'; end if;
  if length(ref_clean) < 3 then raise exception 'invalid_payment_reference'; end if;
  select * into s from billing.whitelabel_partner_statements where id = p_statement for update;
  if s.id is null then raise exception 'statement_not_found'; end if;
  if s.status <> 'issued' then raise exception 'statement_not_open'; end if;
  insert into billing.whitelabel_partner_payouts (partner_id, period_month, currency, total_minor, entry_count, status, payment_reference, note, recorded_by, is_test)
    values (s.partner_id, s.period_month, s.currency, s.total_minor, s.entry_count, 'paid', ref_clean, 'Abrechnung ' || s.statement_number, p_by, s.is_test)
    returning id into pid;
  update billing.whitelabel_partner_ledger set status = 'paid', payout_id = pid, paid_at = now() where statement_id = s.id and status = 'approved';
  update billing.whitelabel_partner_statements set status = 'paid', payout_method = p_method, payout_reference = ref_clean, payout_id = pid, paid_at = now(),
      payout_status = case when p_method = 'connect' then 'in_transit' else 'paid' end, stripe_transfer_id = coalesce(p_transfer_id, stripe_transfer_id)
    where id = s.id;
  insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
    values ('payout:' || s.id::text, s.partner_id, case when p_method = 'connect' then 'payout_in_transit' else 'payout_paid' end,
      jsonb_build_object('statement_number', s.statement_number, 'currency', s.currency, 'total_minor', s.total_minor))
    on conflict (event_key) do nothing;
  insert into billing.whitelabel_partner_audit_log (event_type, partner_id, actor_user_id, details)
    values ('statement_paid', s.partner_id, p_by, jsonb_build_object('statement_id', s.id, 'number', s.statement_number, 'method', p_method, 'reference', ref_clean, 'total_minor', s.total_minor));
  return pid;
end $$;
revoke execute on function billing.mark_partner_statement_paid(uuid, text, text, uuid, text) from public, anon, authenticated;

-- 7) Nachricht "Provision freigegeben": eine je Partner und Währung und Lauf.
create or replace function billing.queue_partner_approved_notices() returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer := 0; r record;
begin
  for r in
    select partner_id, currency, sum(commission_minor)::integer as total, count(*)::integer as cnt, max(id::text) as last_id
      from billing.whitelabel_partner_ledger
      where status = 'approved' and approved_notified_at is null and is_test = false and commission_minor > 0
      group by partner_id, currency
  loop
    insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
      values ('approved:' || r.partner_id::text || ':' || r.currency || ':' || r.last_id, r.partner_id, 'commission_approved',
        jsonb_build_object('currency', r.currency, 'total_minor', r.total, 'count', r.cnt))
      on conflict (event_key) do nothing;
    update billing.whitelabel_partner_ledger set approved_notified_at = now()
      where partner_id = r.partner_id and currency = r.currency and status = 'approved' and approved_notified_at is null and is_test = false and commission_minor > 0;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function billing.queue_partner_approved_notices() from public, anon, authenticated;

-- 8) Automatische Monatsabrechnung (nur Live-Daten, nur wenn der Schalter an ist).
create or replace function billing.run_scheduled_partner_statements() returns integer
language plpgsql security definer set search_path = '' as $$
declare cfg record; per text := to_char((now() at time zone 'UTC')::date - interval '1 month', 'YYYY-MM'); r record; n integer := 0; res jsonb;
begin
  select pilot_enabled, auto_statements into cfg from billing.whitelabel_partner_config where id = 'default';
  if not coalesce(cfg.pilot_enabled, false) or not coalesce(cfg.auto_statements, false) then return 0; end if;
  for r in select distinct partner_id, currency from billing.whitelabel_partner_ledger where status = 'approved' and payout_id is null and statement_id is null and is_test = false
  loop
    res := billing.issue_partner_statement(r.partner_id, per, r.currency, false, null);
    if res ->> 'status' = 'issued' then n := n + 1; end if;
  end loop;
  perform billing.queue_partner_approved_notices();
  return n;
end $$;
revoke all on function billing.run_scheduled_partner_statements() from public, anon, authenticated;

do $$
declare v_job_id bigint;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    for v_job_id in select jobid from cron.job where jobname in ('whitelabel_partner_monthly_statements', 'whitelabel_partner_notices') loop
      perform cron.unschedule(v_job_id);
    end loop;
    perform cron.schedule('whitelabel_partner_notices', '25 3 * * *', 'select billing.queue_partner_approved_notices();');
    perform cron.schedule('whitelabel_partner_monthly_statements', '0 4 2 * *', 'select billing.run_scheduled_partner_statements();');
  end if;
end $$;

commit;
