-- (1) Provision auf 5-/10-Jahres-Einmalpakete (App-Abo Plus): neue Laufzeit-Art 'once'. (2) Auszahlungswährung ab jetzt in der Belegwährung ('local'),
-- weil im Live-Konto Mehrwährungs-Abrechnung (USD + EUR + GBP) eingeschaltet ist. Beide Punkte rein additiv.
begin;
alter table billing.whitelabel_partner_referrals drop constraint if exists whitelabel_partner_referrals_billing_interval_check;
alter table billing.whitelabel_partner_referrals add constraint whitelabel_partner_referrals_billing_interval_check check (billing_interval in ('month','year','once'));
alter table billing.whitelabel_partner_ledger drop constraint if exists whitelabel_partner_ledger_billing_interval_check;
alter table billing.whitelabel_partner_ledger add constraint whitelabel_partner_ledger_billing_interval_check check (billing_interval in ('month','year','once'));
alter table billing.whitelabel_partner_config alter column payout_currency_mode set default 'local';
update billing.whitelabel_partner_config set payout_currency_mode = 'local' where id = 'default';
commit;
