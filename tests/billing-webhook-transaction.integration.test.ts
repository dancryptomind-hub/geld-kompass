import postgres from "npm:postgres@3.4.5";
import { handleBillingEventOnce } from "../supabase/functions/_shared/billing-webhook-transaction.ts";

const url = Deno.env.get("BILLING_FIXTURE_DB_URL");
if (!url || new URL(url).hostname !== "127.0.0.1" || new URL(url).pathname !== "/billing_webhook_fixture") {
  throw new Error("Tests require an explicitly isolated localhost billing_webhook_fixture database");
}
function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`Expected ${expected}, received ${actual}`);
}

Deno.test("parallel delivery and replay commit once; failures retain the observation and retry", async () => {
  const db = postgres(url, { max: 3, prepare: false, connect_timeout: 5 });
  try {
    await db`create schema if not exists billing`;
    await db`create table if not exists billing.webhook_events (id text primary key, type text not null, processed_at timestamptz)`;
    await db`create table if not exists billing.test_effects (event_id text primary key, value integer not null)`;
    await db`create table if not exists billing.test_observed (event_id text primary key)`;
    const event = { id: crypto.randomUUID(), type: "fixture.paid" };
    const retryEvent = { ...event, id: crypto.randomUUID() };
    const write = (tx: postgres.TransactionSql, eventId: string) => tx`insert into billing.test_effects values (${eventId}, 1)`;
    const ready = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const first = handleBillingEventOnce(db, event, async (tx) => {
      await write(tx, event.id);
      ready.resolve();
      await resume.promise;
    });
    await Promise.race([ready.promise, first.then(() => { throw new Error("first delivery never reached the fixture"); })]);
    try {
      equal(await handleBillingEventOnce(db, event, async () => { throw new Error("concurrent duplicate executed"); }), "busy");
    } finally {
      resume.resolve();
      equal(await first, "ok");
    }
    equal(await handleBillingEventOnce(db, event, async () => { throw new Error("completed duplicate executed"); }), "duplicate");
    equal((await db`select count(*)::int as n from billing.test_effects where event_id = ${event.id}`)[0].n, 1);

    const error = await handleBillingEventOnce(db, retryEvent, async (tx) => {
      await write(tx, retryEvent.id);
      throw new Error("fixture_transient_error");
    }, async (tx) => {
      await tx`insert into billing.test_observed values (${retryEvent.id})`;
    }).then(() => null, (e: Error) => e.message);
    equal(error, "fixture_transient_error");
    equal((await db`select count(*)::int as n from billing.test_observed where event_id = ${retryEvent.id}`)[0].n, 1);
    equal((await db`select count(*)::int as n from billing.test_effects where event_id = ${retryEvent.id}`)[0].n, 0);
    equal((await db`select count(*)::int as n from billing.webhook_events where id = ${retryEvent.id} and processed_at is null`)[0].n, 1);
    equal(await handleBillingEventOnce(db, retryEvent, async (tx) => { await write(tx, retryEvent.id); }), "ok");
    equal((await db`select count(*)::int as n from billing.test_effects where event_id = ${retryEvent.id}`)[0].n, 1);
  } finally {
    await db.end({ timeout: 5 });
  }
});
