-- Einladungsbasierter B2B-White-Label-Partnerpilot (ausschließlich für eigene White-Label-Lizenzen).
-- Additiv & rückrollbar: bestehende Plus-, Arbeitsbuch-, Report-, Stripe-, Wise- und Krypto-Tabellen bleiben unberührt.
-- Standardmäßig hinter Feature-Flag deaktiviert; keine automatischen Auszahlungen, keine Sub-Affiliates.
begin;

-- Optionale Referenzspalte am bestehenden White-Label-Checkout (nullable, ohne Auswirkung auf bestehende Checkouts).
alter table billing.whitelabel_checkouts add column if not exists partner_code text;

-- 1) Zentrale, konfigurierbare Staffel- und Piloteinstellungen (Singleton).
create table if not exists billing.whitelabel_partner_config (
  id text primary key check (id = 'default'),
  pilot_enabled boolean not null default false,
  tiers jsonb not null,
  partner_referral_unlock jsonb not null default '{"enabled":true,"unlockRateBps":2000,"minRecruitedQualifiedPartners":1,"recruitedPartnerMinConfirmedCustomers":5}'::jsonb,
  review_hold_days integer not null default 30 check (review_hold_days >= 1 and review_hold_days <= 180),
  max_paid_months integer not null default 3 check (max_paid_months >= 1 and max_paid_months <= 24),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table billing.whitelabel_partner_config enable row level security;
revoke all on billing.whitelabel_partner_config from public, anon, authenticated;

insert into billing.whitelabel_partner_config (id, pilot_enabled, tiers, partner_referral_unlock, review_hold_days, max_paid_months)
values (
  'default',
  false,
  '[
    {"id":"tier_1","minCustomers":1,"maxCustomers":4,"rateBps":1000,"percent":10},
    {"id":"tier_2","minCustomers":5,"maxCustomers":9,"rateBps":1200,"percent":12},
    {"id":"tier_3","minCustomers":10,"maxCustomers":19,"rateBps":1500,"percent":15},
    {"id":"tier_4","minCustomers":20,"maxCustomers":39,"rateBps":1800,"percent":18},
    {"id":"tier_5","minCustomers":40,"maxCustomers":null,"rateBps":2000,"percent":20}
  ]'::jsonb,
  '{"enabled":true,"unlockRateBps":2000,"minRecruitedQualifiedPartners":1,"recruitedPartnerMinConfirmedCustomers":5}'::jsonb,
  30,
  3
)
on conflict (id) do nothing;

-- 2) Eingeladene B2B-Partner (strikte 1:1-Bindung an ein bestätigtes Konto; Option B: optionale Zuordnung eines werbenden Partners ausschließlich zur 20-%-Stufenfreischaltung für eigene neue Abschlüsse, keine Sub-Affiliate-Provision).
create table if not exists billing.whitelabel_partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  partner_code text not null unique check (partner_code ~ '^[a-z0-9][a-z0-9_-]{2,31}$'),
  display_name text not null check (length(trim(display_name)) between 2 and 120),
  contact_email text not null check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status text not null default 'invited' check (status in ('invited', 'active', 'paused', 'revoked')),
  confirmed_customers_count integer not null default 0 check (confirmed_customers_count >= 0),
  referred_by_partner_id uuid references billing.whitelabel_partners(id) on delete set null,
  terms_accepted_at timestamptz,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (referred_by_partner_id is null or referred_by_partner_id <> id)
);
create index if not exists whitelabel_partners_status_idx on billing.whitelabel_partners(status);
create index if not exists whitelabel_partners_referred_by_idx on billing.whitelabel_partners(referred_by_partner_id) where referred_by_partner_id is not null;
alter table billing.whitelabel_partners enable row level security;
revoke all on billing.whitelabel_partners from public, anon, authenticated;

