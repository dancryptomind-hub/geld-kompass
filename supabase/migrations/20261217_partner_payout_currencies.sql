-- Auszahlungen nur in EUR, GBP und USD (Währung der Kundenzahlung, keine Umrechnung durch uns).
-- Provision in anderen Währungen (CHF, CAD) bleibt "freigegeben", bekommt aber keine Abrechnung, bis Dan etwas anderes entscheidet.
-- Zusätzlich: Länder, in die wir (noch) nicht auszahlen, lassen sich ohne Programmänderung sperren (Standard: keine).
begin;
alter table billing.whitelabel_partner_config add column if not exists payout_currencies text[] not null default array['EUR','GBP','USD'];
alter table billing.whitelabel_partner_config add column if not exists payout_blocked_countries text[] not null default array[]::text[];

create or replace function billing.issue_partner_statement(
  p_partner uuid, p_period text, p_currency text, p_include_test boolean, p_issued_by uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  cur text := upper(trim(p_currency)); min_m integer; end_ts timestamptz; total_m integer; cnt integer; carry integer;
  prof billing.whitelabel_partner_profiles%rowtype; par billing.whitelabel_partners%rowtype; sid uuid := gen_random_uuid();
  num text; lines_json jsonb; pay_cur text[]; blocked text[];
begin
  if p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'invalid_period_month'; end if;
  if cur not in ('EUR', 'GBP', 'CHF', 'USD', 'CAD') then raise exception 'invalid_currency'; end if;
  select * into par from billing.whitelabel_partners where id = p_partner for update;
  if par.id is null then raise exception 'partner_not_found'; end if;
  select min_payout_minor, payout_currencies, payout_blocked_countries into min_m, pay_cur, blocked from billing.whitelabel_partner_config where id = 'default';
  min_m := coalesce(min_m, 2500);
  if not (cur = any (coalesce(pay_cur, array['EUR','GBP','USD']))) then return jsonb_build_object('status', 'currency_not_payable', 'currency', cur); end if;
  end_ts := (p_period || '-01')::date + interval '1 month';

  select coalesce(sum(commission_minor), 0)::integer, count(*)::integer,
         coalesce(sum(commission_minor) filter (where coalesce(approved_at, created_at) < (p_period || '-01')::date), 0)::integer
    into total_m, cnt, carry
    from billing.whitelabel_partner_ledger
    where partner_id = p_partner and currency = cur and status = 'approved' and payout_id is null and statement_id is null
      and coalesce(approved_at, created_at) < end_ts and (p_include_test or is_test = false);
  if cnt = 0 then return jsonb_build_object('status', 'no_entries'); end if;
  if total_m < min_m then return jsonb_build_object('status', 'below_minimum', 'total_minor', total_m, 'min_minor', min_m, 'entry_count', cnt); end if;
  select * into prof from billing.whitelabel_partner_profiles where partner_id = p_partner;
  if prof.partner_id is null then return jsonb_build_object('status', 'profile_missing', 'total_minor', total_m); end if;
  if prof.country = any (coalesce(blocked, array[]::text[])) then return jsonb_build_object('status', 'country_blocked', 'country', prof.country, 'total_minor', total_m); end if;

  select jsonb_agg(jsonb_build_object(
      'entry_id', l.id, 'date', to_char(coalesce(l.approved_at, l.created_at) at time zone 'UTC', 'YYYY-MM-DD'),
      'kind', l.entry_type, 'plan', r.plan, 'interval', l.billing_interval, 'customer', 'K-' || upper(substr(l.referral_id::text, 1, 8)),
      'net_minor', l.net_minor, 'rate_bps', l.rate_bps, 'commission_minor', l.commission_minor,
      'provider', l.payment_provider, 'payment_ref', l.payment_ref, 'fx_asset', l.fx_asset, 'fx_rate_eur', l.fx_rate_eur, 'note', l.note
    ) order by coalesce(l.approved_at, l.created_at), l.id)
    into lines_json
    from billing.whitelabel_partner_ledger l join billing.whitelabel_partner_referrals r on r.id = l.referral_id
    where l.partner_id = p_partner and l.currency = cur and l.status = 'approved' and l.payout_id is null and l.statement_id is null
      and coalesce(l.approved_at, l.created_at) < end_ts and (p_include_test or l.is_test = false);

  num := billing.next_partner_document_number(case when p_include_test then 'GK-PT' else 'GK-P' end, split_part(p_period, '-', 1)::integer);
  insert into billing.whitelabel_partner_statements (id, statement_number, partner_id, period_month, currency, total_minor, entry_count, carryover_in_minor,
      partner_snapshot, lines, is_test, issued_by)
    values (sid, num, p_partner, p_period, cur, total_m, cnt, greatest(carry, 0),
      jsonb_build_object('partner_code', par.partner_code, 'display_name', par.display_name, 'kind', prof.kind, 'legal_name', prof.legal_name,
        'company_name', prof.company_name, 'street', prof.street, 'postal_code', prof.postal_code, 'city', prof.city, 'country', prof.country,
        'tax_id', prof.tax_id, 'vat_registered', prof.vat_registered, 'lang', prof.lang),
      lines_json, p_include_test, p_issued_by);
  update billing.whitelabel_partner_ledger set statement_id = sid
    where partner_id = p_partner and currency = cur and status = 'approved' and payout_id is null and statement_id is null
      and coalesce(approved_at, created_at) < end_ts and (p_include_test or is_test = false);
  insert into billing.whitelabel_partner_outbox (event_key, partner_id, template, payload)
    values ('statement:' || sid::text, p_partner, 'statement_issued', jsonb_build_object('statement_number', num, 'currency', cur, 'total_minor', total_m, 'period_month', p_period))
    on conflict (event_key) do nothing;
  insert into billing.whitelabel_partner_audit_log (event_type, partner_id, actor_user_id, details)
    values ('statement_issued', p_partner, p_issued_by, jsonb_build_object('statement_id', sid, 'number', num, 'currency', cur, 'total_minor', total_m, 'entry_count', cnt));
  return jsonb_build_object('status', 'issued', 'statement_id', sid, 'statement_number', num, 'total_minor', total_m, 'entry_count', cnt);
end $$;
revoke execute on function billing.issue_partner_statement(uuid, text, text, boolean, uuid) from public, anon, authenticated;
commit;
