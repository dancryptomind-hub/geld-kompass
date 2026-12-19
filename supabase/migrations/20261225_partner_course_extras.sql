-- Abschlussvideo, Übungstexte (nur für Berechtigte) und eigene Einträge zu den Übungen. Nur additiv.
alter table billing.partner_course_videos drop constraint if exists partner_course_videos_video_id_check;
alter table billing.partner_course_videos add constraint partner_course_videos_video_id_check check (video_id ~ '^(intro|ende|(M[0-9]{2}|P)(\.[0-9]+){1,2})$');
create table if not exists billing.partner_course_exercises (
  section_id text primary key check (section_id ~ '^(M[0-9]{2}|P)\.[0-9]+$'),
  script text not null default '',
  drill text not null default '',
  homework text not null default ''
);
create table if not exists billing.partner_course_notes (
  partner_id uuid not null references billing.whitelabel_partners(id) on delete cascade,
  section_id text not null,
  body text not null check (length(body) between 1 and 4000),
  updated_at timestamptz not null default now(),
  primary key (partner_id, section_id)
);
do $$ declare t text; begin
  foreach t in array array['partner_course_exercises','partner_course_notes'] loop
    execute format('alter table billing.%I enable row level security', t);
    execute format('revoke all on billing.%I from public, anon, authenticated', t);
  end loop;
end $$;
