-- Max 5 und 10 Jahre per Karte (Dan, 19.12.2026). Bisher standen beide Funktionen nur in der Produktion, nicht im Repository:
-- Stand aus der Produktion übernommen (19.12.2026) und um die Max-Pässe ergänzt. Plus-Verhalten unverändert.
alter table billing.plus_checkouts drop constraint if exists plus_checkouts_item_check;
alter table billing.plus_checkouts add constraint plus_checkouts_item_check check (item in ('plus_monthly','plus_yearly','max_yearly','max_5y','max_10y','plus_5y','plus_10y'));

create or replace function billing.reserve_plus_checkout(p_user uuid, p_item text, p_lang text, p_workbook text default null::text)
 returns billing.plus_checkouts
 language plpgsql
 set search_path to ''
as $function$
declare r billing.plus_checkouts; prior boolean; days integer:=0; used integer; is_max boolean:=p_item in ('max_5y','max_10y');
begin
if p_item not in ('plus_monthly','plus_yearly','plus_5y','plus_10y','max_5y','max_10y') or p_lang not in ('de','en') or p_user is null then raise exception 'invalid_plus_item'; end if;
perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gk-plus-founders',0));perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gk-plus-user:'||p_user::text,0));
if exists(select 1 from billing.subscriptions where user_id=p_user and (status in ('active','trialing','past_due') and (current_period_end>now() or status='past_due' and current_period_end>now()-interval '3 days'))) then raise exception 'already_active'; end if;
-- Ein laufender Pass sperrt einen weiteren Pass derselben Stufe. Wer einen Plus-Pass hat, darf Max dazukaufen (wie per Krypto).
if exists(select 1 from billing.plus_checkouts where user_id=p_user and state='complete' and blocked_status is null and access_until>now() and (not is_max or item like 'max\_%')) then raise exception 'already_active'; end if;
select * into r from billing.plus_checkouts where user_id=p_user and state in ('reserved','pending') for update;
if found then if r.item<>p_item or coalesce(r.workbook_session,'')<>coalesce(p_workbook,'') then raise exception 'checkout_pending'; end if;return r;end if;
if p_item='plus_10y' then select count(*) into used from billing.plus_checkouts where item='plus_10y' and state in ('reserved','pending','complete');if used>=100 then raise exception 'founders_sold_out';end if;end if;
select exists(select 1 from billing.subscriptions where user_id=p_user) or exists(select 1 from billing.plus_checkouts where user_id=p_user and state='complete') into prior;
if p_item in ('plus_monthly','plus_yearly') and not prior then days:=7;end if;
if coalesce(p_workbook,'')<>'' then if days=0 then raise exception 'trial_invalid';end if;update billing.purchases set trial_user_id=p_user where checkout_session_id=p_workbook and product='gk_workbook_de' and status='paid' and (trial_user_id is null or trial_user_id=p_user);if not found then raise exception 'trial_invalid';end if;days:=30;end if;
insert into billing.plus_checkouts(user_id,item,lang,trial_days,workbook_session) values(p_user,p_item,p_lang,days,nullif(p_workbook,'')) returning * into r;return r;end $function$;

create or replace function billing.fulfill_plus_checkout(p_intent uuid, p_session text, p_pi text, p_paid_at timestamp with time zone)
 returns uuid
 language plpgsql
 set search_path to ''
as $function$
declare r billing.plus_checkouts;blocked text;
begin
if p_pi is null or p_pi='' or p_session is null or p_session='' or p_paid_at is null then raise exception 'invalid_plus_payment';end if;
perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gk-payment:'||p_pi,0));
select * into r from billing.plus_checkouts where id=p_intent for update;
if not found or r.item not in ('plus_5y','plus_10y','max_5y','max_10y') or (r.checkout_session_id is not null and r.checkout_session_id<>p_session) then raise exception 'unknown_plus_checkout';end if;
select status into blocked from billing.payment_blocks where payment_intent_id=p_pi;
update billing.plus_checkouts set state='complete',checkout_session_id=p_session,payment_intent_id=p_pi,blocked_status=coalesce(blocked,blocked_status),paid_at=coalesce(paid_at,p_paid_at),access_until=coalesce(access_until,p_paid_at+case when item in ('plus_5y','max_5y') then interval '5 years' else interval '10 years' end) where id=p_intent;return r.user_id;end $function$;

revoke all on function billing.reserve_plus_checkout(uuid,text,text,text) from public, anon, authenticated;
revoke all on function billing.fulfill_plus_checkout(uuid,text,text,timestamp with time zone) from public, anon, authenticated;
