-- Arbeitsbuch und Freiheits-Report bringen nur Provision, nie Stufenpunkte (Dan 13.12.2026). Nur additiv.
alter table billing.whitelabel_partner_referrals add column if not exists counts_for_tier boolean not null default true;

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
  for rec in
    select r.id, r.partner_id, r.counts_for_tier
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
    if rec.counts_for_tier then
      update billing.whitelabel_partners
        set confirmed_customers_count = confirmed_customers_count + 1,
            updated_at = p_now
        where id = rec.partner_id
        returning confirmed_customers_count into next_rank;
      locked_bps := billing.partner_effective_rate_bps(rec.partner_id, next_rank);
      update billing.whitelabel_partner_referrals
        set status = 'confirmed', confirmed_customer_rank = next_rank, locked_rate_bps = locked_bps,
            confirmed_at = p_now, updated_at = p_now
        where id = rec.id;
    else
      -- Zusatzprodukt: Satz der aktuellen Stufe, kein Rang, kein Stufenpunkt.
      select greatest(confirmed_customers_count, 1) into next_rank from billing.whitelabel_partners where id = rec.partner_id;
      locked_bps := billing.partner_effective_rate_bps(rec.partner_id, next_rank);
      update billing.whitelabel_partner_referrals
        set status = 'confirmed', confirmed_customer_rank = null, locked_rate_bps = locked_bps,
            confirmed_at = p_now, updated_at = p_now
        where id = rec.id;
    end if;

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
