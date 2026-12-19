// Stripe-Webhook: einzige Quelle der Wahrheit für Freischaltung, Verlängerung, Kündigung, Erstattung, Streitfall und Betrugswarnung.
// Signatur wird geprüft, jedes Ereignis nur einmal verarbeitet (billing.webhook_events).
import type Stripe from "npm:stripe@23.1.0";
import { purchaseProduct, whiteLabelSubscription, paidWhiteLabelCheckout } from "../_shared/fulfillment-policy.ts";
import { isPrivatePlusSubscription } from "../../../whitelabel-policy.mjs";
import { stripe, cryptoProvider, sql, syncSubscription, syncWhiteLabelSubscription, refreshEntitlement, refreshWhiteLabelEntitlement } from "../_shared/billing.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";
import { isOneTimeItem, oneTimeNetMinor, oneTimeNote, countsForTier } from "../../../whitelabel-partner-policy.mjs";

async function setPurchase(pi: string | null | undefined, status: string) {
  if (!pi) return;
  await sql()`select billing.block_payment(${pi}, ${status})`;
  const affected = await sql()`select user_id from billing.plus_checkouts where payment_intent_id = ${pi}`;
  for (const r of affected) if (r.user_id) await refreshEntitlement(r.user_id as string);
}
async function fulfill(s: Stripe.Checkout.Session) {
  const intent = s.metadata?.gk_intent || s.metadata?.gk_plus_intent || s.metadata?.gk_wl_intent || "";
  if (s.mode === "subscription") {
    const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
    if (sub) {
      // Record the signed payment before fulfillment, so a failure cannot hide a paid purchase.
      const paidCheckout=paidWhiteLabelCheckout(s);
      if (paidCheckout) {
        await sql()`update billing.whitelabel_checkouts set stripe_paid_at=coalesce(stripe_paid_at,now()),provider_reference=${sub}
          where id=${paidCheckout.intentId}::uuid and provider='stripe' and checkout_session_id=${s.id}`;
      }
      if(!await syncWhiteLabelSubscription(sub))await syncSubscription(sub);
      if (intent && /^[0-9a-f-]{36}$/.test(intent)) {
        await sql()`update billing.plus_checkouts set state = 'complete', checkout_session_id = ${s.id} where id = ${intent}::uuid and item in ('plus_monthly','plus_yearly')`;
      }
    }
    return;
  }
  if (s.mode === "payment" && intent && ["plus_5y", "plus_10y", "max_5y", "max_10y"].includes(s.metadata?.gk_item || "")) {
    if (!["paid", "no_payment_required"].includes(s.payment_status)) return;
    const pi = (typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id) || s.id;
    let paidAt = new Date((s.created || Math.floor(Date.now() / 1000)) * 1000);
    if (pi.startsWith("pi_")) {
      const payment = await stripe().paymentIntents.retrieve(pi, { expand: ["latest_charge"] }).catch(() => null);
      const charge = payment?.latest_charge;
      if (charge && typeof charge !== "string" && charge.paid && charge.created) paidAt = new Date(charge.created * 1000);
    }
    const rows = await sql()`select billing.fulfill_plus_checkout(${intent}::uuid, ${s.id}, ${pi}, ${paidAt}) as uid`;
    if (rows[0]?.uid) await refreshEntitlement(rows[0].uid as string);
    return;
  }
  const product = purchaseProduct(s);
  if (!product) return; // Keine Freigabe für unbezahlte oder fremde Checkout-Sitzungen.
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id || null;
  const email = s.customer_details?.email || null;
  await sql()`select billing.fulfill_purchase(${s.id}, ${pi}, ${email}, ${product}, ${s.amount_total}, ${s.currency})`;
}
async function suspendWhiteLabel(subId:string|null,reason:string){
 if(!subId)return false;
 const rows=await sql()`update billing.whitelabel_licenses set status='suspended',grace_until=null,updated_at=now() where provider='stripe' and provider_reference=${subId} and status<>'cancelled' returning user_id,id,lang,claim_email`;
 for(const r of rows){
  await sql()`insert into billing.whitelabel_email_outbox(event_key,user_id,email,license_id,template,lang) values(${'stripe:'+subId+':'+reason},${r.user_id},${r.claim_email},${r.id},'license_cancelled',${r.lang==='en'?'en':'de'}) on conflict(event_key) do nothing`;
  if(r.user_id)await refreshWhiteLabelEntitlement(r.user_id as string);
 }
 return rows.length>0;
}
async function invoiceFromCharge(ch: Stripe.Charge): Promise<Stripe.Invoice | null> {
  const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
  if (!pi) return null;
  const payments = await stripe().invoicePayments.list({ payment: { type: "payment_intent", payment_intent: pi }, limit: 1, expand: ["data.invoice"] }).catch(() => null);
  const invoice = payments?.data[0]?.invoice;
  return !invoice || typeof invoice === "string" || invoice.deleted ? null : invoice;
}
async function subscriptionFromCharge(ch:Stripe.Charge){
 const invoice=await invoiceFromCharge(ch);
 return invoice?subFromInvoice(invoice):null;
}
function subFromInvoice(inv: Stripe.Invoice): string | null {
  const d = inv.parent?.subscription_details?.subscription;
  return typeof d === "string" ? d : d?.id || null;
}

