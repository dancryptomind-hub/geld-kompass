-- Auszahlungswährung per Schalter: 'usd' (Standard, Variante A: immer USD überweisen, Kurs wird am Beleg festgehalten)
-- oder 'local' (Variante C: Überweisung in der Währung des Belegs, braucht Guthaben in dieser Währung, z. B. durch Mehrwährungs-Abrechnung bei Stripe).
begin;
alter table billing.whitelabel_partner_config add column if not exists payout_currency_mode text not null default 'usd' check (payout_currency_mode in ('usd', 'local'));
-- Feste Kurse (z. B. {"EURUSD": 1.08}) überstimmen den Online-Kurs; leer = Referenzkurs der Europäischen Zentralbank über frankfurter.dev.
alter table billing.whitelabel_partner_config add column if not exists payout_fx_rates jsonb not null default '{}'::jsonb;
alter table billing.whitelabel_partner_statements add column if not exists payout_currency text;
alter table billing.whitelabel_partner_statements add column if not exists payout_amount_minor integer;
alter table billing.whitelabel_partner_statements add column if not exists payout_fx_rate numeric;
commit;
