// Wise Business Webhook-Empfänger (balances#credit / transfers#state-change).
// Prüft RSA-SHA256-Signatur (X-Signature-SHA256) gegen WISE_WEBHOOK_PUBLIC_KEY und markiert passende
// billing.wise_payments-Einträge idempotent als bezahlt. Nur echte Gutschriften schalten frei.
import { sql,refreshWhiteLabelEntitlement } from "../_shared/billing.ts";
import { bookOpenWisePartnerPayments } from "../_shared/wise-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";
import { extractWiseReference, verifyWiseSignature, wiseCreditKey } from "../_shared/wise.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  // Wises Test-Ping beim Anlegen ist unsigniert: nur bestätigen, nichts verarbeiten.
  if (req.headers.get("x-test-notification") === "true") return new Response("test_ok", { status: 200 });
  const pubKey = Deno.env.get("WISE_WEBHOOK_PUBLIC_KEY") || "";
  if (!pubKey) return new Response("wise_webhook_not_configured", { status: 503 });

  const sig = req.headers.get("x-signature-sha256") || "";
  const raw = await req.text();
  if (raw.length > 65536) return new Response("too_large", { status: 413 });

  const valid = await verifyWiseSignature(raw, sig, pubKey);
  if (!valid) return new Response("invalid_signature", { status: 401 });

  let evt: Record<string, unknown>;
  try {
    evt = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return new Response("invalid_json", { status: 400 });
  }

  const eventType = String(evt.event_type || "");
  if (eventType !== "balances#credit") {
    return new Response("ignored", { status: 200 });
  }

  const data = (evt.data && typeof evt.data === "object" ? evt.data : {}) as Record<string, unknown>;
  const currency = String(data.currency || "EUR").toUpperCase();
  const amountNum = Number(data.amount || 0);
  const amountCents = Math.round(amountNum * 100);
  const transferId = wiseCreditKey(data) || "";
  const ref = extractWiseReference(
    String(data.reference || data.payment_reference || data.description || raw),
  );
  if (!ref || currency !== "EUR" || amountCents <= 0) {
    // Gutschrift ohne Zuordnung: sichtbar protokollieren, damit sie manuell freigeschaltet werden kann.
    console.warn("Wise-Gutschrift ohne Referenz", currency, amountCents, transferId);
    return new Response("no_matching_reference", { status: 200 });
  }

  const payments=await sql()`select id,whitelabel_checkout_id,lang from billing.wise_payments where reference=${ref} and currency='EUR' and status in('pending','paid') limit 1`;
  const payment=payments[0];
  if(!payment){console.warn("Wise-Gutschrift ohne offene Zahlung",ref,amountCents,transferId);return new Response("no_matching_reference",{status:200});}
  if(payment.whitelabel_checkout_id){
    if(!transferId)return new Response("missing_transfer_id",{status:400});
    const fulfilled=await sql()`select billing.fulfill_whitelabel_wise(${payment.id}::uuid,${transferId},${amountCents},${payment.lang||'de'}) as license_id`;
    const owners=await sql()`select user_id from billing.whitelabel_licenses where id=${fulfilled[0].license_id}::uuid`;
    if(owners[0]?.user_id)await refreshWhiteLabelEntitlement(owners[0].user_id as string);
  }else await sql()`update billing.wise_payments set status='paid',wise_transfer_id=coalesce(wise_transfer_id,${transferId||null}),paid_at=coalesce(paid_at,now()) where id=${payment.id}::uuid and amount_cents<=${amountCents} and status='pending'`;

  // Partnerbuchung nach der Freischaltung; ein Fehler hier darf die Zahlung nie stören (der nächste Eingang bucht nach).
  try { await bookOpenWisePartnerPayments(pgPartnerStore()); } catch (e) { console.error("wise_partner_sweep_failed", String((e as Error).message || e)); }
  return new Response("ok", { status: 200 });
});
