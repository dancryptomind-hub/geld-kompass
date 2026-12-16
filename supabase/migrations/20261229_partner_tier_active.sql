-- Partner-Stufe nach AKTIVEN Kunden (Dan, 13.12.2026): Es zählen nur Kunden, deren bezahlter Zugang gerade läuft (Plus, Max,
-- Pässe, White-Label). Der Satz je Abschluss bleibt festgeschrieben und ändert sich nie rückwirkend.
-- whitelabel_partners.confirmed_customers_count bedeutet ab jetzt: aktive Kunden. Kündigungen wirken mit dem täglichen Lauf.
begin;
-- Der Rang ist jetzt die Stelle unter den AKTIVEN Kunden beim Abschluss und kann nach Kündigungen erneut vorkommen.
drop index if exists billing.whitelabel_partner_referrals_rank_uniq;
alter table billing.whitelabel_partner_referrals drop constraint if exists whitelabel_partner_referrals_rank_uniq;
create or replace function billing.partner_referral_active(p_ref text, p_now timestamptz default now())
returns boolean language sql stable security invoker set search_path = '' as $$
  select case
    when p_ref like 'pass:%' then exists (select 1 from billing.plus_checkouts c
      where c.payment_intent_id = substr(p_ref, 6) and c.state = 'complete' and c.blocked_status is null and c.access_until > p_now)
    when p_ref like 'crypto-sub:%:once:%' then exists (select 1 from billing.plus_checkouts c
      where c.checkout_session_id = 'crypto:' || split_part(p_ref, ':', 4) and c.state = 'complete' and c.blocked_status is null and c.access_until > p_now)
    when p_ref like 'wise-sub:%:once:%' then exists (select 1 from billing.wise_payments w
      where w.reference = split_part(p_ref, ':', 4) and w.status = 'paid'
        and w.paid_at + case w.item when 'plus_10y' then interval '10 years' when 'plus_5y' then interval '5 years' else interval '0' end > p_now)
    when p_ref like 'crypto-sub:%:plus' then exists (select 1 from billing.plus_checkouts c
      where c.user_id::text = split_part(p_ref, ':', 2) and c.item in ('plus_yearly', 'max_yearly') and c.state = 'complete'
        and c.blocked_status is null and c.access_until > p_now)
    when p_ref like 'crypto-sub:%' then exists (select 1 from billing.whitelabel_licenses l
      where l.user_id::text = split_part(p_ref, ':', 2) and l.provider = 'crypto' and l.status in ('active', 'past_due') and l.current_period_end > p_now)
    else exists (select 1 from billing.subscriptions s
        where s.stripe_subscription_id = p_ref and s.status in ('active', 'trialing', 'past_due')
          and (s.current_period_end is null or s.current_period_end > p_now - interval '3 days'))
      or exists (select 1 from billing.whitelabel_licenses l
        where l.provider_reference = p_ref and l.status in ('active', 'past_due')
          and (l.current_period_end is null or l.current_period_end > p_now - interval '3 days'))
  end
$$;
create or replace function billing.partner_active_customers(p_partner uuid, p_now timestamptz default now())
returns integer language sql stable security invoker set search_path = '' as $$
  select count(*)::int from billing.whitelabel_partner_referrals r
  where r.partner_id = p_partner and r.status = 'confirmed' and r.counts_for_tier
    and billing.partner_referral_active(r.stripe_subscription_id, p_now)
$$;
create or replace function billing.refresh_partner_active_counts(p_now timestamptz default now())
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  update billing.whitelabel_partners p set confirmed_customers_count = billing.partner_active_customers(p.id, p_now), updated_at = p_now
    where p.confirmed_customers_count is distinct from billing.partner_active_customers(p.id, p_now);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function billing.partner_referral_active(text, timestamptz) from public, anon, authenticated;
revoke execute on function billing.partner_active_customers(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function billing.refresh_partner_active_counts(timestamptz) from public, anon, authenticated;

create or replace function billing.confirm_due_partner_referrals(
  p_now timestamptz default now(),
  p_include_test boolean default false
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  rec record;
  next_rank integer;
  locked_bps integer;
  confirmed_n integer := 0;
begin
  perform billing.refresh_partner_active_counts(p_now);
  for rec in
    select r.id, r.partner_id, r.counts_for_tier, r.stripe_subscription_id
    from billing.whitelabel_partner_referrals r
    where r.status = 'pending_review'
      and r.payment_confirmed = true
      and r.license_confirmed = true
      and r.review_eligible_at is not null
      and r.review_eligible_at <= p_now
      and (p_include_test or r.is_test = false)
    order by r.first_paid_at asc, r.created_at asc
    for update of r
  loop
    -- Rang = aktive zahlende Kunden des Partners in diesem Moment (dieser Abschluss zählt mit, wenn er noch läuft).
    next_rank := greatest(billing.partner_active_customers(rec.partner_id, p_now)
      + case when rec.counts_for_tier and billing.partner_referral_active(rec.stripe_subscription_id, p_now) then 1 else 0 end, 1);
    locked_bps := billing.partner_effective_rate_bps(rec.partner_id, next_rank);
    update billing.whitelabel_partner_referrals
      set status = 'confirmed', confirmed_customer_rank = case when rec.counts_for_tier then next_rank else null end,
          locked_rate_bps = locked_bps, confirmed_at = p_now, updated_at = p_now
      where id = rec.id;
    update billing.whitelabel_partners
      set confirmed_customers_count = billing.partner_active_customers(rec.partner_id, p_now), updated_at = p_now
      where id = rec.partner_id;

    update billing.whitelabel_partner_ledger
      set rate_bps = locked_bps,
          commission_minor = case
            when entry_type = 'invoice_commission' then ((net_minor * locked_bps) + 5000) / 10000
            else -(((abs(net_minor) * locked_bps) + 5000) / 10000)
          end,
          status = 'approved',
          approved_at = p_now
      where referral_id = rec.id
        and status = 'pending';

    insert into billing.whitelabel_partner_audit_log (event_type, partner_id, referral_id, details)
    values ('referral_confirmed', rec.partner_id, rec.id, jsonb_build_object('rank', case when rec.counts_for_tier then next_rank else null end, 'locked_rate_bps', locked_bps, 'counts_for_tier', rec.counts_for_tier));

    confirmed_n := confirmed_n + 1;
  end loop;
  return confirmed_n;
end $$;
revoke execute on function billing.confirm_due_partner_referrals(timestamptz, boolean) from public, anon, authenticated;

select billing.refresh_partner_active_counts(now());
commit;
