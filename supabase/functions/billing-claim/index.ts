// Angemeldete Konten übernehmen ein ohne Konto bezahltes Plus-Abo (Adresse der Zahlung = bestätigte Adresse des Kontos).
import { HttpError, handle, json, rateLimit, refreshEntitlement, sql, userFrom } from "../_shared/billing.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const user = await userFrom(req);
  if (!user || !user.email_confirmed_at) throw new HttpError(401, "login_required");
  await rateLimit(req, "billing_claim", 30, 600, user.id);
  const rows = await sql()`select billing.claim_plus_subscriptions(${user.id}::uuid) as n`;
  const claimed = Number(rows[0]?.n) || 0;
  if (claimed > 0) await refreshEntitlement(user.id);
  return json(req, { claimed });
}));
