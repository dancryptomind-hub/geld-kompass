\set ON_ERROR_STOP on
begin;
-- LOCAL ONLY: test fixtures and DDL are rolled back together. No HTTP requests.
do $$ begin
  if current_setting('app.synthetic_recovery_test',true) is distinct from 'yes' then
    raise exception 'Run only against the local synthetic database with app.synthetic_recovery_test=yes';
  end if;
end $$;
create extension if not exists pg_cron;
select cron.schedule('whitelabel-email-5m','*/5 * * * *','select 1;');
select cron.schedule('billing_health_every_five_minutes','*/5 * * * *','select 1;');
select cron.schedule('billing-alert-notifications-5m','2-59/5 * * * *','select 1;');
select cron.schedule('qa-unmanaged-recovery','*/5 * * * *','select 1;');
\ir ../supabase/migrations/20261213090656_bounded_scheduler_recovery.sql
do $$
declare j bigint; repaired integer;
begin
  -- Healthy jobs remain untouched, and no repair is logged.
  if billing.recover_internal_schedulers()<>0 then raise exception 'healthy changed'; end if;
  select jobid into j from cron.job where jobname='whitelabel-email-5m';
  perform cron.alter_job(j,active:=false);
  repaired := billing.recover_internal_schedulers();
  if repaired<>1 or not (select active from cron.job where jobid=j) then raise exception 'repair failed'; end if;
  if billing.recover_internal_schedulers()<>0 then raise exception 'repair not idempotent'; end if;
  -- Only three repairs per rolling day.
  for i in 1..2 loop
    perform cron.alter_job(j,active:=false);
    if billing.recover_internal_schedulers()<>1 then raise exception 'repair failed'; end if;
  end loop;
  perform cron.alter_job(j,active:=false);
  repaired := billing.recover_internal_schedulers();
  if repaired<>0 or (select active from cron.job where jobid=j) then raise exception 'daily cap bypassed'; end if;
  -- A changed command is never re-enabled.
  select jobid into j from cron.job where jobname='billing_health_every_five_minutes';
  perform cron.alter_job(j,active:=false,command:='select 2;');
  if billing.recover_internal_schedulers()<>0 then raise exception 'changed command accepted'; end if;
  -- Explicit opt-out is respected.
  select jobid into j from cron.job where jobname='billing-alert-notifications-5m';
  update billing.scheduler_recovery_targets set enabled=false where jobid=j;
  perform cron.alter_job(j,active:=false);
  if billing.recover_internal_schedulers()<>0 then raise exception 'opt-out bypassed'; end if;
  -- Unmanaged jobs remain disabled.
  perform cron.alter_job((select jobid from cron.job where jobname='qa-unmanaged-recovery'),active:=false);
  if billing.recover_internal_schedulers()<>0 then raise exception 'unmanaged job repaired'; end if;
  for r in 1..2 loop
    if has_function_privilege(case r when 1 then 'anon' else 'authenticated' end,'billing.recover_internal_schedulers()','execute') then raise exception 'public execution allowed'; end if;
    if has_table_privilege(case r when 1 then 'anon' else 'authenticated' end,'billing.scheduler_recovery_targets','update') then raise exception 'public config access'; end if;
  end loop;
  if (select count(*) from billing.scheduler_recovery_log)<>3 then raise exception 'audit mismatch'; end if;
  raise notice 'PASS: healthy, repair, idempotency, daily cap, changed command, opt-out, unmanaged, privileges, audit';
end $$;
rollback;
