-- Krypto-Zahlung an eigene Wallets (BTC, USDT, USDC). Kein Anbieter dazwischen.
-- Jede Bestellung bekommt einen eindeutigen Betrag (kleiner Aufschlag in den letzten Stellen); die Prüfung liest die Blockchain
-- und schaltet erst frei, wenn genau dieser Betrag an unsere Adresse bestätigt eingegangen ist.
-- Additiv: Stripe- und Wise-Tabellen bleiben unverändert, nur die Anbieter-Listen erlauben zusätzlich 'crypto'.
begin;

create table if not exists billing.crypto_payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  email text,
  item text not null,
  amount_cents integer not null check (amount_cents > 0),
  asset text not null check (asset in ('BTC','USDT','USDC')),
  network text not null check (network in ('bitcoin','ethereum','bsc','solana','optimism','base')),
  address text not null,
  amount_units numeric(78,0) not null check (amount_units > 0),
  decimals integer not null check (decimals between 0 and 18),
  amount_text text not null,
  rate_eur numeric not null check (rate_eur > 0),
  scan_from bigint,
  status text not null default 'pending' check (status in ('pending','detected','paid','expired')),
  tx_key text unique,
  lang text not null default 'de' check (lang in ('de','en')),
  plan text check (plan in ('professional','business')),
  interval text check (interval in ('month','year')),
  whitelabel_checkout_id uuid references billing.whitelabel_checkouts(id),
  license_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  checked_at timestamptz,
  paid_at timestamptz,
  constraint crypto_payments_owner_check check (user_id is not null or email is not null)
);

-- Ein Betrag darf je Netz und Münze nur einmal offen sein: daran erkennen wir die Bestellung.
create unique index if not exists crypto_payments_open_amount_idx
  on billing.crypto_payments (network, asset, amount_units) where status in ('pending','detected');
create index if not exists crypto_payments_open_idx on billing.crypto_payments (network, status) where status in ('pending','detected');
create index if not exists crypto_payments_user_idx on billing.crypto_payments (user_id, status);

alter table billing.crypto_payments enable row level security;
drop policy if exists "crypto_payments_own_read" on billing.crypto_payments;
create policy "crypto_payments_own_read" on billing.crypto_payments for select to authenticated using (auth.uid() = user_id);

-- White-Label über Krypto: vorausbezahlt wie Wise (kein Abo), Erinnerung vor Ablauf.
alter table billing.whitelabel_licenses drop constraint if exists whitelabel_licenses_provider_check;
alter table billing.whitelabel_licenses add constraint whitelabel_licenses_provider_check check (provider in ('stripe','wise','crypto'));
alter table billing.whitelabel_checkouts drop constraint if exists whitelabel_checkouts_provider_check;
alter table billing.whitelabel_checkouts add constraint whitelabel_checkouts_provider_check check (provider in ('stripe','wise','crypto'));
alter table billing.whitelabel_email_outbox drop constraint if exists whitelabel_email_outbox_template_check;
alter table billing.whitelabel_email_outbox add constraint whitelabel_email_outbox_template_check
  check (template in ('license_active','payment_failed','license_cancelled','wise_payment_confirmed','wise_renewal_due','crypto_payment_confirmed','crypto_renewal_due'));

