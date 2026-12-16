-- Additive payment-health upgrade. Apply before deploying billing-webhook.
alter table billing.whitelabel_checkouts add column if not exists stripe_paid_at timestamptz;

-- One private snapshot, refreshed every five minutes. No customer data or credentials.
create table if not exists billing.billing_health_snapshot (
  id boolean primary key default true check (id),
  checked_at timestamptz not null,
  summary jsonb not null
);
alter table billing.billing_health_snapshot enable row level security;
revoke all on billing.billing_health_snapshot from public, anon, authenticated;

-- Webhook-, E-Mail-Outbox- und Partner-Audit-Monitoring (nur Server/Admin, kein Zugriff für public/anon/authenticated).
create or replace function billing.get_billing_health_summary(p_hours integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hours integer := greatest(1, least(168, coalesce(p_hours, 24)));
  v_since timestamptz := now() - make_interval(hours => v_hours);
  v_monitor_scheduled boolean := false;
  v_monitor_last_run timestamptz;
  v_monitor_stale boolean := true;
  v_missing_licenses integer := 0;
  v_stuck_webhooks integer := 0;
  v_stuck_webhook_list jsonb := '[]'::jsonb;
  v_wh_total integer := 0;
  v_wh_done integer := 0;
  v_audit_alerts integer := 0;
  v_audit_alert_list jsonb := '[]'::jsonb;
  v_pending_outbox integer := 0;
  v_pilot_enabled boolean := false;
  v_last_cron timestamptz := null;
  v_last_cron_confirmed integer := 0;
  v_cron_stale boolean := false;
  v_status text := 'ok';
begin
  if exists(select 1 from pg_namespace where nspname = 'cron') then
    execute 'select exists(select 1 from cron.job where jobname = ''billing_health_every_five_minutes'' and active)'
      into v_monitor_scheduled;
  end if;

  select checked_at into v_monitor_last_run from billing.billing_health_snapshot where id = true;
  v_monitor_stale := v_monitor_last_run is null or v_monitor_last_run < now() - interval '15 minutes';

  -- 1) Hängende oder fehlgeschlagene Stripe-Webhooks (älter als 5 Minuten ohne processed_at)
  select count(*)::integer into v_stuck_webhooks
  from billing.webhook_events
  where processed_at is null
    and received_at < now() - interval '5 minutes';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'type', type,
    'receivedAt', received_at
  )), '[]'::jsonb) into v_stuck_webhook_list
  from (
    select id, type, received_at
    from billing.webhook_events
    where processed_at is null
      and received_at < now() - interval '5 minutes'
    order by received_at desc
    limit 5
  ) sub;

  select
    count(*)::integer,
    count(*) filter (where processed_at is not null)::integer
  into v_wh_total, v_wh_done
  from billing.webhook_events
  where received_at >= v_since;

  -- A paid guest purchase needs a license, even before account registration.
  -- Open, cancelled and failed checkouts have no stripe_paid_at marker.
  select count(*)::integer into v_missing_licenses
  from billing.whitelabel_checkouts c
  where c.provider = 'stripe' and c.stripe_paid_at < now() - interval '5 minutes'
    and not exists (select 1 from billing.whitelabel_licenses l
      where l.provider = 'stripe' and l.provider_reference = c.provider_reference);

  -- 2) Auffällige Partner-Audit-Ereignisse im Zeitfenster
  select count(*)::integer into v_audit_alerts
  from billing.whitelabel_partner_audit_log
  where created_at >= v_since
    and event_type in (
      'competing_referral_rejected',
      'self_referral_rejected',
      'post_claim_self_referral_disqualified',
      'chargeback_adjustment_booked',
      'existing_customer_rejected',
      'partner_invite_email_failed'
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'eventType', event_type,
    'stripeEventId', stripe_event_id,
    'createdAt', created_at
  )), '[]'::jsonb) into v_audit_alert_list
  from (
    select event_type, stripe_event_id, created_at
    from billing.whitelabel_partner_audit_log
    where created_at >= v_since
      and event_type in (
        'competing_referral_rejected',
        'self_referral_rejected',
        'post_claim_self_referral_disqualified',
        'chargeback_adjustment_booked',
        'existing_customer_rejected',
        'partner_invite_email_failed'
      )
    order by created_at desc
    limit 5
  ) sub2;

  -- 3) E-Mail-Outbox-Stau (älter als 15 Minuten, nicht versendet)
  select count(*)::integer into v_pending_outbox
  from billing.whitelabel_email_outbox
  where sent_at is null
    and created_at < now() - interval '15 minutes';

  -- 4) Täglicher pg_cron 30-Tage-Prüflauf
  select pilot_enabled, last_cron_review_at, last_cron_confirmed
  into v_pilot_enabled, v_last_cron, v_last_cron_confirmed
  from billing.whitelabel_partner_config
  where id = 'default'
  limit 1;

  v_cron_stale := coalesce(v_pilot_enabled, false)
    and (v_last_cron is null or v_last_cron < now() - interval '30 hours');

  if not v_monitor_scheduled or v_monitor_stale or v_stuck_webhooks > 0 or v_cron_stale or v_pending_outbox > 0 or v_missing_licenses > 0 then
    v_status := 'alert';
  elsif v_audit_alerts > 0 then
    v_status := 'warning';
  else
    v_status := 'ok';
  end if;

  return jsonb_build_object(
    'status', v_status,
    'windowHours', v_hours,
    'checkedAt', now(),
    'healthSchedulerConfigured', v_monitor_scheduled,
    'healthSchedulerStale', v_monitor_stale,
    'lastHealthCheckAt', v_monitor_last_run,
    'missingPaidLicenses', v_missing_licenses,
    'pendingWebhooks', v_stuck_webhooks,
    'stuckWebhooks', v_stuck_webhook_list,
    'webhooksTotal', v_wh_total,
    'webhooksProcessed', v_wh_done,
    'partnerAuditAlerts', v_audit_alerts,
    'recentAuditAlerts', v_audit_alert_list,
    'pendingOutboxEmails', v_pending_outbox,
    'cronStale', v_cron_stale,
    'lastCronReviewAt', v_last_cron,
    'lastCronConfirmed', coalesce(v_last_cron_confirmed, 0)
  );
end $$;

revoke all on function billing.get_billing_health_summary(integer) from public, anon, authenticated;

create or replace function billing.run_billing_health_check()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  result := billing.get_billing_health_summary(24);
  insert into billing.billing_health_snapshot(id, checked_at, summary) values(true, now(), result)
  on conflict(id) do update set checked_at = excluded.checked_at, summary = excluded.summary;
  return result;
end $$;
revoke all on function billing.run_billing_health_check() from public, anon, authenticated;

do $$
begin
  if exists(select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('billing_health_every_five_minutes', '*/5 * * * *',
      'select billing.run_billing_health_check();');
  else
    raise notice 'Billing health NOT scheduled: pg_cron is unavailable';
  end if;
end $$;

-- Bootstrap the private snapshot; the next check will also verify freshness.
select billing.run_billing_health_check();
