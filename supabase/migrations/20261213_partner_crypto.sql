-- Krypto-Käufe zählen für Partner wie Kartenzahlungen: gleiche Buchung im Buchungsbuch, gleicher Satz, gleiche 30-Tage-Prüfung.
-- Rein additiv. Bestehende Zeilen sind Kartenzahlungen (payment_provider 'stripe').
begin;

alter table billing.whitelabel_partner_ledger add column if not exists payment_provider text not null default 'stripe';
alter table billing.whitelabel_partner_ledger drop constraint if exists whitelabel_partner_ledger_payment_provider_check;
alter table billing.whitelabel_partner_ledger add constraint whitelabel_partner_ledger_payment_provider_check check (payment_provider in ('stripe','crypto'));
-- Beleg: Transaktionskennung der Blockchain, Münze und der Kurs (Münze je 1 EUR) der Bestellung.
alter table billing.whitelabel_partner_ledger add column if not exists payment_ref text;
alter table billing.whitelabel_partner_ledger add column if not exists fx_asset text;
alter table billing.whitelabel_partner_ledger add column if not exists fx_rate_eur numeric;

-- Bestellung merkt den Empfehlungscode und ob die Partnerbuchung erledigt ist (Wiederholung bei Fehlschlag).
alter table billing.crypto_payments add column if not exists partner_code text;
alter table billing.crypto_payments add column if not exists partner_booked_at timestamptz;
alter table billing.crypto_payments add column if not exists partner_result text;
create index if not exists crypto_payments_partner_open_idx on billing.crypto_payments (paid_at) where partner_code is not null and partner_booked_at is null and status = 'paid';

commit;
