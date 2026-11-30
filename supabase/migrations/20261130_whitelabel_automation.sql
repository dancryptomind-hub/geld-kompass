-- Vollautomatische White-Label-Lizenzen. Additiv und rückrollbar: bestehende Plus-/PDF-Tabellen bleiben unverändert.
-- Rollback vor einem produktiven Start: Funktionen/Trigger/Tabellen dieses Skripts in umgekehrter Reihenfolge entfernen.
begin;

create table if not exists billing.whitelabel_licenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  plan text not null check (plan in ('professional','business')),
  provider text not null check (provider in ('stripe','wise')),
  provider_reference text not null,
  status text not null check (status in ('pending','active','past_due','suspended','cancelled')),
  currency text not null check (currency in ('EUR','GBP','CHF','USD','CAD')),
  lang text not null default 'de' check(lang in ('de','en')),
  domain_limit integer not null check ((plan='professional' and domain_limit=3) or (plan='business' and domain_limit=10)),
  current_period_end timestamptz,
  grace_until timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_reference)
);
create index if not exists whitelabel_licenses_user_status_idx on billing.whitelabel_licenses(user_id,status);
alter table billing.whitelabel_licenses enable row level security;
revoke all on billing.whitelabel_licenses from public,anon,authenticated;
grant select on billing.whitelabel_licenses to authenticated;
drop policy if exists "whitelabel_licenses_own_read" on billing.whitelabel_licenses;
create policy "whitelabel_licenses_own_read" on billing.whitelabel_licenses for select to authenticated using(auth.uid()=user_id);

