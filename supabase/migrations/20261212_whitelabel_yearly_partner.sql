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

commit;
