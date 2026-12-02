-- White-Label-Kauf ohne Konto: Die Lizenz wartet auf die E-Mail-Adresse der Zahlung und gehört ab der ersten bestätigten Anmeldung mit dieser Adresse dem Konto.
-- Additiv: bestehende Zeilen und Funktionen bleiben unverändert (Rollback: neue Spalten/Funktionen entfernen, NOT NULL wieder setzen, solange keine Gastzeilen existieren).
begin;

alter table billing.whitelabel_licenses alter column user_id drop not null;
alter table billing.whitelabel_licenses add column if not exists claim_email text;
alter table billing.whitelabel_licenses add column if not exists stripe_customer_id text;
alter table billing.whitelabel_licenses drop constraint if exists whitelabel_licenses_owner_check;
alter table billing.whitelabel_licenses add constraint whitelabel_licenses_owner_check check (user_id is not null or claim_email is not null);
create index if not exists whitelabel_licenses_claim_idx on billing.whitelabel_licenses(claim_email) where user_id is null;

alter table billing.whitelabel_checkouts alter column user_id drop not null;

alter table billing.whitelabel_email_outbox alter column user_id drop not null;
alter table billing.whitelabel_email_outbox add column if not exists email text;
alter table billing.whitelabel_email_outbox drop constraint if exists whitelabel_email_outbox_recipient_check;
alter table billing.whitelabel_email_outbox add constraint whitelabel_email_outbox_recipient_check check (user_id is not null or email is not null);

-- Stripe-Abo ohne Konto: Ein bestätigtes Konto mit derselben Adresse bekommt die Lizenz sofort, sonst wartet sie.
create or replace function billing.sync_whitelabel_stripe_guest(
 p_subscription text,p_email text,p_customer text,p_plan text,p_status text,p_currency text,p_domain_limit integer,p_period_end timestamptz,p_cancel boolean,p_lang text default 'de'
) returns uuid language plpgsql security invoker set search_path='' as $$
declare lid uuid; previous text; existing_grace timestamptz; owner uuid; mail text:=lower(trim(p_email));
begin
 if p_plan not in('professional','business') or p_status not in('pending','active','past_due','suspended','cancelled') then raise exception 'invalid_whitelabel_subscription'; end if;
 if mail is null or mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_claim_email'; end if;
 select status,grace_until,user_id into previous,existing_grace,owner from billing.whitelabel_licenses where provider='stripe' and provider_reference=p_subscription for update;
 if owner is null then select id into owner from auth.users where lower(email)=mail and email_confirmed_at is not null limit 1; end if;
 insert into billing.whitelabel_licenses(user_id,claim_email,stripe_customer_id,plan,provider,provider_reference,status,currency,lang,domain_limit,current_period_end,grace_until,cancel_at_period_end)
 values(owner,mail,p_customer,p_plan,'stripe',p_subscription,p_status,upper(p_currency),case when p_lang='en' then 'en' else 'de' end,p_domain_limit,p_period_end,case when p_status='past_due' then coalesce(existing_grace,now()+interval '24 hours') else null end,p_cancel)
 on conflict(provider,provider_reference) do update set user_id=coalesce(billing.whitelabel_licenses.user_id,excluded.user_id),claim_email=coalesce(billing.whitelabel_licenses.claim_email,excluded.claim_email),stripe_customer_id=coalesce(excluded.stripe_customer_id,billing.whitelabel_licenses.stripe_customer_id),
  plan=excluded.plan,status=excluded.status,currency=excluded.currency,lang=excluded.lang,domain_limit=excluded.domain_limit,current_period_end=excluded.current_period_end,
  grace_until=case when excluded.status='past_due' then coalesce(billing.whitelabel_licenses.grace_until,excluded.grace_until) else null end,cancel_at_period_end=excluded.cancel_at_period_end,updated_at=now()
 returning id into lid;
 if previous is distinct from p_status and p_status in('active','past_due','suspended','cancelled') then
  insert into billing.whitelabel_email_outbox(event_key,user_id,email,license_id,template,lang)
  values('stripe:'||p_subscription||':'||p_status||':'||coalesce(extract(epoch from p_period_end)::bigint::text,'none'),owner,mail,lid,case when p_status='active' then 'license_active' when p_status='past_due' then 'payment_failed' else 'license_cancelled' end,case when p_lang='en' then 'en' else 'de' end)
  on conflict(event_key) do nothing;
 end if;
 return lid;
end $$;
revoke execute on function billing.sync_whitelabel_stripe_guest(text,text,text,text,text,text,integer,timestamptz,boolean,text) from public,anon,authenticated;

-- Beim Abruf der Lizenz: wartende Lizenzen mit der bestätigten Adresse des Kontos übernehmen.
create or replace function billing.claim_whitelabel_licenses(p_user uuid) returns integer
language plpgsql security invoker set search_path='' as $$
declare mail text; n integer; cust text;
begin
 select lower(email) into mail from auth.users where id=p_user and email_confirmed_at is not null;
 if mail is null then return 0; end if;
 with claimed as (update billing.whitelabel_licenses set user_id=p_user,updated_at=now() where user_id is null and claim_email=mail returning id,stripe_customer_id)
 select count(*),max(stripe_customer_id) into n,cust from claimed;
 if n>0 then
  update billing.whitelabel_email_outbox set user_id=p_user where user_id is null and email=mail;
  if cust is not null then insert into billing.customers(user_id,stripe_customer_id) values(p_user,cust) on conflict(user_id) do nothing; end if;
 end if;
 return n;
end $$;
revoke execute on function billing.claim_whitelabel_licenses(uuid) from public,anon,authenticated;

-- Wartungslauf: Mails auch an Lizenzen ohne Konto (Adresse statt Konto).
create or replace function billing.reconcile_whitelabel_licenses()
returns table(user_id uuid)
language plpgsql security invoker set search_path='' as $$
begin
 return query
 with wise_due as (
  update billing.whitelabel_licenses l
  set status='past_due',grace_until=now()+interval '24 hours',updated_at=now()
  where l.provider='wise' and l.status='active' and l.current_period_end<=now()
  returning l.id,l.user_id,l.claim_email,l.lang,l.current_period_end
 ), wise_mail as (
  insert into billing.whitelabel_email_outbox(event_key,user_id,email,license_id,template,lang)
  select 'wise:'||d.id||':renewal_due:'||extract(epoch from d.current_period_end)::bigint,d.user_id,d.claim_email,d.id,'wise_renewal_due',d.lang
  from wise_due d on conflict(event_key) do nothing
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
 ), changed as (
  select d.user_id from wise_due d
  union
  select s.user_id from suspended s
 )
 select c.user_id from changed c where c.user_id is not null;
end $$;
revoke execute on function billing.reconcile_whitelabel_licenses() from public,anon,authenticated;

commit;
