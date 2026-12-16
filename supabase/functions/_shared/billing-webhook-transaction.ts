import type postgres from "npm:postgres@3.4.5";

export type EventResult = "ok" | "busy" | "duplicate";

// DB work and the processed marker either commit together or both roll back.
export async function handleBillingEventOnce(
  db: postgres.Sql,
  event: { id: string; type: string },
  apply: (tx: postgres.TransactionSql) => Promise<void>,
  observe?: (tx: postgres.TransactionSql) => Promise<void>,
): Promise<EventResult> {
  // Durable observation only: keep payment/failure monitoring useful even when fulfillment rolls back.
  await db.begin(async (tx) => {
    await tx`insert into billing.webhook_events (id, type) values (${event.id}, ${event.type}) on conflict (id) do nothing`;
    await observe?.(tx);
  });
  return await db.begin(async (tx): Promise<EventResult> => {
    const lock = await tx`select pg_try_advisory_xact_lock(hashtextextended(${"billing:stripe:event:" + event.id}, 0)) as acquired`;
    if (!lock[0]?.acquired) return "busy";
    const seen = await tx`select processed_at from billing.webhook_events where id = ${event.id}`;
    if (seen[0]?.processed_at) return "duplicate";
    await apply(tx);
    await tx`update billing.webhook_events set processed_at = now() where id = ${event.id}`;
    return "ok";
  });
}
