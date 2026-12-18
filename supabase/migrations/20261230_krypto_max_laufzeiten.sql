-- Max 5 und 10 Jahre per Krypto: landen wie die Plus-Pässe in billing.plus_checkouts (item max_5y, max_10y).
begin;
alter table billing.plus_checkouts drop constraint if exists plus_checkouts_item_check;
alter table billing.plus_checkouts add constraint plus_checkouts_item_check check (item in ('plus_monthly','plus_yearly','max_yearly','max_5y','max_10y','plus_5y','plus_10y'));
commit;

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
  perform billing.fulfill_purchase('crypto:'||pay.reference,null,pay.email,product,pay.amount_cents,pay.currency);
  update billing.purchases set user_id=coalesce(billing.purchases.user_id,pay.user_id) where checkout_session_id='crypto:'||pay.reference;
  return query select pay.user_id, pay.item; return;
 end if;

 if pay.item in('plus_yearly','max_yearly','max_5y','max_10y','plus_5y','plus_10y') then
  if pay.user_id is null then raise exception 'plus_needs_user'; end if;
  span:=case pay.item when 'plus_yearly' then interval '1 year' when 'max_yearly' then interval '1 year' when 'plus_5y' then interval '5 years' when 'max_5y' then interval '5 years' else interval '10 years' end;
  select greatest(now(),coalesce(max(access_until),now())) into base from billing.plus_checkouts
   where billing.plus_checkouts.user_id=pay.user_id and state='complete' and blocked_status is null and access_until>now()
    and (pay.item not like 'max\_%' or billing.plus_checkouts.item like 'max\_%');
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
