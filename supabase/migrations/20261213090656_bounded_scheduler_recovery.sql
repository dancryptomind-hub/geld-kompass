-- Only opt-in, unchanged internal jobs may be re-enabled. No customer writes.
create table billing.scheduler_recovery_targets (
  jobname text primary key check (jobname in ('whitelabel-email-5m','billing_health_every_five_minutes','billing-alert-notifications-5m')),
  jobid bigint not null,
  fingerprint text not null,
  enabled boolean not null default true
);
create table billing.scheduler_recovery_log (
  id bigint generated always as identity primary key,
  jobname text not null,
  repaired_at timestamptz not null default now()
);
alter table billing.scheduler_recovery_targets enable row level security;
alter table billing.scheduler_recovery_log enable row level security;
revoke all on billing.scheduler_recovery_targets,billing.scheduler_recovery_log from public,anon,authenticated;

-- Fingerprint includes connection identity, schedule and command; never stores secrets.
insert into billing.scheduler_recovery_targets(jobname,jobid,fingerprint)
select jobname,jobid,md5(jsonb_build_array(schedule,command,database,username,nodename,nodeport)::text)
from cron.job where jobname in ('whitelabel-email-5m','billing_health_every_five_minutes','billing-alert-notifications-5m');
do $$ begin
  if (select count(*) from billing.scheduler_recovery_targets)<>3 then
    raise exception 'Missing expected scheduler; register all three before enabling recovery';
  end if;
end $$;

create function billing.recover_internal_schedulers()
returns integer language plpgsql security invoker set search_path='' as $$
declare target record; repaired integer := 0;
begin
  if not pg_try_advisory_xact_lock(731904213) then return 0; end if;
  for target in
    select j.jobid,j.jobname from cron.job j
    join billing.scheduler_recovery_targets t on t.jobid=j.jobid and t.jobname=j.jobname
    where t.enabled and not j.active
      and t.fingerprint=md5(jsonb_build_array(j.schedule,j.command,j.database,j.username,j.nodename,j.nodeport)::text)
      and (select count(*) from billing.scheduler_recovery_log l
        where l.jobname=j.jobname and l.repaired_at>now()-interval '24 hours')<3
    for update of t
  loop
    perform cron.alter_job(target.jobid,active:=true);
    insert into billing.scheduler_recovery_log(jobname) values(target.jobname);
    repaired := repaired+1;
  end loop;
  -- Retain 90 days, with no credentials or customer data.
  delete from billing.scheduler_recovery_log where repaired_at<now()-interval '90 days';
  return repaired;
end $$;
revoke all on function billing.recover_internal_schedulers() from public,anon,authenticated;
select cron.schedule('billing-safe-scheduler-recovery-5m','1-59/5 * * * *','select billing.recover_internal_schedulers();');
