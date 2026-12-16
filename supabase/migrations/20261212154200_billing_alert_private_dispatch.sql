-- Synchronous HTTP keeps scheduler credentials out of pg_net's broadly granted queue.
-- The managed pg_net table is owned by supabase_admin; postgres cannot change its ACL.
create extension if not exists http with schema extensions;
create or replace function billing.dispatch_billing_alert(p_test boolean default false)
returns bigint language plpgsql set search_path=''
as $$
declare config jsonb; response extensions.http_response; request_headers extensions.http_header[];
begin
 select decrypted_secret::jsonb into config from vault.decrypted_secrets where name='billing_alert_dispatch';
 if config is null then raise exception 'alert_dispatch_not_configured'; end if;
 select array_agg((key,value)::extensions.http_header) into request_headers
 from jsonb_each_text(config->'headers');
 select * into response from extensions.http((
  'POST',config->>'url',request_headers,'application/json',jsonb_build_object('test',p_test)::text
 )::extensions.http_request);
 if response.status <> 200 then raise exception 'alert_dispatch_http_%',response.status; end if;
 return response.status;
end $$;
revoke all on function billing.dispatch_billing_alert(boolean) from public,anon,authenticated;
