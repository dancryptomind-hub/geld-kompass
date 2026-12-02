-- Plus-Abo ohne Konto bezahlt: wartet auf die bestätigte E-Mail-Adresse der Zahlung; additiv.
begin;
alter table billing.subscriptions add column if not exists claim_email text;
create index if not exists subscriptions_claim_idx on billing.subscriptions(claim_email) where user_id is null;

create or replace function billing.claim_plus_subscriptions(p_user uuid) returns integer
language plpgsql security invoker set search_path='' as $$
declare mail text; n integer; cust text;
begin
 select lower(email) into mail from auth.users where id=p_user and email_confirmed_at is not null;
 if mail is null then return 0; end if;
 with claimed as (update billing.subscriptions set user_id=p_user,updated_at=now() where user_id is null and claim_email=mail returning stripe_customer_id)
 select count(*),max(stripe_customer_id) into n,cust from claimed;
 if n>0 and cust is not null then insert into billing.customers(user_id,stripe_customer_id) values(p_user,cust) on conflict(user_id) do nothing; end if;
 return n;
end $$;
revoke execute on function billing.claim_plus_subscriptions(uuid) from public,anon,authenticated;
commit;
