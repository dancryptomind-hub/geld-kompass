-- LOCAL ONLY. Caller must open BEGIN, apply the two newsletter migrations and
-- finish with ROLLBACK. No provider requests; all identities are synthetic.
-- The local older WL schema needs stripe_paid_at added INSIDE that transaction.
create temporary table newsletter_results(label text);
create function pg_temp.newsletter_assert(condition boolean,label text) returns void
language plpgsql as $$ begin
 if condition is distinct from true then raise exception 'Newsletter assertion: %',label; end if;
 insert into newsletter_results values(label);
end $$;
do $$
declare uid uuid:=gen_random_uuid(); lid uuid; cid uuid; snapshot record;
 fixture_email text:='newsletter-rollback-fixture@example.invalid';
 de text:='Optional: Ich möchte monatlich Informationen und Angebote zu Rechnern und Lizenzen per E-Mail über Brevo erhalten. Ich willige in diesen Newsletter ein und bestätige meine Adresse in einer gesonderten E-Mail (Double-Opt-in). Ich kann mich jederzeit abmelden.';
 en text:='Optional: I would like monthly information and offers about calculators and licences by email via Brevo. I consent to receiving this newsletter and confirm my address in a separate email (double opt-in). I can unsubscribe at any time.';
begin
 insert into auth.users(id,email) values(uid,fixture_email);
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'unpaid identity is prospect');
 insert into billing.purchases(checkout_session_id,email,product,amount_total,currency,status)
 values('newsletter-rollback-purchase',fixture_email,'gk_workbook_de',0,'eur','paid');
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'zero-value paid purchase is not money');
 update billing.purchases set amount_total=999 where checkout_session_id='newsletter-rollback-purchase';
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'paid positive purchase qualifies');
 update billing.purchases set status='refunded' where checkout_session_id='newsletter-rollback-purchase';
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'refunded purchase does not qualify');
 update billing.purchases set status='paid',user_id=uid,email=null where checkout_session_id='newsletter-rollback-purchase';
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'purchase resolves auth.users email');
 delete from billing.purchases where checkout_session_id='newsletter-rollback-purchase';
 insert into billing.plus_checkouts(user_id,item,lang,trial_days,state)values(uid,'plus_yearly','de',7,'complete');
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'completed trial without paid_at is not money');
 update billing.plus_checkouts set paid_at=now() where user_id=uid;
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'paid_at after trial qualifies');
 update billing.plus_checkouts set blocked_status='disputed' where user_id=uid;
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'disputed pass excluded');
 update billing.plus_checkouts set state='pending',blocked_status=null where user_id=uid;
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'pending pass even with timestamp excluded');
 delete from billing.plus_checkouts where user_id=uid;
 insert into billing.subscriptions(stripe_subscription_id,user_id,stripe_customer_id,status,current_period_end)
 values('sub_NewsletterRollback',uid,'cus_NewsletterRollback','trialing',now()+interval '1 month');
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'subscription trial is not money');
 update billing.subscriptions set status='active' where user_id=uid;
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'active alone requires separate invoice proof');
 insert into billing.whitelabel_licenses(user_id,plan,provider,provider_reference,status,currency,domain_limit,current_period_end)
 values(uid,'professional','stripe','sub_NewsletterWLRollback','active','EUR',3,now()+interval '1 month') returning id into lid;
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'admin active licence without paid proof excluded');
 insert into billing.whitelabel_checkouts(user_id,provider,plan,currency,amount_cents,regular_amount_cents,domain_limit,state,provider_reference,stripe_paid_at)
 values(uid,'stripe','professional','EUR',7900,7900,3,'complete','sub_NewsletterWLRollback',now()) returning id into cid;
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'WL active plus signed payment marker qualifies');
 update billing.whitelabel_licenses set status='pending' where id=lid;
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'inactive WL with payment does not qualify');
 update billing.whitelabel_licenses set status='active',current_period_end=now()-interval '1 second' where id=lid;
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'expired WL with payment does not qualify');
 update billing.whitelabel_licenses set current_period_end=now()+interval '1 month',user_id=null,claim_email=fixture_email where id=lid;
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'WL guest claim email qualifies only with proof');
 delete from billing.whitelabel_checkouts where id=cid;
 update billing.whitelabel_licenses set provider='wise',provider_reference='newsletter-wise' where id=lid;
 insert into billing.wise_payments(reference,user_id,item,amount_cents,mode,status,paid_at,license_id)
 values('newsletter-rollback-wise',uid,'whitelabel_professional',7900,'bank_transfer','paid',now(),lid);
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'paid Wise licence proof qualifies');
 update billing.wise_payments set status='refunded' where reference='newsletter-rollback-wise';
 perform pg_temp.newsletter_assert(not newsletter_private.is_paying_customer(fixture_email),'refunded Wise proof excluded');
 update billing.whitelabel_licenses set provider='crypto',provider_reference='newsletter-crypto' where id=lid;
 insert into billing.crypto_payments(reference,email,item,amount_cents,asset,network,address,amount_units,decimals,amount_text,rate_eur,status,paid_at,expires_at,license_id)
 values('newsletter-rollback-crypto',fixture_email,'whitelabel_professional',7900,'USDT','solana','synthetic',79000000,6,'79',1,'paid',now(),now()+interval '1 hour',lid);
 perform pg_temp.newsletter_assert(newsletter_private.is_paying_customer(fixture_email),'paid crypto licence proof qualifies');
 insert into newsletter_private.subscribers(email,lang,status,confirm_hash,unsubscribe_hash,confirm_until,created_at,consent_text,consent_version,source)
 values(fixture_email,'de','pending',repeat('a',64),repeat('b',64),now()+interval '1 day','2000-01-01','client-forged','forged','forged');
 select * into snapshot from newsletter_private.subscribers s where s.email=fixture_email;
 perform pg_temp.newsletter_assert(snapshot.consent_text=de and snapshot.consent_version='website-check-newsletter-v1-2026-12-14' and snapshot.source='website-check' and snapshot.created_at=now(),'DE exact consent and server owned evidence');
 update newsletter_private.subscribers s set consent_text='changed',consent_version='changed',source='changed',created_at='2001-01-01',lang='en' where s.email=fixture_email;
 select * into snapshot from newsletter_private.subscribers s where s.email=fixture_email;
 perform pg_temp.newsletter_assert(snapshot.consent_text=de and snapshot.consent_version='website-check-newsletter-v1-2026-12-14' and snapshot.source='website-check' and snapshot.created_at=now() and snapshot.lang='de','immutable consent language text source version timestamp');
 insert into newsletter_private.subscribers(email,lang,status,confirm_hash,unsubscribe_hash,confirm_until)
 values('newsletter-english@example.invalid','en','pending',repeat('c',64),repeat('d',64),now()+interval '1 day');
 perform pg_temp.newsletter_assert((select consent_text=en from newsletter_private.subscribers where lang='en'),'EN exact displayed consent');
 perform pg_temp.newsletter_assert(not has_schema_privilege('anon','newsletter_private','usage') and not has_schema_privilege('authenticated','newsletter_private','usage'),'private schema inaccessible');
 perform pg_temp.newsletter_assert(not has_table_privilege('service_role','newsletter_private.subscribers','select') and not has_function_privilege('anon','newsletter_private.is_paying_customer(text)','execute'),'no public or service API data access');
 perform pg_temp.newsletter_assert((select bool_and(relrowsecurity) from pg_class where oid in ('newsletter_private.subscribers'::regclass,'newsletter_private.control'::regclass)),'RLS on both private tables');
end $$;
select count(*) as newsletter_sql_assertions_passed from newsletter_results;
