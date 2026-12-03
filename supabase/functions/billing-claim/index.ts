// Angemeldete Konten übernehmen ein ohne Konto bezahltes Plus-Abo:
// (a) per Kaufbeleg (Checkout-Session der Danke-Seite, auf demselben Gerät gemerkt) — unabhängig von der Konto-E-Mail,
// (b) sonst über die Zahlungs-E-Mail = bestätigte Konto-E-Mail.
import { HttpError, handle, json, rateLimit, readJson, refreshEntitlement, sql, stripe, userFrom } from "../_shared/billing.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const user = await userFrom(req);
  if (!user || !user.email_confirmed_at) throw new HttpError(401, "login_required");
  await rateLimit(req, "billing_claim", 30, 600, user.id);
  let body: Record<string, unknown> = {};
  try { body = await readJson(req); } catch { body = {}; }
  let claimed = 0;
  const sid = typeof body.session_id === "string" ? body.session_id : "";
  if (sid) {
    if (!/^cs_live_[A-Za-z0-9]{20,}$/.test(sid)) throw new HttpError(400, "bad_session");
    const s = await stripe().checkout.sessions.retrieve(sid);
    const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
    if (s.mode === "subscription" && s.status === "complete" && s.metadata?.gk_guest === "1" && sub) {
      const r = await sql()`update billing.subscriptions set user_id = ${user.id}::uuid, updated_at = now()
        where stripe_subscription_id = ${sub} and user_id is null returning stripe_customer_id`;
      if (r[0]) {
        claimed++;
        if (r[0].stripe_customer_id) await sql()`insert into billing.customers(user_id, stripe_customer_id) values (${user.id}::uuid, ${r[0].stripe_customer_id}) on conflict (user_id) do nothing`;
      }
    }
  }
  const rows = await sql()`select billing.claim_plus_subscriptions(${user.id}::uuid) as n`;
  claimed += Number(rows[0]?.n) || 0;
  if (claimed > 0) await refreshEntitlement(user.id);
  return json(req, { claimed });
}));
