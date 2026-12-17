-- Reuse only the already private synchronous HTTP dispatch configuration.
-- No token enters pg_net, a cron command, a response or a migration output.
create extension if not exists http with schema extensions;
create or replace function newsletter_private.dispatch()
returns integer language plpgsql security invoker set search_path='' as $$
declare config jsonb; response extensions.http_response; headers extensions.http_header[]; endpoint text;
begin
 select decrypted_secret::jsonb into config from vault.decrypted_secrets where name='billing_alert_dispatch';
 if config is null then return 0; end if;
 endpoint:=config->>'url';
 if endpoint !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/billing-alerts?$'
    or nullif(config->'headers'->>'x-cron-secret','') is null then
  raise exception 'newsletter_dispatch_not_configured';
 end if;
 endpoint:=regexp_replace(endpoint,'/billing-alerts?$','/newsletter');
 select array_agg((key,value)::extensions.http_header) into headers from jsonb_each_text(config->'headers');
 perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','25000');
 select * into response from extensions.http(('POST',endpoint,headers,'application/json','{"action":"sync"}')::extensions.http_request);
 if response.status<>200 then raise exception 'newsletter_dispatch_http_%',response.status; end if;
 return response.status;
end $$;
revoke all on function newsletter_private.dispatch() from public,anon,authenticated,service_role;
do $$
begin
 -- Local fixtures may lack Vault/cron/configuration: skip scheduling there.
 if to_regclass('vault.secrets') is not null and to_regclass('cron.job') is not null then
  if exists(select 1 from vault.secrets where name='billing_alert_dispatch') then
   perform cron.schedule('newsletter-sync-5m','*/5 * * * *','select newsletter_private.dispatch();');
  end if;
 end if;
end $$;
