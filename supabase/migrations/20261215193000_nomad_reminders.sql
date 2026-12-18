create schema if not exists gk_private;
create table if not exists gk_private.nomad_config (
  id boolean primary key default true check (id),
  worker_token text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
  vapid_public text,
  vapid_private text
);
insert into gk_private.nomad_config (id) values (true) on conflict do nothing;

create table if not exists gk_private.nomad_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_enabled boolean not null,
  push_subscription jsonb,
  lang text not null check (lang in ('de','en')),
  updated_at timestamptz not null default now()
);
create table if not exists gk_private.nomad_deliveries (
  user_id uuid not null references gk_private.nomad_preferences(user_id) on delete cascade,
  event_key text not null,
  kind text not null check (kind in ('visa','visa-expiry','schengen')),
  deadline date not null,
  lead integer not null check (lead in (7,3,1,0)),
  channel text not null check (channel in ('email','push')),
  due_at timestamptz not null,
  expires_at timestamptz not null,
  retry_at timestamptz not null default now(),
  attempts integer not null default 0,
  sent_at timestamptz,
  primary key(user_id,event_key,kind,deadline,lead,channel)
);
create index if not exists nomad_due_idx on gk_private.nomad_deliveries(due_at,retry_at) where sent_at is null;
alter table gk_private.nomad_config enable row level security;
alter table gk_private.nomad_preferences enable row level security;
alter table gk_private.nomad_deliveries enable row level security;
revoke all on gk_private.nomad_config, gk_private.nomad_preferences, gk_private.nomad_deliveries from public, anon, authenticated;

create extension if not exists http with schema extensions;
create or replace function gk_private.dispatch_nomad_reminders()
returns jsonb language plpgsql set search_path='' as $$
declare response extensions.http_response; credential text;
begin
  select worker_token into strict credential from gk_private.nomad_config where id;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','24000');
  select * into response from extensions.http((
    'POST','https://cwznthfefbeglamnwyry.supabase.co/functions/v1/nomad-reminders',
    array[('Authorization','Bearer '||credential)::extensions.http_header],
    'application/json','{"action":"dispatch"}'
  )::extensions.http_request);
  if response.status<>200 then raise exception 'nomad_dispatch_http_%',response.status; end if;
  return response.content::jsonb;
end $$;
revoke all on function gk_private.dispatch_nomad_reminders() from public,anon,authenticated;
select cron.schedule('gk-nomad-reminders','*/5 * * * *',
  'select gk_private.dispatch_nomad_reminders()');
