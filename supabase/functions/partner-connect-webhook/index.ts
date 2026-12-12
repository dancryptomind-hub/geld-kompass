// Stripe-Ereignisse zur Partner-Auszahlung (Überweisung zurückgebucht, Auszahlung angekommen/fehlgeschlagen, Konto geändert).
// Eigene Signatur (STRIPE_CONNECT_WEBHOOK_SECRET). Ohne Schalter antwortet die Funktion 503 und tut nichts.
import { stripe } from "../_shared/billing.ts";
import { applyConnectEvent, connectEnvEnabled } from "../_shared/partner-connect.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  // Zwei Ziele bei Stripe, je eigenes Geheimnis: Snapshot (v1: transfer.*, payout.*) und Thin (v2: Konto-Änderungen).
  const secrets = [Deno.env.get("STRIPE_CONNECT_WEBHOOK_SECRET"), Deno.env.get("STRIPE_CONNECT_THIN_WEBHOOK_SECRET")].filter(Boolean) as string[];
  if (!connectEnvEnabled() || !secrets.length) return new Response("not_enabled", { status: 503 });
  const raw = await req.text();
  const sig = req.headers.get("stripe-signature") || "";
  let ev: { type: string; account?: string; data?: { object?: Record<string, unknown> }; related_object?: { id?: string } };
  let parsed: typeof ev | null = null;
  for (const secret of secrets) { try { parsed = await stripe().webhooks.constructEventAsync(raw, sig, secret) as unknown as typeof ev; break; } catch { /* nächstes Geheimnis */ } }
  if (!parsed) return new Response("invalid_signature", { status: 400 });
  ev = parsed;
  try {
    const done = await applyConnectEvent(ev);
    return Response.json({ ok: true, done });
  } catch (e) {
    console.error("partner_connect_webhook_failed", String((e as Error).message || e));
    return new Response("error", { status: 500 });
  }
});
