// GET ?session_id=cs_… → Kaufstatus für die Danke-Seite. Freischaltung passiert NUR im Webhook; hier wird nur gelesen.
// Bezahltes Arbeitsbuch: zeitlich begrenzter Download-Link aus dem privaten Speicher „downloads“.
import { handle, json, HttpError, rateLimit, sql, admin, stripe } from "../_shared/billing.ts";

import { whiteLabelCheckoutStatus } from "../_shared/whitelabel-checkout-status.ts";

const FILES: Record<string, string> = { gk_workbook_de: "arbeitsbuch-de.pdf" };

Deno.serve(handle(async (req) => {
  if (req.method !== "GET") throw new HttpError(405, "method_not_allowed");
  await rateLimit(req, "status", 60, 600);
  const id = new URL(req.url).searchParams.get("session_id") || "";
  const sandbox = Deno.env.get("WHITELABEL_SANDBOX") === "1" && /^(sk|rk|rkcs)_test_/.test(Deno.env.get("STRIPE_SECRET_KEY") || "");
  if (!/^cs_(live|test)_[A-Za-z0-9]{20,}$/.test(id) || (id.startsWith("cs_test_") && !sandbox)) {
    throw new HttpError(400, "bad_session");
  }
  if (sandbox && id.startsWith("cs_live_")) throw new HttpError(400, "bad_session");
  const rows = await sql()`select product, status from billing.purchases where checkout_session_id = ${id}`;
  if (!rows[0]) {
    const pass = await sql()`select item, state, blocked_status, access_until, trial_days from billing.plus_checkouts where checkout_session_id = ${id}`;
    if (pass[0]?.access_until) {
      return json(req, { kind: "plus", status: pass[0].blocked_status ? pass[0].blocked_status : (new Date(pass[0].access_until as string).getTime() > Date.now() ? "active" : "expired") });
    }
    const s = await stripe().checkout.sessions.retrieve(id);
    const wlStatus = whiteLabelCheckoutStatus(s);
    if (wlStatus) return json(req, { kind: "whitelabel", status: wlStatus });
    if (id.startsWith("cs_test_")) throw new HttpError(404, "not_found");
    if (s.mode === "subscription") {
      const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
      const live = sub ? await sql()`select status from billing.subscriptions where stripe_subscription_id = ${sub}` : [];
      return json(req, { kind: "plus", ...(s.metadata?.gk_item?.startsWith("max_") ? { tier: "max" } : {}), guest: s.metadata?.gk_guest === "1", trialDays: Number(pass[0]?.trial_days) || 0, status: live[0]?.status || (s.status === "complete" ? "processing" : s.status) });
    }
    if (["plus_5y", "plus_10y"].includes(s.metadata?.gk_item || "")) {
      return json(req, { kind: "plus", status: pass[0]?.blocked_status ? pass[0].blocked_status : (pass[0]?.state === "complete" ? "active" : (s.status === "complete" ? "processing" : s.status)) });
    }
    throw new HttpError(404, "not_found");
  }
  const p = rows[0], out: Record<string, unknown> = { kind: p.product, status: p.status };
  if (p.status === "paid" && FILES[p.product as string]) {
    const { data, error } = await admin().storage.from("downloads").createSignedUrl(FILES[p.product as string], 3600, { download: true });
    out.download = error ? null : data?.signedUrl;
    if (error) out.note = "file_missing";
  }
  return json(req, out);
}));
