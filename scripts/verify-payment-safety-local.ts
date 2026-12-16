// Synthetic-only integration proof. Never accepts a remote database URL.
import { assertEquals } from 'jsr:@std/assert@1';
Deno.env.set('SUPABASE_DB_URL', 'postgresql://postgres:postgres@127.0.0.1:54322/postgres');
const { sql } = await import('../supabase/functions/_shared/billing.ts');
const { pgPartnerStore } = await import('../supabase/functions/_shared/whitelabel-partner-db.ts');
const { PartnerPilotEngine } = await import('../supabase/functions/_shared/whitelabel-partner.ts');
const db=sql(), tag=crypto.randomUUID(), code='qa-'+tag.slice(0,8), userId=crypto.randomUUID();
const evidence: Record<string, unknown> = {};
try {
  // Test the migration and health counterexamples in a rolled-back transaction.
  const rollback = new Error('proof_rollback');
  try {
    await db.begin(async tx => {
      await tx.unsafe(await Deno.readTextFile(new URL('../supabase/migrations/20261212120000_payment_health_safety.sql', import.meta.url)));
      const health = async () => (await tx`select billing.get_billing_health_summary(24) as h`)[0].h;
      const baseline=await health();
      const co=await tx`insert into billing.whitelabel_checkouts(user_id,provider,plan,currency,amount_cents,regular_amount_cents,domain_limit,state,provider_reference,stripe_paid_at)
        values(null,'stripe','professional','EUR',7900,7900,3,'pending',${'sub_'+tag},now()-interval '10 minutes') returning id`;
      assertEquals((await health()).missingPaidLicenses, baseline.missingPaidLicenses+1);
      await tx`insert into billing.whitelabel_checkouts(user_id,provider,plan,currency,amount_cents,regular_amount_cents,domain_limit,state)
        values(null,'stripe','professional','EUR',7900,7900,3,'failed')`;
      assertEquals((await health()).missingPaidLicenses, baseline.missingPaidLicenses+1);
      await tx`insert into billing.whitelabel_licenses(user_id,provider,provider_reference,plan,status,currency,domain_limit,claim_email)
        values(null,'stripe',${'sub_'+tag},'professional','active','EUR',3,'synthetic@example.test')`;
      assertEquals((await health()).missingPaidLicenses, baseline.missingPaidLicenses);
      const wh='evt_qa_'+tag;
      await tx`insert into billing.webhook_events(id,type,received_at) values(${wh},'qa.synthetic',now()-interval '10 minutes')`;
      assertEquals((await health()).pendingWebhooks, baseline.pendingWebhooks+1);
      await tx`update billing.webhook_events set processed_at=now() where id=${wh}`;
      assertEquals((await health()).pendingWebhooks, baseline.pendingWebhooks);
      await tx`select billing.run_billing_health_check()`;
      assertEquals((await tx`select count(*)::int as n from billing.billing_health_snapshot`)[0].n,1);
      await tx`update billing.billing_health_snapshot set checked_at=now()-interval '20 minutes'`;
      assertEquals((await health()).healthSchedulerStale,true);
      for (const role of ['anon','authenticated']) {
        const r=await tx`select has_function_privilege(${role},'billing.get_billing_health_summary(integer)','EXECUTE') as allowed`;
        assertEquals(r[0].allowed,false);
      }
      evidence.health={paidWithoutLicenseDetected:true,guestLicenseSuppressesAlert:true,failedPaymentIgnored:true,stuckWebhookDetected:true,snapshotWritten:true,staleScheduleDetected:true,publicAccessDenied:true,schedulerConfigured:(await health()).healthSchedulerConfigured};
      throw rollback;
    });
  } catch (error) { if(error!==rollback) throw error; }
  await db`insert into auth.users(id,email) values(${userId}::uuid,${code+'@example.test'})`;
  const partners=await db`insert into billing.whitelabel_partners(user_id,partner_code,display_name,contact_email,status,terms_accepted_at,terms_version)
    values(${userId}::uuid,${code},'Synthetic QA',${code+'@example.test'},'active',now(),'2026-12') returning id`;
  const partnerId=partners[0].id;
  const store=pgPartnerStore();
  const create=store.createReferral.bind(store);
  let count=0,release!:()=>void;
  const barrier=new Promise<void>(r=>release=r);
  store.createReferral=async input=> { if(++count===2)release(); await barrier; return create(input); };
  const engine=new PartnerPilotEngine(store,true);
  const common={partnerCodeRaw:code,stripeSubscriptionId:'sub_'+tag,stripeCustomerId:'cus_'+tag,plan:'professional' as const,currency:'EUR',livemode:false};
  const result=await Promise.all([
    engine.confirmLicenseActivation({...common,stripeEventId:'evt_checkout_'+tag,licenseId:null,licenseActive:true}),
    engine.recordInvoicePaid({...common,stripeEventId:'evt_invoice_'+tag,invoice:{id:'in_'+tag,status:'paid',currency:'eur',amount_paid:7900}}),
  ]);
  assertEquals(result[0].confirmed,true);assertEquals(result[1].booked,true);
  const rows=await db`select license_confirmed,payment_confirmed,paid_months_counted from billing.whitelabel_partner_referrals where partner_id=${partnerId}`;
  assertEquals(rows.length,1);assertEquals(rows[0].license_confirmed,true);assertEquals(rows[0].payment_confirmed,true);assertEquals(rows[0].paid_months_counted,1);
  const replay=await Promise.all(['a','b'].map(s=>engine.recordInvoicePaid({...common,stripeEventId:'evt_repeat_'+s+tag,invoice:{id:'in_'+tag,status:'paid',currency:'eur',amount_paid:7900}})));
  assertEquals(replay.every(r=>r.duplicate),true);
  assertEquals((await db`select count(*)::int as n from billing.whitelabel_partner_ledger where partner_id=${partnerId}`)[0].n,1);
  evidence.concurrentRealPostgres={bothSucceeded:true,referrals:1,commissions:1,bothConfirmed:true,replaysHarmless:true};
  console.log(JSON.stringify(evidence,null,2));
} finally {
  // Remove only this run's own synthetic rows, even on assertion failure.
  await db`delete from billing.whitelabel_partner_audit_log where partner_id in(select id from billing.whitelabel_partners where user_id=${userId}::uuid)`;
  await db`delete from billing.whitelabel_partner_ledger where partner_id in(select id from billing.whitelabel_partners where user_id=${userId}::uuid)`;
  await db`delete from billing.whitelabel_partner_referrals where partner_id in(select id from billing.whitelabel_partners where user_id=${userId}::uuid)`;
  await db`delete from billing.whitelabel_partners where user_id=${userId}::uuid`;
  await db`delete from auth.users where id=${userId}::uuid`;
  await db.end();
}