-- 3) Empfehlungen je eindeutiger zahlender Firma (genau eine gültige Empfehlung pro Firma, keine stillen Überschreibungen).
create table if not exists billing.whitelabel_partner_referrals (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references billing.whitelabel_partners(id) on delete restrict,
  partner_code text not null,
  company_key text not null unique,
  stripe_customer_id text not null unique,
  stripe_subscription_id text not null unique,
  checkout_session_id text,
  customer_user_id uuid references auth.users(id) on delete set null,
  customer_email_hash text not null,
  company_label text,
  plan text not null check (plan in ('professional', 'business')),
  currency text not null check (currency in ('EUR', 'GBP', 'CHF', 'USD', 'CAD')),
  is_test boolean not null default false,
  -- Getrennte Bestätigung von Zahlung und Lizenzfreischaltung:
  license_id uuid references billing.whitelabel_licenses(id) on delete set null,
  license_confirmed boolean not null default false,
  license_confirmed_at timestamptz,
  payment_confirmed boolean not null default false,
  first_paid_at timestamptz,
  review_eligible_at timestamptz,
  -- Qualifikation & festgeschriebene Staffel (nie rückwirkend auf frühere Abschlüsse):
  status text not null default 'pending_review' check (status in (
    'pending_review',
    'confirmed',
    'disqualified_refund',
    'disqualified_dispute',
    'disqualified_self_referral',
    'disqualified_existing_customer',
    'disqualified_test'
  )),
  confirmed_customer_rank integer check (confirmed_customer_rank is null or confirmed_customer_rank >= 1),
  locked_rate_bps integer check (locked_rate_bps is null or (locked_rate_bps > 0 and locked_rate_bps <= 5000)),
  confirmed_at timestamptz,
  paid_months_counted integer not null default 0 check (paid_months_counted >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists whitelabel_partner_referrals_rank_uniq
  on billing.whitelabel_partner_referrals(partner_id, confirmed_customer_rank)
  where confirmed_customer_rank is not null;
create index if not exists whitelabel_partner_referrals_partner_status_idx
  on billing.whitelabel_partner_referrals(partner_id, status, review_eligible_at);
create index if not exists whitelabel_partner_referrals_customer_user_idx
  on billing.whitelabel_partner_referrals(customer_user_id)
  where customer_user_id is not null;
alter table billing.whitelabel_partner_referrals enable row level security;
revoke all on billing.whitelabel_partner_referrals from public, anon, authenticated;

-- 4) Manuelle monatliche Auszahlungen (ausschließlich manuell durch Admin erfasst, getrennt nach Währung).
create table if not exists billing.whitelabel_partner_payouts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references billing.whitelabel_partners(id) on delete restrict,
  period_month text not null check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  currency text not null check (currency in ('EUR', 'GBP', 'CHF', 'USD', 'CAD')),
  total_minor integer not null check (total_minor > 0),
  entry_count integer not null check (entry_count > 0),
  status text not null default 'paid' check (status in ('recorded', 'paid')),
  payment_reference text not null check (length(trim(payment_reference)) between 3 and 140),
  note text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  is_test boolean not null default false,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (partner_id, period_month, currency, payment_reference)
);
create index if not exists whitelabel_partner_payouts_partner_idx
  on billing.whitelabel_partner_payouts(partner_id, currency, paid_at desc);
alter table billing.whitelabel_partner_payouts enable row level security;
revoke all on billing.whitelabel_partner_payouts from public, anon, authenticated;

-- 5) Unveränderliches Provisionsbuch (Append-only Ledger in kleinsten Währungseinheiten, getrennt nach Währung).
-- Genau eine Buchung pro Rechnung/Ereignis über idempotency_key; Teil-/Vollerstattungen & Chargebacks als eigene Korrekturbuchung.
create table if not exists billing.whitelabel_partner_ledger (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references billing.whitelabel_partners(id) on delete restrict,
  referral_id uuid not null references billing.whitelabel_partner_referrals(id) on delete restrict,
  entry_type text not null check (entry_type in ('invoice_commission', 'refund_adjustment', 'chargeback_adjustment')),
  idempotency_key text not null unique,
  stripe_event_id text not null,
  stripe_invoice_id text,
  stripe_charge_id text,
  stripe_refund_id text,
  stripe_dispute_id text,
  billing_month_index integer check (billing_month_index is null or (billing_month_index >= 1 and billing_month_index <= 3)),
  currency text not null check (currency in ('EUR', 'GBP', 'CHF', 'USD', 'CAD')),
  gross_minor integer not null,
  tax_minor integer not null default 0,
  net_minor integer not null,
  rate_bps integer not null check (rate_bps > 0 and rate_bps <= 5000),
  commission_minor integer not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'reversed')),
  source_entry_id uuid references billing.whitelabel_partner_ledger(id) on delete restrict,
  payout_id uuid references billing.whitelabel_partner_payouts(id) on delete restrict,
  is_test boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  paid_at timestamptz,
  check (
    (entry_type = 'invoice_commission' and commission_minor > 0 and billing_month_index between 1 and 3)
    or (entry_type in ('refund_adjustment', 'chargeback_adjustment') and commission_minor < 0 and source_entry_id is not null)
  )
);
create unique index if not exists whitelabel_partner_ledger_invoice_once
  on billing.whitelabel_partner_ledger(stripe_invoice_id)
  where entry_type = 'invoice_commission' and stripe_invoice_id is not null;