-- Freischaltung: genau einmal je Zahlung, nur bei exakt dem erwarteten Betrag.
create or replace function billing.fulfill_crypto_payment(p_payment uuid, p_tx text, p_units numeric)
returns table(user_id uuid, kind text)
language plpgsql security invoker set search_path='' as $$
declare pay billing.crypto_payments%rowtype; co billing.whitelabel_checkouts%rowtype; lid uuid; product text; base timestamptz; span interval;
begin
 if p_tx is null or p_tx='' then raise exception 'missing_tx'; end if;
 select * into pay from billing.crypto_payments where id=p_payment for update;
 if pay.id is null then raise exception 'unknown_crypto_payment'; end if;
 if pay.status='paid' then return query select pay.user_id, pay.item; return; end if;
 if pay.status not in('pending','detected','expired') or pay.amount_units<>p_units then raise exception 'invalid_crypto_payment'; end if;
 update billing.crypto_payments set status='paid',tx_key=p_tx,paid_at=now() where id=pay.id;

 if pay.item in('workbook','report') then
  product:=case when pay.item='workbook' then 'gk_workbook_de' else 'gk_freedom_report' end;
  perform billing.fulfill_purchase('crypto:'||pay.reference,null,pay.email,product,pay.amount_cents,'eur');
  update billing.purchases set user_id=coalesce(billing.purchases.user_id,pay.user_id) where checkout_session_id='crypto:'||pay.reference;
  return query select pay.user_id, pay.item; return;
 end if;

 if pay.item in('plus_yearly','plus_5y','plus_10y') then
  if pay.user_id is null then raise exception 'plus_needs_user'; end if;
  span:=case pay.item when 'plus_yearly' then interval '1 year' when 'plus_5y' then interval '5 years' else interval '10 years' end;
  select greatest(now(),coalesce(max(access_until),now())) into base from billing.plus_checkouts
   where billing.plus_checkouts.user_id=pay.user_id and state='complete' and blocked_status is null and access_until>now();
  insert into billing.plus_checkouts(user_id,item,lang,trial_days,state,checkout_session_id,payment_intent_id,paid_at,access_until)
  values(pay.user_id,pay.item,pay.lang,0,'complete','crypto:'||pay.reference,'crypto:'||p_tx,now(),coalesce(base,now())+span);
  return query select pay.user_id, pay.item; return;
 end if;

 if pay.whitelabel_checkout_id is null then raise exception 'unknown_crypto_item'; end if;
 select * into co from billing.whitelabel_checkouts where id=pay.whitelabel_checkout_id for update;
 perform pg_advisory_xact_lock(hashtextextended(co.user_id::text,0));
 span:=case when pay.interval='year' then interval '1 year' else interval '1 month' end;
 select id into lid from billing.whitelabel_licenses where billing.whitelabel_licenses.user_id=co.user_id and provider='crypto' for update;
 if lid is null then
  insert into billing.whitelabel_licenses(user_id,plan,provider,provider_reference,status,currency,lang,domain_limit,current_period_end,cancel_at_period_end)
  values(co.user_id,co.plan,'crypto',pay.reference,'active','EUR',pay.lang,co.domain_limit,now()+span,true) returning id into lid;
 else
  update billing.whitelabel_licenses set plan=co.plan,provider_reference=pay.reference,status='active',currency='EUR',lang=pay.lang,domain_limit=co.domain_limit,
   current_period_end=greatest(coalesce(current_period_end,now()),now())+span,grace_until=null,cancel_at_period_end=true,updated_at=now() where id=lid;
 end if;
 update billing.crypto_payments set license_id=lid where id=pay.id;
 update billing.whitelabel_checkouts set state='complete',provider_reference=pay.reference,updated_at=now() where id=co.id;
 insert into billing.whitelabel_email_outbox(event_key,user_id,license_id,template,lang)
 values('crypto:'||p_tx,co.user_id,lid,'crypto_payment_confirmed',pay.lang) on conflict(event_key) do nothing;
 return query select co.user_id, 'whitelabel'::text;
end $$;
revoke execute on function billing.fulfill_crypto_payment(uuid,text,numeric) from public,anon,authenticated;

-- Wartungslauf: vorausbezahlte Krypto-Lizenzen laufen wie Wise ab (24 Stunden Nachfrist, Erinnerung).
create or replace function billing.reconcile_whitelabel_licenses()
returns table(user_id uuid)
language plpgsql security invoker set search_path='' as $$
begin
 return query
 with prepaid_due as (
  update billing.whitelabel_licenses l
  set status='past_due',grace_until=now()+interval '24 hours',updated_at=now()
  where l.provider in('wise','crypto') and l.status='active' and l.current_period_end<=now()
  returning l.id,l.user_id,l.claim_email,l.lang,l.provider,l.current_period_end
 ), prepaid_mail as (
  insert into billing.whitelabel_email_outbox(event_key,user_id,email,license_id,template,lang)
  select d.provider||':'||d.id||':renewal_due:'||extract(epoch from d.current_period_end)::bigint,d.user_id,d.claim_email,d.id,
         case when d.provider='crypto' then 'crypto_renewal_due' else 'wise_renewal_due' end,d.lang
  from prepaid_due d on conflict(event_key) do nothing
 ), suspended as (
  update billing.whitelabel_licenses l
  set status='suspended',updated_at=now()
  where l.status='past_due' and l.grace_until<=now()
  returning l.id,l.user_id,l.claim_email,l.lang,l.provider,l.grace_until
 ), suspended_mail as (
  insert into billing.whitelabel_email_outbox(event_key,user_id,email,license_id,template,lang)
  select s.provider||':'||s.id||':suspended:'||extract(epoch from s.grace_until)::bigint,s.user_id,s.claim_email,s.id,'license_cancelled',s.lang
  from suspended s on conflict(event_key) do nothing
 ), expired_checkouts as (
  update billing.whitelabel_checkouts c set state='expired',updated_at=now()
  where c.state in('reserved','pending') and c.created_at<=now()-interval '2 days'
  returning c.user_id
 ), expired_crypto as (
  update billing.crypto_payments p set status='expired'
  where p.status='pending' and p.created_at<=now()-interval '24 hours'
  returning p.id
 ), changed as (
  select d.user_id from prepaid_due d
  union
  select s.user_id from suspended s
 )
 select c.user_id from changed c where c.user_id is not null;
end $$;
revoke execute on function billing.reconcile_whitelabel_licenses() from public,anon,authenticated;

commit;
