-- White-Label-Jahreslizenz und Partner-Provision auf Jahreszahlungen / "lebenslang" für ausgewählte Partner.
-- Rein additiv: bestehende Zeilen behalten ihre Werte (alles bisherige ist Monatsabo, kein Partner ist "lebenslang").
-- Rollback: neue Spalten und Indizes entfernen, die beiden Ledger-Prüfregeln auf "<= 3" zurücksetzen, solange keine Buchung über Zahlung 3 existiert.
begin;

-- Laufzeit der Lizenz und der Bestellung (Monat oder Jahr).
alter table billing.whitelabel_licenses add column if not exists billing_interval text not null default 'month';
alter table billing.whitelabel_licenses drop constraint if exists whitelabel_licenses_billing_interval_check;
alter table billing.whitelabel_licenses add constraint whitelabel_licenses_billing_interval_check check (billing_interval in ('month','year'));
alter table billing.whitelabel_checkouts add column if not exists billing_interval text not null default 'month';
alter table billing.whitelabel_checkouts drop constraint if exists whitelabel_checkouts_billing_interval_check;
alter table billing.whitelabel_checkouts add constraint whitelabel_checkouts_billing_interval_check check (billing_interval in ('month','year'));

-- Partner: Schalter "lebenslange Provision" (nur von Admins gesetzt, Standard aus). Wer ihn gesetzt hat und wann, steht im Prüfprotokoll.
alter table billing.whitelabel_partners add column if not exists lifetime_commission boolean not null default false;
alter table billing.whitelabel_partners add column if not exists lifetime_commission_set_at timestamptz;
alter table billing.whitelabel_partners add column if not exists lifetime_commission_set_by uuid references auth.users(id) on delete set null;

-- Empfehlung und Buchung merken die Laufzeit der bezahlten Rechnung.
alter table billing.whitelabel_partner_referrals add column if not exists billing_interval text not null default 'month';
alter table billing.whitelabel_partner_referrals drop constraint if exists whitelabel_partner_referrals_billing_interval_check;
alter table billing.whitelabel_partner_referrals add constraint whitelabel_partner_referrals_billing_interval_check check (billing_interval in ('month','year'));
alter table billing.whitelabel_partner_ledger add column if not exists billing_interval text not null default 'month';
alter table billing.whitelabel_partner_ledger drop constraint if exists whitelabel_partner_ledger_billing_interval_check;
alter table billing.whitelabel_partner_ledger add constraint whitelabel_partner_ledger_billing_interval_check check (billing_interval in ('month','year'));
alter table billing.whitelabel_partner_ledger add column if not exists lifetime boolean not null default false;

-- Obergrenze "3" fällt aus der Tabelle: Wie viele Zahlungen zählen, entscheidet die Regel im Programm (Standard begrenzt, lebenslang offen).
alter table billing.whitelabel_partner_ledger drop constraint if exists whitelabel_partner_ledger_billing_month_index_check;
alter table billing.whitelabel_partner_ledger add constraint whitelabel_partner_ledger_billing_month_index_check check (billing_month_index is null or billing_month_index >= 1);
alter table billing.whitelabel_partner_ledger drop constraint if exists whitelabel_partner_ledger_check;
alter table billing.whitelabel_partner_ledger add constraint whitelabel_partner_ledger_check check (
  (entry_type = 'invoice_commission' and commission_minor > 0 and billing_month_index >= 1)
  or (entry_type in ('refund_adjustment', 'chargeback_adjustment') and commission_minor < 0 and source_entry_id is not null)
);
-- Zwei gleichzeitige Rechnungen dürfen nie dieselbe Zahlungsnummer belegen.
create unique index if not exists whitelabel_partner_ledger_payment_number_once
  on billing.whitelabel_partner_ledger(referral_id, billing_interval, billing_month_index)
  where entry_type = 'invoice_commission';

-- Partner-Programm für das App-Abo (Plus) und neue Wachstumsleiter (Dan, 12.12.2026).
-- 1) Plus ist ein empfehlbares Produkt.
alter table billing.whitelabel_partner_referrals drop constraint if exists whitelabel_partner_referrals_plan_check;
alter table billing.whitelabel_partner_referrals add constraint whitelabel_partner_referrals_plan_check check (plan in ('plus', 'professional', 'business'));

-- 2) White-Label empfehlen darf, wer Stufe 3 erreicht hat ODER von Hand freigeschaltet ist.
--    Bestandsschutz: Alle Partner, die zum Zeitpunkt dieser Migration schon existieren, werden einmalig freigeschaltet (nur beim ersten Lauf).
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'billing' and table_name = 'whitelabel_partners' and column_name = 'whitelabel_unlocked') then
    alter table billing.whitelabel_partners add column whitelabel_unlocked boolean not null default false;
    alter table billing.whitelabel_partners add column whitelabel_unlocked_at timestamptz;
    alter table billing.whitelabel_partners add column whitelabel_unlocked_by uuid references auth.users(id) on delete set null;
    update billing.whitelabel_partners set whitelabel_unlocked = true, whitelabel_unlocked_at = now();
    insert into billing.whitelabel_partner_audit_log (event_type, partner_id, details)
      select 'whitelabel_unlocked_grandfathered', id, jsonb_build_object('reason', 'Bestandsschutz Pilot-Partner') from billing.whitelabel_partners;
  end if;
end $$;

-- 3) Neue Staffel für künftige Bestätigungen. Bereits bestätigte Abschlüsse behalten ihren festgeschriebenen Satz (locked_rate_bps), es wird nichts umgebucht.
update billing.whitelabel_partner_config set tiers = '[
    {"id":"tier_1","minCustomers":1,"maxCustomers":25,"rateBps":1000,"percent":10},
    {"id":"tier_2","minCustomers":26,"maxCustomers":50,"rateBps":1200,"percent":12},
    {"id":"tier_3","minCustomers":51,"maxCustomers":100,"rateBps":1500,"percent":15},
    {"id":"tier_4","minCustomers":101,"maxCustomers":250,"rateBps":1800,"percent":18},
    {"id":"tier_5","minCustomers":251,"maxCustomers":null,"rateBps":2000,"percent":20}
  ]'::jsonb, updated_at = now() where id = 'default';

commit;
