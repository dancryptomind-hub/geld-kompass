// Never accepts external connection strings or customer data.
import postgres from 'npm:postgres@3.4.5';
import {assertEquals,assert} from 'jsr:@std/assert@1';
const db=postgres('postgresql://postgres:postgres@127.0.0.1:54322/postgres',{prepare:false,max:3,connect_timeout:5});
const schema='qa_alert_'+crypto.randomUUID().replaceAll('-','');
const a='a'.repeat(64),b='b'.repeat(64),ok='c'.repeat(64);
const evidence:Record<string,boolean>={};
try{
 await db.unsafe(`create schema ${schema}`);
 const migration=await Deno.readTextFile(new URL('../supabase/migrations/20261212154000_billing_alert_notifications.sql',import.meta.url));
 await db.unsafe(migration.split('-- Copy existing mail cron credentials')[0].replaceAll('billing.',`${schema}.`));
 const claim=async(fp:string,status='alert')=>(await db.unsafe(`select ${schema}.claim_billing_alert('live',$1,$2) as token`,[fp,status]))[0].token as string|null;
 const finish=async(t:string,success:boolean)=>(await db.unsafe(`select ${schema}.finish_billing_alert('live',$1::uuid,$2,'qa-result') as done`,[t,success]))[0].done;
 assertEquals(await claim(ok,'ok'),null);evidence.healthyDoesNotEmail=true;
 const claims=await Promise.all([claim(a),claim(a)]);assertEquals(claims.filter(Boolean).length,1);evidence.concurrentSingleClaim=true;
 const token=claims.find(Boolean)!;assertEquals(await finish(crypto.randomUUID(),true),false);evidence.wrongTokenCannotFinish=true;
 assertEquals(await finish(token,false),true);assertEquals(await claim(a),null);evidence.failureBackoff=true;
 await db.unsafe(`update ${schema}.billing_alert_delivery set next_attempt_at=now()-interval '1 second'`);
 assertEquals(await claim(a),token);evidence.retryKeepsIdempotencyKey=true;
 assertEquals(await finish(token,true),true);assertEquals(await claim(a),null);evidence.unchangedSuppressed=true;
 const next=await claim(b);assert(next);await finish(next,true);evidence.changedIncidentImmediate=true;
 await db.unsafe(`update ${schema}.billing_alert_delivery set sent_at=now()-interval '25 hours'`);
 const reminder=await claim(b);assert(reminder);await finish(reminder,true);evidence.dailyReminder=true;
 const recovery=await claim(ok,'ok');assert(recovery);await finish(recovery,true);assertEquals(await claim(ok,'ok'),null);evidence.recoveryOnce=true;
 for(const role of ['anon','authenticated']){
  const [r]=await db`select has_table_privilege(${role},${schema+'.billing_alert_delivery'},'select') as can_read,has_function_privilege(${role},${schema+'.claim_billing_alert(text,text,text)'},'execute') as can_claim`;
  assertEquals(r.can_read,false);assertEquals(r.can_claim,false);
 }evidence.publicAccessDenied=true;
 console.log(JSON.stringify(evidence,null,2));
}finally{await db.unsafe(`drop schema if exists ${schema} cascade`);await db.end();}
