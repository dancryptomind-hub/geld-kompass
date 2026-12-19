-- Partner-Provision auch für Wise-Zahlungen (5-/10-Jahres-Pakete). Nur additiv.
alter table billing.wise_payments add column if not exists partner_code text;
alter table billing.wise_payments add column if not exists partner_campaign text;
alter table billing.wise_payments add column if not exists partner_booked_at timestamptz;
alter table billing.wise_payments add column if not exists partner_result text;
create index if not exists wise_payments_partner_open_idx on billing.wise_payments (paid_at) where partner_code is not null and partner_booked_at is null and status = 'paid';
alter table billing.whitelabel_partner_ledger drop constraint if exists whitelabel_partner_ledger_payment_provider_check;
alter table billing.whitelabel_partner_ledger add constraint whitelabel_partner_ledger_payment_provider_check check (payment_provider in ('stripe','crypto','wise'));
