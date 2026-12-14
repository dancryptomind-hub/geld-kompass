-- Private DOI consent. No existing contact or billing record is changed.
create schema if not exists newsletter_private;
revoke all on schema newsletter_private from public,anon,authenticated,service_role;
create table if not exists newsletter_private.subscribers (
 email text primary key check(email=lower(email) and length(email)<=254),
 lang text not null check(lang in ('de','en')),
 status text not null check(status in ('pending','confirmed','unsubscribed')),
 confirm_hash text not null unique check(confirm_hash ~ '^[a-f0-9]{64}$'),
 unsubscribe_hash text not null unique check(unsubscribe_hash ~ '^[a-f0-9]{64}$'),
 confirm_until timestamptz not null,
 -- Unsubscribe links remain valid for the lifetime of this consent record.
 unsubscribe_until timestamptz,
 create_attempted boolean not null default false,
 confirmed_at timestamptz,
 synced_at timestamptz,
 next_attempt_at timestamptz not null default now(),
 attempts integer not null default 0 check(attempts>=0),
 created_at timestamptz not null default now()
);
-- Immutable evidence is set server-side; anonymous input cannot supply it.
alter table newsletter_private.subscribers
 add column if not exists consent_version text not null default 'website-check-newsletter-v1-2026-12-14',
 add column if not exists consent_text text not null default '',
 add column if not exists source text not null default 'website-check';
create or replace function newsletter_private.consent_evidence()
returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='INSERT' then
  new.created_at:=now();new.source:='website-check';
  new.consent_version:='website-check-newsletter-v1-2026-12-14';
  new.consent_text:=case when new.lang='en' then
   'Optional: I would like monthly information and offers about calculators and licences by email via Brevo. I consent to receiving this newsletter and confirm my address in a separate email (double opt-in). I can unsubscribe at any time.' else
   'Optional: Ich möchte monatlich Informationen und Angebote zu Rechnern und Lizenzen per E-Mail über Brevo erhalten. Ich willige in diesen Newsletter ein und bestätige meine Adresse in einer gesonderten E-Mail (Double-Opt-in). Ich kann mich jederzeit abmelden.' end;
 else
  new.created_at:=old.created_at;new.source:=old.source;new.lang:=old.lang;
  new.consent_version:=old.consent_version;new.consent_text:=old.consent_text;
 end if;
 return new;
end $$;
revoke all on function newsletter_private.consent_evidence() from public,anon,authenticated,service_role;
drop trigger if exists newsletter_consent_evidence on newsletter_private.subscribers;
create trigger newsletter_consent_evidence before insert or update on newsletter_private.subscribers
 for each row execute function newsletter_private.consent_evidence();
-- created_at is DB-owned and is deliberately not passed back in UPDATE objects.
create index if not exists newsletter_due on newsletter_private.subscribers(next_attempt_at,email) where status<>'pending';
create table if not exists newsletter_private.control (
 id integer primary key check(id=1),provider_after timestamptz not null default '1970-01-01T00:00:00Z'
);
insert into newsletter_private.control(id) values(1) on conflict do nothing;
alter table newsletter_private.subscribers enable row level security;
alter table newsletter_private.control enable row level security;
revoke all on all tables in schema newsletter_private from public,anon,authenticated,service_role;

-- Conservatively classify only recorded monetary payments. Active private Plus
-- subscriptions are separately checked against read-only Stripe invoice evidence.
-- Do not infer payment from trial_days, a grant, an admin licence or status alone.
create or replace function newsletter_private.is_paying_customer(p_email text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1 from billing.purchases p left join auth.users u on u.id=p.user_id
  where p.status='paid' and p.amount_total>0
   and (lower(p.email)=lower(p_email) or lower(u.email)=lower(p_email))
 ) or exists(
  select 1 from billing.plus_checkouts c join auth.users u on u.id=c.user_id
  where lower(u.email)=lower(p_email) and c.state='complete' and c.paid_at is not null
    and c.blocked_status is null
 ) or exists(
  select 1 from billing.whitelabel_licenses l left join auth.users u on u.id=l.user_id
  where (lower(l.claim_email)=lower(p_email) or lower(u.email)=lower(p_email))
   and l.status='active' and l.current_period_end>now() and (
    exists(select 1 from billing.whitelabel_checkouts c
     where l.provider='stripe' and c.provider='stripe' and c.provider_reference=l.provider_reference
      and c.state='complete' and c.amount_cents>0 and c.stripe_paid_at is not null)
    or exists(select 1 from billing.wise_payments w
     where l.provider='wise' and w.license_id=l.id and w.status='paid' and w.amount_cents>0 and w.paid_at is not null)
    or exists(select 1 from billing.crypto_payments c
     where l.provider='crypto' and c.license_id=l.id and c.status='paid' and c.amount_cents>0 and c.paid_at is not null)
   )
 );
$$;
revoke all on function newsletter_private.is_paying_customer(text) from public,anon,authenticated,service_role;
