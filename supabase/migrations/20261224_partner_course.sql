-- Partner-Kurse: Videofortschritt, Gruppen-Modus, Quiz, Abschlussprüfung, Zertifikat. Nur additiv.
-- Zugriff ausschließlich über Edge Functions: RLS an, keine Policies, keine Rechte für anon/authenticated.
-- Fragen und Lösungen stehen nur hier (Import mit scripts/kurs_import.py), nie im öffentlichen Quelltext.
create table if not exists billing.partner_course_videos (
  video_id text primary key check (video_id ~ '^(intro|(M[0-9]{2}|P)(\.[0-9]+){1,2})$'),
  section_id text not null,
  module_id text not null,
  duration_s numeric not null check (duration_s > 0)
);
create table if not exists billing.partner_course_questions (
  question_id text primary key,
  section_id text not null,
  module_id text not null,
  kind text not null check (kind in ('W','A','U')),
  question text not null,
  answers jsonb not null check (jsonb_array_length(answers) >= 2), -- erste Antwort ist die richtige
  mandatory boolean not null default false,
  active boolean not null default true
);
create table if not exists billing.partner_video_sessions (
  partner_id uuid primary key references billing.whitelabel_partners(id) on delete cascade, -- genau eine laufende Sitzung je Partner
  video_id text not null,
  group_id uuid,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  last_pos numeric not null default 0,
  playing boolean not null default false,
  credited_s numeric not null default 0
);
create table if not exists billing.partner_video_progress (
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  video_id text not null,
  ranges jsonb not null default '[]',
  completed_at timestamptz,
  primary key (partner_id, video_id)
);
create table if not exists billing.partner_group_sessions (
  group_id uuid primary key default gen_random_uuid(),
  host_partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  join_code text not null,
  code_expires_at timestamptz not null,
  presence_number text,
  presence_expires_at timestamptz,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create table if not exists billing.partner_group_members (
  group_id uuid not null references billing.partner_group_sessions(group_id) on delete cascade,
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  joined_at timestamptz not null default now(),
  pending jsonb not null default '{}', -- Video -> vorgemerkte Spannen; zählen erst nach Bestätigung
  answered boolean not null default true,
  primary key (group_id, partner_id)
);
create table if not exists billing.partner_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  kind text not null check (kind in ('quiz','exam')),
  section_id text,
  questions jsonb not null, -- [{id, order:[Index der Antworten in Anzeige-Reihenfolge]}]
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  correct integer,
  passed boolean,
  weak_modules text[]
);
create index if not exists partner_quiz_attempts_partner_idx on billing.partner_quiz_attempts(partner_id, kind, started_at desc);
create table if not exists billing.partner_certificates (
  number text primary key check (number ~ '^GKP-[0-9]{4}-[0-9A-Z]{8}$'),
  partner_id uuid references billing.whitelabel_partners(id) on delete set null, -- Zertifikat bleibt, auch wenn der Partner aussteigt
  holder_name text not null,
  course text not null default 'Geld-Kompass Partnerkurs',
  issued_at timestamptz not null default now(),
  status text not null default 'valid' check (status in ('valid','withdrawn','revoked')),
  revoked_reason text,
  revoked_at timestamptz
);
create unique index if not exists partner_certificates_one_valid on billing.partner_certificates(partner_id) where status in ('valid','withdrawn');
do $$ declare t text; begin
  foreach t in array array['partner_course_videos','partner_course_questions','partner_video_sessions','partner_video_progress','partner_group_sessions','partner_group_members','partner_quiz_attempts','partner_certificates'] loop
    execute format('alter table billing.%I enable row level security', t);
    execute format('revoke all on billing.%I from public, anon, authenticated', t);
  end loop;
end $$;