create table if not exists billing.whitelabel_domains (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references billing.whitelabel_licenses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  hostname text not null,
  status text not null default 'active' check(status in ('pending','active','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(hostname),
  unique(license_id,hostname)
);
create index if not exists whitelabel_domains_license_idx on billing.whitelabel_domains(license_id,status);
alter table billing.whitelabel_domains enable row level security;
revoke all on billing.whitelabel_domains from public,anon,authenticated;
grant select on billing.whitelabel_domains to authenticated;
drop policy if exists "whitelabel_domains_own_read" on billing.whitelabel_domains;
create policy "whitelabel_domains_own_read" on billing.whitelabel_domains for select to authenticated using(auth.uid()=user_id);

create table if not exists billing.whitelabel_checkouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  provider text not null check(provider in ('stripe','wise')),
  plan text not null check(plan in ('professional','business')),
  currency text not null check(currency in ('EUR','GBP','CHF','USD','CAD')),
  amount_cents integer not null check(amount_cents>0),
  regular_amount_cents integer not null check(regular_amount_cents>0),
  domain_limit integer not null check(domain_limit in (3,10)),
  offer_id text,
  state text not null default 'reserved' check(state in ('reserved','pending','complete','expired','failed')),
  checkout_session_id text unique,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists whitelabel_checkouts_user_state_idx on billing.whitelabel_checkouts(user_id,state);
alter table billing.whitelabel_checkouts enable row level security;
revoke all on billing.whitelabel_checkouts from public,anon,authenticated;
grant select on billing.whitelabel_checkouts to authenticated;
drop policy if exists "whitelabel_checkouts_own_read" on billing.whitelabel_checkouts;
create policy "whitelabel_checkouts_own_read" on billing.whitelabel_checkouts for select to authenticated using(auth.uid()=user_id);

create table if not exists billing.whitelabel_email_outbox (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  user_id uuid not null references auth.users(id) on delete restrict,
  license_id uuid not null references billing.whitelabel_licenses(id) on delete cascade,
  template text not null check(template in ('license_active','payment_failed','license_cancelled','wise_payment_confirmed','wise_renewal_due')),
  lang text not null default 'de' check(lang in ('de','en')),
  state text not null default 'pending' check(state in ('pending','sending','sent','failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists whitelabel_email_pending_idx on billing.whitelabel_email_outbox(state,next_attempt_at);
alter table billing.whitelabel_email_outbox enable row level security;
revoke all on billing.whitelabel_email_outbox from public,anon,authenticated;

alter table billing.wise_payments add column if not exists whitelabel_checkout_id uuid references billing.whitelabel_checkouts(id) on delete set null;
alter table billing.wise_payments add column if not exists interval text check(interval in ('month','year'));
alter table billing.wise_payments add column if not exists license_id uuid references billing.whitelabel_licenses(id) on delete set null;
create table if not exists billing.wise_whitelabel_events(
 transfer_id text primary key,
 payment_id uuid not null references billing.wise_payments(id) on delete restrict,
 amount_cents integer not null,
 created_at timestamptz not null default now()
);
alter table billing.wise_whitelabel_events enable row level security;
revoke all on billing.wise_whitelabel_events from public,anon,authenticated;

create or replace function billing.whitelabel_domain_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare owner uuid; allowed integer; used integer;
begin
 new.hostname=lower(trim(trailing '.' from new.hostname));
 if new.hostname !~ '^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$' then raise exception 'invalid_domain'; end if;
 select user_id,domain_limit into owner,allowed from billing.whitelabel_licenses
 where id=new.license_id and ((status='active' and (current_period_end is null or current_period_end>now())) or (status='past_due' and grace_until>now())) for update;
 if owner is null or owner<>new.user_id then raise exception 'license_not_active'; end if;
 select count(*) into used from billing.whitelabel_domains where license_id=new.license_id and status in('pending','active') and id<>coalesce(new.id,'00000000-0000-0000-0000-000000000000'::uuid);
 if used>=allowed then raise exception 'domain_limit_reached'; end if;
 new.updated_at=now();return new;
end $$;
drop trigger if exists whitelabel_domain_guard on billing.whitelabel_domains;
create trigger whitelabel_domain_guard before insert or update of hostname,license_id,user_id,status on billing.whitelabel_domains for each row execute function billing.whitelabel_domain_guard();

create or replace function billing.sync_whitelabel_stripe(
 p_user uuid,p_subscription text,p_plan text,p_status text,p_currency text,p_domain_limit integer,p_period_end timestamptz,p_cancel boolean,p_lang text default 'de'
) returns uuid language plpgsql security invoker set search_path='' as $$
declare lid uuid; previous text; existing_grace timestamptz;
begin
 if p_plan not in('professional','business') or p_status not in('pending','active','past_due','suspended','cancelled') then raise exception 'invalid_whitelabel_subscription'; end if;
 select status,grace_until into previous,existing_grace from billing.whitelabel_licenses where provider='stripe' and provider_reference=p_subscription for update;
 insert into billing.whitelabel_licenses(user_id,plan,provider,provider_reference,status,currency,lang,domain_limit,current_period_end,grace_until,cancel_at_period_end)
 values(p_user,p_plan,'stripe',p_subscription,p_status,upper(p_currency),case when p_lang='en' then 'en' else 'de' end,p_domain_limit,p_period_end,case when p_status='past_due' then coalesce(existing_grace,now()+interval '24 hours') else null end,p_cancel)
 on conflict(provider,provider_reference) do update set user_id=excluded.user_id,plan=excluded.plan,status=excluded.status,currency=excluded.currency,lang=excluded.lang,domain_limit=excluded.domain_limit,current_period_end=excluded.current_period_end,grace_until=case when excluded.status='past_due' then coalesce(billing.whitelabel_licenses.grace_until,excluded.grace_until) else null end,cancel_at_period_end=excluded.cancel_at_period_end,updated_at=now()
 returning id into lid;
 if previous is distinct from p_status and p_status in('active','past_due','suspended','cancelled') then
  insert into billing.whitelabel_email_outbox(event_key,user_id,license_id,template,lang)
  values('stripe:'||p_subscription||':'||p_status||':'||coalesce(extract(epoch from p_period_end)::bigint::text,'none'),p_user,lid,case when p_status='active' then 'license_active' when p_status='past_due' then 'payment_failed' else 'license_cancelled' end,case when p_lang='en' then 'en' else 'de' end)
  on conflict(event_key) do nothing;
 end if;
 return lid;
end $$;
revoke execute on function billing.sync_whitelabel_stripe(uuid,text,text,text,text,integer,timestamptz,boolean,text) from public,anon,authenticated;

create or replace function billing.fulfill_whitelabel_wise(p_payment uuid,p_transfer text,p_amount integer,p_lang text default 'de') returns uuid
language plpgsql security invoker set search_path='' as $$
declare pay billing.wise_payments%rowtype; co billing.whitelabel_checkouts%rowtype; lid uuid; until_at timestamptz;
begin
 if p_transfer is null or p_transfer='' then raise exception 'missing_transfer'; end if;
 select * into pay from billing.wise_payments where id=p_payment for update;
 if pay.id is null or pay.status not in('pending','paid') or pay.amount_cents<>p_amount or pay.whitelabel_checkout_id is null then raise exception 'invalid_wise_payment'; end if;
 select * into co from billing.whitelabel_checkouts where id=pay.whitelabel_checkout_id for update;
 if co.id is null then raise exception 'invalid_whitelabel_checkout'; end if;
 perform pg_advisory_xact_lock(hashtextextended(co.user_id::text,0));
 insert into billing.wise_whitelabel_events(transfer_id,payment_id,amount_cents) values(p_transfer,pay.id,p_amount) on conflict(transfer_id) do nothing;
 if not found then return pay.license_id; end if;
 until_at=now()+case when pay.interval='year' then interval '1 year' else interval '1 month' end;
 select id into lid from billing.whitelabel_licenses where user_id=co.user_id and provider='wise' for update;
 if lid is null then
  insert into billing.whitelabel_licenses(user_id,plan,provider,provider_reference,status,currency,lang,domain_limit,current_period_end,cancel_at_period_end)
  values(co.user_id,co.plan,'wise',pay.reference,'active','EUR',case when p_lang='en' then 'en' else 'de' end,co.domain_limit,until_at,true) returning id into lid;
 else
  update billing.whitelabel_licenses set plan=co.plan,provider_reference=pay.reference,status='active',currency='EUR',lang=case when p_lang='en' then 'en' else 'de' end,domain_limit=co.domain_limit,
   current_period_end=greatest(coalesce(current_period_end,now()),now())+case when pay.interval='year' then interval '1 year' else interval '1 month' end,
   grace_until=null,cancel_at_period_end=true,updated_at=now() where id=lid;
 end if;
 update billing.wise_payments set status='paid',wise_transfer_id=coalesce(wise_transfer_id,p_transfer),paid_at=coalesce(paid_at,now()),license_id=lid where id=pay.id;
 update billing.whitelabel_checkouts set state='complete',provider_reference=pay.reference,updated_at=now() where id=co.id;
 insert into billing.whitelabel_email_outbox(event_key,user_id,license_id,template,lang) values('wise:'||p_transfer,co.user_id,lid,'wise_payment_confirmed',case when p_lang='en' then 'en' else 'de' end) on conflict(event_key) do nothing;
 return lid;
end $$;
revoke execute on function billing.fulfill_whitelabel_wise(uuid,text,integer,text) from public,anon,authenticated;

create or replace function billing.claim_whitelabel_emails(p_limit integer default 10)
returns table(id uuid,event_key text,user_id uuid,license_id uuid,template text,lang text,attempts integer)
language plpgsql security invoker set search_path='' as $$
begin
 return query
 with picked as (
  select o.id from billing.whitelabel_email_outbox o
  where o.attempts<5 and o.next_attempt_at<=now()
    and (o.state in('pending','failed') or (o.state='sending' and o.claimed_at<now()-interval '15 minutes'))
  order by o.created_at for update skip locked limit greatest(1,least(p_limit,25))
 ), claimed as (
  update billing.whitelabel_email_outbox o set state='sending',attempts=o.attempts+1,claimed_at=now(),last_error=null
  from picked where o.id=picked.id
  returning o.id,o.event_key,o.user_id,o.license_id,o.template,o.lang,o.attempts
 ) select * from claimed;
end $$;
revoke execute on function billing.claim_whitelabel_emails(integer) from public,anon,authenticated;

create or replace function billing.finish_whitelabel_email(p_id uuid,p_sent boolean,p_error text default null)
returns void language plpgsql security invoker set search_path='' as $$
begin
 update billing.whitelabel_email_outbox set
  state=case when p_sent then 'sent' else 'failed' end,
  sent_at=case when p_sent then now() else sent_at end,
  claimed_at=null,
  last_error=case when p_sent then null else left(coalesce(p_error,'send_failed'),500) end,
  next_attempt_at=case when p_sent then next_attempt_at else now()+make_interval(secs=>least(3600,30*(2^greatest(attempts-1,0)))) end
 where id=p_id and state='sending';
end $$;
revoke execute on function billing.finish_whitelabel_email(uuid,boolean,text) from public,anon,authenticated;

create or replace function billing.reconcile_whitelabel_licenses()
returns table(user_id uuid)
language plpgsql security invoker set search_path='' as $$
begin
 return query
 with wise_due as (
  update billing.whitelabel_licenses l
  set status='past_due',grace_until=now()+interval '24 hours',updated_at=now()
  where l.provider='wise' and l.status='active' and l.current_period_end<=now()
  returning l.id,l.user_id,l.lang,l.current_period_end
 ), wise_mail as (
  insert into billing.whitelabel_email_outbox(event_key,user_id,license_id,template,lang)
  select 'wise:'||d.id||':renewal_due:'||extract(epoch from d.current_period_end)::bigint,d.user_id,d.id,'wise_renewal_due',d.lang
  from wise_due d on conflict(event_key) do nothing
 ), suspended as (
  update billing.whitelabel_licenses l
  set status='suspended',updated_at=now()
  where l.status='past_due' and l.grace_until<=now()
  returning l.id,l.user_id,l.lang,l.provider,l.grace_until
 ), suspended_mail as (
  insert into billing.whitelabel_email_outbox(event_key,user_id,license_id,template,lang)
  select s.provider||':'||s.id||':suspended:'||extract(epoch from s.grace_until)::bigint,s.user_id,s.id,'license_cancelled',s.lang
  from suspended s on conflict(event_key) do nothing
 ), expired_checkouts as (
  update billing.whitelabel_checkouts c set state='expired',updated_at=now()
  where c.state in('reserved','pending') and c.created_at<=now()-interval '2 days'
  returning c.user_id
 ), changed as (
  select d.user_id from wise_due d
  union
  select s.user_id from suspended s
 )
 select c.user_id from changed c;
end $$;
revoke execute on function billing.reconcile_whitelabel_licenses() from public,anon,authenticated;

commit;
