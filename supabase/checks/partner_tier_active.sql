-- Prüfung: Partner-Stufe zählt nur aktive Kunden, festgeschriebene Sätze bleiben. Läuft in einer Transaktion und rollt alles zurück.
-- Aufruf (nur Test-/Lokaldatenbank): psql -v ON_ERROR_STOP=1 -f supabase/checks/partner_tier_active.sql
begin;
create temp table t (partner uuid, uid uuid) on commit drop;
insert into t select gen_random_uuid(), id from auth.users limit 1;
insert into billing.whitelabel_partners(id, user_id, partner_code, display_name, contact_email, status)
  select partner, uid, 'tier-check-' || substr(partner::text, 1, 8), 'Tier Check', 'tier-check@example.test', 'active' from t;
create function pg_temp.kunde(p_ref text) returns void language sql as $$
  insert into billing.whitelabel_partner_referrals(partner_id, partner_code, company_key, stripe_customer_id, stripe_subscription_id, customer_email_hash, plan, currency,
    status, payment_confirmed, license_confirmed, review_eligible_at, first_paid_at, is_test)
  select partner, 'tier-check', 'key:' || p_ref, 'cus:' || p_ref, p_ref, 'h', 'plus', 'EUR', 'pending_review', true, true, now() - interval '1 day', now() - interval '31 days', true from pg_temp.t
$$;
create function pg_temp.abo(p_ref text) returns void language sql as $$
  insert into billing.subscriptions(stripe_subscription_id, user_id, stripe_customer_id, status, price_lookup_key, interval, current_period_end)
  select p_ref, uid, 'cus:' || p_ref, 'active', 'gk_plus_monthly_v2_eur', 'month', now() + interval '20 days' from pg_temp.t
$$;
create function pg_temp.soll(p_name text, p_ist bigint, p_soll bigint) returns void language plpgsql as $$
begin
  if p_ist is distinct from p_soll then raise exception 'FEHLER %: % statt %', p_name, p_ist, p_soll; end if;
  raise notice 'ok %: %', p_name, p_ist;
end $$;

-- 26 laufende Abos: Stufe 2 (12 %) ab dem 26. Kunden.
select count(pg_temp.abo('sub_tc_' || i)), count(pg_temp.kunde('sub_tc_' || i)) from generate_series(1, 26) i;
select billing.confirm_due_partner_referrals(now(), true);
select pg_temp.soll('26 aktive Kunden', confirmed_customers_count, 26) from billing.whitelabel_partners, pg_temp.t where id = partner;
select pg_temp.soll('Satz des 26. Abschlusses (bps)', max(locked_rate_bps), 1200) from billing.whitelabel_partner_referrals, pg_temp.t where partner_id = partner;

-- 5 kündigen: Stufe fällt für neue Abschlüsse, alte Sätze bleiben.
update billing.subscriptions set status = 'canceled' where stripe_subscription_id in (select 'sub_tc_' || i from generate_series(1, 5) i);
select billing.refresh_partner_active_counts(now());
select pg_temp.soll('nach 5 Kündigungen', confirmed_customers_count, 21) from billing.whitelabel_partners, pg_temp.t where id = partner;
select pg_temp.abo('sub_tc_neu'), pg_temp.kunde('sub_tc_neu');
select billing.confirm_due_partner_referrals(now(), true);
select pg_temp.soll('neuer Abschluss wieder Stufe 1 (bps)', locked_rate_bps, 1000) from billing.whitelabel_partner_referrals where stripe_subscription_id = 'sub_tc_neu';
select pg_temp.soll('neuer Rang', confirmed_customer_rank, 22) from billing.whitelabel_partner_referrals where stripe_subscription_id = 'sub_tc_neu';
select pg_temp.soll('26. Abschluss unverändert (bps)', locked_rate_bps, 1200) from billing.whitelabel_partner_referrals where stripe_subscription_id = 'sub_tc_26';
select pg_temp.soll('gekündigter Abschluss behält seinen Satz', count(*), 5) from billing.whitelabel_partner_referrals where stripe_subscription_id in (select 'sub_tc_' || i from generate_series(1, 5) i) and status = 'confirmed' and locked_rate_bps = 1000;

-- Pässe: laufend zählt, erstattet oder abgelaufen nicht. Krypto-Jahr und Wise-Paket ebenso.
insert into billing.plus_checkouts(user_id, item, lang, trial_days, state, checkout_session_id, payment_intent_id, paid_at, access_until)
  select uid, 'plus_5y', 'de', 0, 'complete', x.s, x.p, now(), now() + x.d from pg_temp.t,
  (values ('tc:a', 'pi_tc_a', interval '5 years'), ('tc:b', 'pi_tc_b', interval '-1 day'), ('crypto:GKC-TC1', 'crypto:tx1', interval '5 years')) x(s, p, d);
insert into billing.wise_payments(reference, user_id, item, amount_cents, currency, mode, status, lang, paid_at)
  select 'GK-WISE-P5Y-TC', uid, 'plus_5y', 14900, 'EUR', 'bank_transfer', 'paid', 'de', now() from pg_temp.t;
select pg_temp.soll('Pass läuft', billing.partner_referral_active('pass:pi_tc_a')::int, 1);
select pg_temp.soll('Pass abgelaufen', billing.partner_referral_active('pass:pi_tc_b')::int, 0);
update billing.plus_checkouts set blocked_status = 'refunded' where checkout_session_id = 'tc:a';
select pg_temp.soll('Pass erstattet', billing.partner_referral_active('pass:pi_tc_a')::int, 0);
select pg_temp.soll('Krypto-Paket läuft', billing.partner_referral_active('crypto-sub:x:once:GKC-TC1')::int, 1);
select pg_temp.soll('Wise-Paket läuft', billing.partner_referral_active('wise-sub:x:once:GK-WISE-P5Y-TC')::int, 1);
select pg_temp.soll('Wise-Paket nach 6 Jahren', billing.partner_referral_active('wise-sub:x:once:GK-WISE-P5Y-TC', now() + interval '6 years')::int, 0);
select pg_temp.soll('Krypto-Jahr (Passzeile Max)', billing.partner_referral_active('crypto-sub:' || uid::text || ':plus')::int, 0) from pg_temp.t;
select pg_temp.soll('unbekannt zählt nie', billing.partner_referral_active('sub_gibt_es_nicht')::int, 0);
rollback;
