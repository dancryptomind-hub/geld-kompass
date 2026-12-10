-- B2B-White-Label-Partnerpilot: Automatischer täglicher 30-Tage-Prüflauf (pg_cron) & Zustimmungsversion der Teilnahmebedingungen.
-- Rein additiv, idempotent und strikt auf Live-Daten (is_test = false) begrenzt.

alter table billing.whitelabel_partner_config
  add column if not exists last_cron_review_at timestamptz,
  add column if not exists last_cron_confirmed integer not null default 0;

alter table billing.whitelabel_partners
  add column if not exists terms_version text;

-- Wrapper für den geplanten täglichen 30-Tage-Prüflauf:
-- Läuft ausschließlich wenn pilot_enabled = true und bestätigt nur Live-Neukunden (p_include_test = false).
create or replace function billing.run_scheduled_partner_review_confirmation()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean := false;
  v_confirmed integer := 0;
begin
  select pilot_enabled into v_enabled
  from billing.whitelabel_partner_config
  where id = 'default'
  limit 1;

  if coalesce(v_enabled, false) = false then
    return 0;
  end if;

  v_confirmed := billing.confirm_due_partner_referrals(now(), false);

  update billing.whitelabel_partner_config
  set last_cron_review_at = now(),
      last_cron_confirmed = v_confirmed,
      updated_at = now()
  where id = 'default';

  if v_confirmed > 0 then
    insert into billing.whitelabel_partner_audit_log (event_type, details)
    values ('cron_ran_review_confirmation', jsonb_build_object('confirmedCount', v_confirmed));
  end if;

  return v_confirmed;
end $$;

revoke all on function billing.run_scheduled_partner_review_confirmation() from public, anon, authenticated;

-- Idempotente Einrichtung des täglichen pg_cron-Jobs (03:15 UTC).
do $$
declare
  v_job_id bigint;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    for v_job_id in
      select jobid from cron.job where jobname = 'whitelabel_partner_daily_review'
    loop
      perform cron.unschedule(v_job_id);
    end loop;

    perform cron.schedule(
      'whitelabel_partner_daily_review',
      '15 3 * * *',
      'select billing.run_scheduled_partner_review_confirmation();'
    );
  end if;
end $$;
