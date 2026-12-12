-- Separate private delivery state. Does not change payments, licenses or old test events.
create table if not exists billing.billing_alert_delivery (
 channel text primary key check(channel in ('live','self-test')),
 sent_fingerprint text, sent_status text, sent_at timestamptz,
 pending_fingerprint text, pending_status text,
 lease_token uuid, lease_until timestamptz, next_attempt_at timestamptz,
 attempts integer not null default 0, last_attempt_at timestamptz,
 last_error text, provider_message_id text
);
alter table billing.billing_alert_delivery enable row level security;
revoke all on billing.billing_alert_delivery from public,anon,authenticated;

create or replace function billing.claim_billing_alert(p_channel text,p_fingerprint text,p_status text)
returns uuid language plpgsql set search_path='' as $$
declare r billing.billing_alert_delivery; t uuid;
begin
 if p_channel not in ('live','self-test') or p_status not in ('ok','alert') or p_fingerprint !~ '^[0-9a-f]{64}$' then raise exception 'invalid_alert'; end if;
 insert into billing.billing_alert_delivery(channel) values(p_channel) on conflict do nothing;
 select * into r from billing.billing_alert_delivery where channel=p_channel for update;
 if r.lease_until>now() or r.next_attempt_at>now() then return null; end if;
 -- No healthy daily mail. Send recovery only after a successfully delivered alarm.
 if p_status='ok' and (r.sent_status is null or r.sent_status='ok') then return null; end if;
 if r.sent_fingerprint=p_fingerprint and r.sent_at>now()-interval '24 hours' then return null; end if;
 -- Reuse idempotency token when the provider accepted a message before a process interruption.
 t:=case when r.pending_fingerprint=p_fingerprint and r.pending_status=p_status then r.lease_token else pg_catalog.gen_random_uuid() end;
 t:=coalesce(t,pg_catalog.gen_random_uuid());
 update billing.billing_alert_delivery set pending_fingerprint=p_fingerprint,pending_status=p_status,lease_token=t,lease_until=now()+interval '2 minutes',last_attempt_at=now(),attempts=attempts+1 where channel=p_channel;
 return t;
end $$;
revoke all on function billing.claim_billing_alert(text,text,text) from public,anon,authenticated;

create or replace function billing.finish_billing_alert(p_channel text,p_token uuid,p_success boolean,p_result text)
returns boolean language plpgsql set search_path='' as $$
begin
 if p_success then
  update billing.billing_alert_delivery set sent_fingerprint=pending_fingerprint,sent_status=pending_status,sent_at=now(),lease_until=null,next_attempt_at=null,last_error=null,provider_message_id=left(p_result,256),pending_fingerprint=null,pending_status=null
  where channel=p_channel and lease_token=p_token and lease_until is not null;
 else
  update billing.billing_alert_delivery set lease_until=null,next_attempt_at=now()+interval '1 hour',last_error=left(p_result,64)
  where channel=p_channel and lease_token=p_token and lease_until is not null;
 end if;
 return found;
end $$;
revoke all on function billing.finish_billing_alert(text,uuid,boolean,text) from public,anon,authenticated;

-- Copy existing mail cron credentials inside the database only; never output them or embed in Git.
do $$
declare source_command text; headers_json jsonb; function_url text; config_json jsonb;
begin
 if not exists(select 1 from vault.secrets where name='billing_alert_dispatch') then
  select command into source_command from cron.job where jobname='whitelabel-email-5m';
  headers_json:=(regexp_match(source_command,$r$headers:='([^']+)'::jsonb$r$))[1]::jsonb;
  function_url:=(regexp_match(source_command,$r$url:='([^']+)'$r$))[1];
  if nullif(headers_json->>'x-cron-secret','') is null or function_url not like 'https://%.supabase.co/functions/v1/whitelabel-email' then raise exception 'existing_mail_cron_not_configured'; end if;
  config_json:=jsonb_build_object('url',replace(function_url,'/whitelabel-email','/billing-alerts'),'headers',headers_json);
  perform vault.create_secret(config_json::text,'billing_alert_dispatch','Private billing alert dispatch credentials copied from configured mail cron');
 end if;
end $$;

create or replace function billing.dispatch_billing_alert(p_test boolean default false)
returns bigint language plpgsql set search_path='' as $$
declare config jsonb;
begin
 select decrypted_secret::jsonb into config from vault.decrypted_secrets where name='billing_alert_dispatch';
 if config is null then raise exception 'alert_dispatch_not_configured'; end if;
 return net.http_post(url:=config->>'url',headers:=config->'headers',body:=jsonb_build_object('test',p_test),timeout_milliseconds:=25000);
end $$;
revoke all on function billing.dispatch_billing_alert(boolean) from public,anon,authenticated;
-- Activate only after deploying and verifying billing-alerts; documented in the runbook.
