// POST { reference, amount_cents, refund_key } mit Kopfzeile x-admin-token (WISE_ADMIN_TOKEN).
// Erstattung einer Wise-Zahlung: Zahlung auf 'refunded' (bei Vollbetrag) und Partner-Minusbuchung.
// Ohne gesetztes WISE_ADMIN_TOKEN antwortet die Funktion 503 und tut nichts.
import { sql } from "../_shared/billing.ts";
import { bookWisePartnerRefund } from "../_shared/wise-partner.ts";
import { isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  const token = Deno.env.get("WISE_ADMIN_TOKEN") || "";
  if (token.length < 24) return new Response("wise_refund_not_configured", { status: 503 });
  if (!same(req.headers.get("x-admin-token") || "", token)) return new Response("forbidden", { status: 403 });
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return new Response("invalid_json", { status: 400 }); }
  const reference = String(body.reference || ""), key = String(body.refund_key || "");
  const cents = Number(body.amount_cents);
  if (!/^GK-WISE-[A-Z0-9]{2,6}-[0-9A-F]{8}$/.test(reference) || !/^[A-Za-z0-9_-]{1,40}$/.test(key) || !Number.isInteger(cents) || cents <= 0) return new Response("invalid_input", { status: 400 });
  const rows = await sql()`select amount_cents,status,partner_code from billing.wise_payments where reference=${reference}`;
  const p = rows[0];
  if (!p || p.status !== "paid" && p.status !== "refunded") return new Response("not_paid", { status: 404 });
  if (cents > Number(p.amount_cents)) return new Response("amount_too_high", { status: 400 });
  if (cents === Number(p.amount_cents)) await sql()`update billing.wise_payments set status='refunded' where reference=${reference}`;
  const res = p.partner_code ? await bookWisePartnerRefund(reference, cents, key, pgPartnerStore(), isPartnerSandboxAllowed()) : { adjusted: false, reason: "no_partner" };
  return new Response(JSON.stringify({ adjusted: res.adjusted, reason: res.reason || null }), { status: 200, headers: { "content-type": "application/json" } });
});