create index if not exists whitelabel_partner_ledger_partner_cur_idx
  on billing.whitelabel_partner_ledger(partner_id, currency, status, created_at desc);
create index if not exists whitelabel_partner_ledger_referral_idx
  on billing.whitelabel_partner_ledger(referral_id, created_at);
alter table billing.whitelabel_partner_ledger enable row level security;
revoke all on billing.whitelabel_partner_ledger from public, anon, authenticated;

-- 6) Prüfprotokoll für Ablehnungen (Selbstempfehlung, Bestandskunde, konkurrierende Empfehlung, Monatsgrenze) & Admin-Aktionen.
create table if not exists billing.whitelabel_partner_audit_log (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  partner_id uuid references billing.whitelabel_partners(id) on delete set null,
  referral_id uuid references billing.whitelabel_partner_referrals(id) on delete set null,
  stripe_event_id text,
  actor_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists whitelabel_partner_audit_created_idx
  on billing.whitelabel_partner_audit_log(created_at desc);
alter table billing.whitelabel_partner_audit_log enable row level security;
revoke all on billing.whitelabel_partner_audit_log from public, anon, authenticated;

-- Hilfsfunktion: Staffel-Basispunkte aus konfigurierbarer Tabelle für Rang N ermitteln.
create or replace function billing.partner_tier_rate_bps(p_rank integer)
returns integer language plpgsql stable security invoker set search_path = '' as $$
declare
  cfg jsonb;
  tier jsonb;
  min_c integer;
  max_c integer;
begin
  if p_rank is null or p_rank < 1 then raise exception 'invalid_customer_rank'; end if;
  select tiers into cfg from billing.whitelabel_partner_config where id = 'default';
  if cfg is null then raise exception 'partner_config_missing'; end if;
  for tier in select * from jsonb_array_elements(cfg) loop
    min_c := (tier ->> 'minCustomers')::integer;
    max_c := case when (tier ->> 'maxCustomers') is null then null else (tier ->> 'maxCustomers')::integer end;
    if p_rank >= min_c and (max_c is null or p_rank <= max_c) then
      return (tier ->> 'rateBps')::integer;
    end if;
  end loop;
  raise exception 'partner_tier_not_found';
end $$;
revoke execute on function billing.partner_tier_rate_bps(integer) from public, anon, authenticated;

-- Hilfsfunktion (Option B): Effektiver Satz für einen NEUEN Abschluss von p_partner_id.
-- Kombiniert eigene Kundenstaffel mit optionaler 20-%-Freischaltung über qualifizierte geworbene Partner (nie rückwirkend, keine Sub-Affiliate-Provision).
create or replace function billing.partner_effective_rate_bps(p_partner_id uuid, p_rank integer)
returns integer language plpgsql stable security invoker set search_path = '' as $$
declare
  base_bps integer;
  unlock_cfg jsonb;
  min_partners integer;
  min_child_customers integer;
  unlock_bps integer;
  qualified_children integer := 0;
begin
  base_bps := billing.partner_tier_rate_bps(p_rank);
  select partner_referral_unlock into unlock_cfg from billing.whitelabel_partner_config where id = 'default';
  if unlock_cfg is null or coalesce((unlock_cfg ->> 'enabled')::boolean, false) = false then
    return base_bps;
  end if;
  min_partners := greatest(1, coalesce((unlock_cfg ->> 'minRecruitedQualifiedPartners')::integer, 1));
  min_child_customers := greatest(1, coalesce((unlock_cfg ->> 'recruitedPartnerMinConfirmedCustomers')::integer, 5));
  unlock_bps := coalesce((unlock_cfg ->> 'unlockRateBps')::integer, 2000);
  if unlock_bps <= base_bps then
    return base_bps;
  end if;
  select count(*)::integer into qualified_children
    from billing.whitelabel_partners child
    where child.referred_by_partner_id = p_partner_id
      and child.status = 'active'
      and child.confirmed_customers_count >= min_child_customers;
  if qualified_children >= min_partners then
    return unlock_bps;
  end if;
  return base_bps;
end $$;
revoke execute on function billing.partner_effective_rate_bps(uuid, integer) from public, anon, authenticated;

-- Atomare Bestätigung fälliger 30-Tage-Prüffristen:
-- Bestätigt nur eindeutige zahlende Firmen mit bestätigter Zahlung UND bestätigter Lizenz, ohne vollständige Erstattung/Streitfall.
-- Schreibt Rang und Staffelsatz dauerhaft auf diesem Abschluss fest (nie rückwirkend auf frühere Abschlüsse).
create or replace function billing.confirm_due_partner_referrals(
  p_now timestamptz default now(),
  p_include_test boolean default false
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  rec record;
  next_rank integer;
  locked_bps integer;
  confirmed_n integer := 0;
begin
  for rec in
    select r.id, r.partner_id
    from billing.whitelabel_partner_referrals r
    where r.status = 'pending_review'
      and r.payment_confirmed = true
      and r.license_confirmed = true
      and r.review_eligible_at is not null
      and r.review_eligible_at <= p_now
      and (p_include_test or r.is_test = false)
    order by r.first_paid_at asc, r.created_at asc
    for update of r
  loop
    update billing.whitelabel_partners
      set confirmed_customers_count = confirmed_customers_count + 1,
          updated_at = p_now
      where id = rec.partner_id
      returning confirmed_customers_count into next_rank;

    locked_bps := billing.partner_effective_rate_bps(rec.partner_id, next_rank);

    update billing.whitelabel_partner_referrals
      set status = 'confirmed',
          confirmed_customer_rank = next_rank,
          locked_rate_bps = locked_bps,
          confirmed_at = p_now,
          updated_at = p_now
      where id = rec.id;

    -- Vorgemerkte Buchungen DIESES Abschlusses mit dem festgeschriebenen Satz freigeben (gerundet in kleinsten Einheiten).
    update billing.whitelabel_partner_ledger
      set rate_bps = locked_bps,
          commission_minor = case
            when entry_type = 'invoice_commission' then ((net_minor * locked_bps) + 5000) / 10000
            else -(((abs(net_minor) * locked_bps) + 5000) / 10000)
          end,
          status = 'approved',
          approved_at = p_now
      where referral_id = rec.id
        and status = 'pending';

    insert into billing.whitelabel_partner_audit_log (event_type, partner_id, referral_id, details)
    values ('referral_confirmed', rec.partner_id, rec.id, jsonb_build_object('rank', next_rank, 'locked_rate_bps', locked_bps));

    confirmed_n := confirmed_n + 1;
  end loop;
  return confirmed_n;
end $$;
revoke execute on function billing.confirm_due_partner_referrals(timestamptz, boolean) from public, anon, authenticated;

-- Atomare Erfassung einer manuellen monatlichen Auszahlung (streng pro Partner und Währung).
create or replace function billing.record_partner_manual_payout(
  p_partner_id uuid,
  p_period_month text,
  p_currency text,
  p_payment_reference text,
  p_note text,
  p_recorded_by uuid,
  p_include_test boolean default false
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  cur text := upper(trim(p_currency));
  ref_clean text := trim(p_payment_reference);
  total_m integer;
  cnt integer;
  pid uuid;
begin
  if p_period_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'invalid_period_month'; end if;
  if cur not in ('EUR', 'GBP', 'CHF', 'USD', 'CAD') then raise exception 'invalid_currency'; end if;
  if length(ref_clean) < 3 then raise exception 'invalid_payment_reference'; end if;

  perform 1 from billing.whitelabel_partners where id = p_partner_id for update;
  if not found then raise exception 'partner_not_found'; end if;

  select coalesce(sum(commission_minor), 0)::integer, count(*)::integer
    into total_m, cnt
    from billing.whitelabel_partner_ledger
    where partner_id = p_partner_id
      and currency = cur
      and status = 'approved'
      and payout_id is null
      and (p_include_test or is_test = false);

  if cnt <= 0 or total_m <= 0 then
    raise exception 'no_approved_balance_to_payout';
  end if;

  insert into billing.whitelabel_partner_payouts (
    partner_id, period_month, currency, total_minor, entry_count, status, payment_reference, note, recorded_by, is_test
  ) values (
    p_partner_id, p_period_month, cur, total_m, cnt, 'paid', ref_clean, nullif(trim(coalesce(p_note, '')), ''), p_recorded_by, p_include_test
  ) returning id into pid;

  update billing.whitelabel_partner_ledger
    set status = 'paid',
        payout_id = pid,
        paid_at = now()
    where partner_id = p_partner_id
      and currency = cur
      and status = 'approved'
      and payout_id is null
      and (p_include_test or is_test = false);

  insert into billing.whitelabel_partner_audit_log (event_type, partner_id, actor_user_id, details)
  values (
    'manual_payout_recorded',
    p_partner_id,
    p_recorded_by,
    jsonb_build_object('payout_id', pid, 'period_month', p_period_month, 'currency', cur, 'total_minor', total_m, 'entry_count', cnt, 'payment_reference', ref_clean)
  );

  return pid;
end $$;
revoke execute on function billing.record_partner_manual_payout(uuid, text, text, text, text, uuid, boolean) from public, anon, authenticated;

commit;
