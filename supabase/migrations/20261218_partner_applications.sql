-- Partner-Bewerbungen aus dem Formular auf der Partner-Seite. Nur der Server (Admin-Funktion) liest und schreibt; kein Zugriff für anon/authenticated.
begin;
create table if not exists billing.whitelabel_partner_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(trim(name)) between 2 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  country text not null check (country ~ '^[A-Z]{2}$'),
  lang text not null default 'de' check (lang in ('de', 'en', 'ru')),
  ui_lang text not null default 'de' check (ui_lang in ('de', 'en')),
  channels text[] not null check (cardinality(channels) between 1 and 13),
  social_links text check (social_links is null or length(social_links) <= 1000),
  website text check (website is null or length(website) <= 300),
  pitch text check (pitch is null or length(pitch) <= 1500),
  consent_at timestamptz not null,
  status text not null default 'new' check (status in ('new', 'needs_account', 'accepted', 'rejected')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 300),
  partner_id uuid references billing.whitelabel_partners(id) on delete set null,
  check (coalesce(trim(social_links), '') <> '' or coalesce(trim(website), '') <> '')
);
-- Pro E-Mail-Adresse nur eine offene Bewerbung (Doppelklick und Wiederholung erzeugen keine zweite).
create unique index if not exists whitelabel_partner_applications_open_email_idx on billing.whitelabel_partner_applications (lower(email)) where status in ('new', 'needs_account');
create index if not exists whitelabel_partner_applications_status_idx on billing.whitelabel_partner_applications (status, created_at desc);
alter table billing.whitelabel_partner_applications enable row level security;
revoke all on billing.whitelabel_partner_applications from public, anon, authenticated;
commit;