// Partner-Programm: White-Label-Abo oder privates Plus-Abo (App). Alles andere bekommt keine Provision.
function partnerSubInfo(sub: Stripe.Subscription) {
  const wl = whiteLabelSubscription(sub);
  if (wl) return { plan: wl.plan, interval: wl.interval, currency: wl.currency, userId: wl.userId, active: wl.status === "active" };
  if (!isPrivatePlusSubscription(sub)) return null;
  const lookup = sub.items.data[0]?.price?.lookup_key || "";
  const rawUser = sub.metadata?.gk_user || "";
  const userId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawUser) ? rawUser : null;
  return { plan: "plus" as const, interval: (lookup.includes("yearly") ? "year" : "month") as "month" | "year", currency: String(sub.currency || "eur").toUpperCase(), userId, active: ["active", "trialing"].includes(sub.status) };
}
// B2B-Partnerpilot-Helfer: nur aktiv bei WHITELABEL_PARTNER_PILOT_ENABLED=1.
async function partnerCustomerContext(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id || "";
  const cust = customerId ? await stripe().customers.retrieve(customerId, { expand: ["tax_ids"] }).catch(() => null) : null;
  const activeCust = cust && !("deleted" in cust && cust.deleted) ? cust : null;
  const taxId = activeCust?.tax_ids?.data?.[0]?.value || null;
  const label = activeCust?.name || activeCust?.email || customerId;
  return { customerId, email: activeCust?.email || null, taxId, label };
}
async function confirmPartnerLicense(subId: string, eventId: string, livemode: boolean, sessionId?: string | null) {
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) return;
  const sub = await stripe().subscriptions.retrieve(subId).catch(() => null);
  const wl = sub ? partnerSubInfo(sub) : null;
  if (!sub || !wl) return;
  const { customerId, email, taxId, label } = await partnerCustomerContext(sub);
  if (!customerId) return;
  const licRows = await sql()`select id, user_id, status from billing.whitelabel_licenses where provider = 'stripe' and provider_reference = ${sub.id} limit 1`;
  const lic = licRows[0] || null;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  await engine.confirmLicenseActivation({
    partnerCodeRaw: sub.metadata?.gk_partner_ref || null,
    campaign: sub.metadata?.gk_partner_campaign || null,
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    licenseId: lic ? String(lic.id) : null,
    licenseActive: wl.plan === "plus" ? wl.active : lic?.status === "active",
    checkoutSessionId: sessionId || null,
    customerUserId: (lic?.user_id as string | null) || wl.userId || null,
    customerEmail: email,
    companyTaxId: taxId,
    companyLabel: label,
    plan: wl.plan,
    currency: wl.currency,
    interval: wl.interval,
    livemode,
    stripeEventId: eventId,
  });
}
async function recordPartnerInvoice(inv: Stripe.Invoice, eventId: string, livemode: boolean) {
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) return;
  const subId = subFromInvoice(inv);
  if (!subId) return;
  const sub = await stripe().subscriptions.retrieve(subId).catch(() => null);
  const wl = sub ? partnerSubInfo(sub) : null;
  if (!sub || !wl) return;
  const { customerId, email, taxId, label } = await partnerCustomerContext(sub);
  if (!customerId) return;
  const licRows = await sql()`select id, user_id, status from billing.whitelabel_licenses where provider = 'stripe' and provider_reference = ${sub.id} limit 1`;
  const lic = licRows[0] || null;
  const invExt = inv as Stripe.Invoice & { tax?: number | null; total_taxes?: Array<{ amount: number }> | null; charge?: string | Stripe.Charge | null };
  const chargeId = typeof invExt.charge === "string" ? invExt.charge : invExt.charge?.id || null;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  await engine.recordInvoicePaid({
    stripeEventId: eventId,
    livemode,
    partnerCodeRaw: sub.metadata?.gk_partner_ref || null,
    campaign: sub.metadata?.gk_partner_campaign || null,
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    customerUserId: (lic?.user_id as string | null) || wl.userId || null,
    customerEmail: email,
    companyTaxId: taxId,
    companyLabel: label,
    plan: wl.plan,
    interval: wl.interval,
    invoice: {
      id: inv.id,
      status: inv.status || "",
      currency: inv.currency,
      amount_paid: inv.amount_paid,
      tax: invExt.tax ?? null,
      total_taxes: invExt.total_taxes ?? null,
      charge: chargeId,
      created: inv.created,
    },
  });
  if (wl.plan === "plus" ? wl.active : lic?.status === "active") {
    await engine.confirmLicenseActivation({
      partnerCodeRaw: sub.metadata?.gk_partner_ref || null,
      campaign: sub.metadata?.gk_partner_campaign || null,
      stripeSubscriptionId: sub.id,
      stripeCustomerId: customerId,
      licenseId: String(lic.id),
      licenseActive: true,
      customerUserId: (lic.user_id as string | null) || wl.userId || null,
      customerEmail: email,
      companyTaxId: taxId,
      companyLabel: label,
      plan: wl.plan,
      currency: wl.currency,
      interval: wl.interval,
      livemode,
      stripeEventId: eventId,
    });
  }
}
// 5-/10-Jahres-Einmalpaket (App-Abo Plus): einmalig Provision auf Netto = bezahlt − Umsatzsteuer − Stripe-Gebühr; Freigabe erst nach der 30-Tage-Prüffrist.
async function recordPartnerPass(sess: Stripe.Checkout.Session, eventId: string, livemode: boolean) {
  const item = sess.metadata?.gk_item || "";
  const code = sess.metadata?.gk_partner_ref || "";
  if (sess.mode !== "payment" || !isOneTimeItem(item) || !code || sess.payment_status !== "paid") return;
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) return;
  const piId = typeof sess.payment_intent === "string" ? sess.payment_intent : sess.payment_intent?.id;
  if (!piId) return;
  const pi = await stripe().paymentIntents.retrieve(piId, { expand: ["latest_charge.balance_transaction"] });
  const ch = pi.latest_charge && typeof pi.latest_charge !== "string" ? pi.latest_charge : null;
  const bt = ch && ch.balance_transaction && typeof ch.balance_transaction !== "string" ? ch.balance_transaction : null;
  if (!bt) throw new Error("balance_transaction_missing"); // Stripe-Gebühr noch nicht lesbar: Webhook wird wiederholt, nichts wird falsch gebucht
  const amount = Number(sess.amount_total) || 0, tax = Number(sess.total_details?.amount_tax) || 0;
  const feeInSessionCurrency = bt.currency === (sess.currency || "") ? bt.fee : 0; // Gebühr in anderer Währung wird nicht umgerechnet; dann ohne Gebühr buchen und im Vermerk sagen
  const net = oneTimeNetMinor({ amountMinor: amount, taxMinor: tax, feeMinor: feeInSessionCurrency });
  if (!net.eligible) return;
  const userId = sess.metadata?.gk_user || null;
  const email = sess.customer_details?.email || sess.customer_email || null;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  const common = {
    partnerCodeRaw: code, stripeSubscriptionId: `pass:${piId}`, stripeCustomerId: `pass-cust:${piId}`, customerUserId: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : null,
    customerEmail: email, companyTaxId: null, companyLabel: email, plan: "plus" as const, interval: "once" as const, livemode, stripeEventId: eventId,
    campaign: sess.metadata?.gk_partner_campaign || null, onceNote: oneTimeNote(item), countsForTier: countsForTier(item),
  };
  await engine.recordInvoicePaid({
    ...common,
    invoice: { id: `pi:${piId}`, status: "paid", currency: String(sess.currency || "eur"), amount_paid: amount - net.feeMinor, tax, charge: ch?.id || null, created: sess.created },
  });
  await engine.confirmLicenseActivation({ ...common, licenseId: null, licenseActive: true, currency: String(sess.currency || "eur").toUpperCase(), checkoutSessionId: sess.id });
}
// Beleg-Kennung für Erstattungen: Rechnung (Abo) oder Zahlung (Einmalpaket, "pi:<Zahlung>").
async function partnerInvoiceRef(ch: Stripe.Charge): Promise<{ id: string } | null> {
  const inv = await invoiceFromCharge(ch);
  if (inv) return { id: inv.id };
  const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
  return pi ? { id: `pi:${pi}` } : null;
}
async function recordPartnerRefund(ch: Stripe.Charge, eventId: string, livemode: boolean) {
  if (!(ch.amount_refunded > 0)) return;
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) return;
  const inv = await partnerInvoiceRef(ch);
  if (!inv) return;
  const refunds = ch.refunds?.data || [];
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  if (refunds.length > 0) {
    for (const r of refunds) {
      if (r.amount > 0) {
        await engine.recordRefundOrChargeback({
          stripeEventId: eventId,
          livemode,
          kind: "refund",
          stripeInvoiceId: inv.id,
          stripeChargeId: ch.id,
          stripeRefundId: r.id,
          refundDeltaGrossMinor: r.amount,
        });
      }
    }
  } else {
    await engine.recordRefundOrChargeback({
      stripeEventId: eventId,
      livemode,
      kind: "refund",
      stripeInvoiceId: inv.id,
      stripeChargeId: ch.id,
      stripeRefundId: ch.id + ":" + ch.amount_refunded,
      refundDeltaGrossMinor: ch.amount_refunded,
    });
  }
}
async function recordPartnerDispute(dp: Stripe.Dispute, ch: Stripe.Charge | null, eventId: string, livemode: boolean) {
  if (!ch) return;
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store)) return;
  const inv = await partnerInvoiceRef(ch);
  if (!inv) return;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  await engine.recordRefundOrChargeback({
    stripeEventId: eventId,
    livemode,
    kind: "chargeback",
    stripeInvoiceId: inv.id,
    stripeChargeId: ch.id,
    stripeDisputeId: dp.id,
    refundDeltaGrossMinor: dp.amount > 0 ? dp.amount : ch.amount,
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const sig = req.headers.get("stripe-signature");
  if (!secret || !sig) return new Response("not_configured", { status: 400 });
  const raw = await req.text();
  let event: Stripe.Event;
  try { event = await stripe().webhooks.constructEventAsync(raw, sig, secret, undefined, cryptoProvider); }
  catch { return new Response("bad_signature", { status: 400 }); }

  const db = sql();
  const seen = await db`insert into billing.webhook_events (id, type) values (${event.id}, ${event.type}) on conflict (id) do update set type = excluded.type returning processed_at`;
  if (seen[0]?.processed_at) return new Response("duplicate", { status: 200 });
  try {
    const o = event.data.object as unknown;
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const sess = o as Stripe.Checkout.Session;
        await fulfill(sess);
        await recordPartnerPass(sess, event.id, event.livemode);
        if (sess.mode === "subscription") {
          const subId = typeof sess.subscription === "string" ? sess.subscription : sess.subscription?.id;
          if (subId) await confirmPartnerLicense(subId, event.id, event.livemode, sess.id);
        }
        break;
      }
      case "checkout.session.expired": {
        const sess = o as Stripe.Checkout.Session;
        const intent = sess.metadata?.gk_intent || sess.metadata?.gk_plus_intent || sess.metadata?.gk_wl_intent || "";
        if (intent && /^[0-9a-f-]{36}$/.test(intent)) {
          await db`update billing.plus_checkouts set state = 'expired' where id = ${intent}::uuid and (checkout_session_id is null or checkout_session_id = ${sess.id}) and state in ('reserved','pending')`;
          await db`update billing.whitelabel_checkouts set state='expired',updated_at=now() where id=${intent}::uuid and provider='stripe' and state in('reserved','pending')`;
        }
        break;
      }
      case "checkout.session.async_payment_failed": {
        const sess = o as Stripe.Checkout.Session;
        const intent = sess.metadata?.gk_intent || sess.metadata?.gk_plus_intent || sess.metadata?.gk_wl_intent || "";
        await db`update billing.purchases set status = 'failed' where checkout_session_id = ${sess.id} and status = 'open'`;
        if (intent && /^[0-9a-f-]{36}$/.test(intent)) {
          await db`update billing.plus_checkouts set state = 'failed' where id = ${intent}::uuid and state in ('reserved','pending')`;
          await db`update billing.whitelabel_checkouts set state='failed',updated_at=now() where id=${intent}::uuid and provider='stripe' and state in('reserved','pending')`;
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed": {
        const subId = (o as Stripe.Subscription).id;
        if (await syncWhiteLabelSubscription(subId)) await confirmPartnerLicense(subId, event.id, event.livemode);
        else { await syncSubscription(subId); await confirmPartnerLicense(subId, event.id, event.livemode); }
        break;
      }
      case "invoice.paid": {
        const inv = o as Stripe.Invoice, sub = subFromInvoice(inv);
        if (sub && await syncWhiteLabelSubscription(sub)) await recordPartnerInvoice(inv, event.id, event.livemode);
        else if (sub) { await syncSubscription(sub); await recordPartnerInvoice(inv, event.id, event.livemode); }
        break;
      }
      case "invoice.payment_failed": {
        const sub = subFromInvoice(o as Stripe.Invoice); if(sub&&!await syncWhiteLabelSubscription(sub))await syncSubscription(sub); break; }
      case "charge.refunded": {
        const ch = o as Stripe.Charge;
        await recordPartnerRefund(ch, event.id, event.livemode);
        if(ch.refunded&&!await suspendWhiteLabel(await subscriptionFromCharge(ch),'refunded:'+ch.id))await setPurchase(typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id, "refunded");break; }
      case "charge.dispute.created": {
        const dp=o as Stripe.Dispute,pi=typeof dp.payment_intent==='string'?dp.payment_intent:dp.payment_intent?.id;let sub:string|null=null;let chObj:Stripe.Charge|null=null;
        if(pi){const payment=await stripe().paymentIntents.retrieve(pi,{expand:['latest_charge']}).catch(()=>null),ch=payment?.latest_charge;if(ch&&typeof ch!=='string'){chObj=ch;sub=await subscriptionFromCharge(ch);}}
        await recordPartnerDispute(dp, chObj, event.id, event.livemode);
        if(!await suspendWhiteLabel(sub,'disputed:'+dp.id))await setPurchase(pi,"disputed");
        console.warn("Streitfall eröffnet", dp.id); break; }
      case "charge.dispute.closed": {
        const dp=o as Stripe.Dispute,pi=typeof dp.payment_intent==='string'?dp.payment_intent:dp.payment_intent?.id;let sub:string|null=null;
        if(pi){const payment=await stripe().paymentIntents.retrieve(pi,{expand:['latest_charge']}).catch(()=>null),ch=payment?.latest_charge;if(ch&&typeof ch!=='string')sub=await subscriptionFromCharge(ch);}
        if(dp.status==='won'&&sub){if(!await syncWhiteLabelSubscription(sub))await syncSubscription(sub);}
        else if(sub)await suspendWhiteLabel(sub,'dispute_'+dp.status+':'+dp.id);
        break; }
      case "radar.early_fraud_warning.created": {
        const w=o as Stripe.Radar.EarlyFraudWarning,pi=typeof w.payment_intent==='string'?w.payment_intent:w.payment_intent?.id;let sub:string|null=null;
        if(pi){const payment=await stripe().paymentIntents.retrieve(pi,{expand:['latest_charge']}).catch(()=>null),ch=payment?.latest_charge;if(ch&&typeof ch!=='string')sub=await subscriptionFromCharge(ch);}
        if(!await suspendWhiteLabel(sub,'flagged:'+w.id))await setPurchase(pi,"flagged");
        console.warn("Frühe Betrugswarnung", w.id); break; }
    }
    await db`update billing.webhook_events set processed_at = now() where id = ${event.id}`;
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("webhook failed", event.type, (e as Error)?.message);
    return new Response("retry", { status: 500 });
  }
});
