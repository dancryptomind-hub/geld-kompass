-- Partner-Links: benannte Kampagnen-Links, Klickzahlen (anonym, nur Zähler) und Zuordnung der Käufe zur Kampagne.
-- Rein additiv.
begin;

create table if not exists billing.whitelabel_partner_links (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  campaign text not null check (campaign ~ '^[a-z0-9][a-z0-9_-]{0,31}$'),
  label text not null check (length(trim(label)) between 1 and 80),
  product text not null default 'plus' check (product in ('plus', 'whitelabel')),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (partner_id, campaign)
);
alter table billing.whitelabel_partner_links enable row level security;
revoke all on billing.whitelabel_partner_links from public, anon, authenticated;

-- Klicks: nur Zähler je Partner, Kampagne und Tag. Keine IP, keine Kennung, kein Verlauf einzelner Besucher.
create table if not exists billing.whitelabel_partner_clicks (
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  campaign text not null default '' check (campaign = '' or campaign ~ '^[a-z0-9][a-z0-9_-]{0,31}$'),
  day date not null,
  clicks integer not null default 0 check (clicks >= 0),
  primary key (partner_id, campaign, day)
);
alter table billing.whitelabel_partner_clicks enable row level security;
revoke all on billing.whitelabel_partner_clicks from public, anon, authenticated;

create or replace function billing.count_partner_click(p_code text, p_campaign text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare pid uuid; camp text := coalesce(nullif(lower(trim(p_campaign)), ''), '');
begin
  if camp <> '' and camp !~ '^[a-z0-9][a-z0-9_-]{0,31}$' then camp := ''; end if;
  select id into pid from billing.whitelabel_partners where partner_code = lower(trim(p_code)) and status = 'active';
  if pid is null then return false; end if;
  insert into billing.whitelabel_partner_clicks (partner_id, campaign, day, clicks) values (pid, camp, (now() at time zone 'UTC')::date, 1)
    on conflict (partner_id, campaign, day) do update set clicks = billing.whitelabel_partner_clicks.clicks + 1;
  return true;
end $$;
revoke execute on function billing.count_partner_click(text, text) from public, anon, authenticated;

alter table billing.whitelabel_partner_referrals add column if not exists campaign text;
alter table billing.whitelabel_partner_referrals drop constraint if exists whitelabel_partner_referrals_campaign_check;
alter table billing.whitelabel_partner_referrals add constraint whitelabel_partner_referrals_campaign_check check (campaign is null or campaign ~ '^[a-z0-9][a-z0-9_-]{0,31}$');
alter table billing.crypto_payments add column if not exists partner_campaign text;

commit;
