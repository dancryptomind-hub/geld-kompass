// Stripe-Webhook: einzige Quelle der Wahrheit für Freischaltung, Verlängerung, Kündigung, Erstattung, Streitfall und Betrugswarnung.
// Signatur wird geprüft, jedes Ereignis nur einmal verarbeitet (billing.webhook_events).
import type Stripe from "npm:stripe@23.1.0";
import { handleBillingEventOnce } from "../_shared/billing-webhook-transaction.ts";
import { expectedStripeLiveMode, sweepInvoiceRefunds, scanSettledChargeRefunds } from "../_shared/billing-webhook-policy.ts";
import { purchaseProduct, whiteLabelSubscription, paidWhiteLabelCheckout } from "../_shared/fulfillment-policy.ts";
import { stripe, cryptoProvider, sql, type BillingTransaction, syncSubscription, syncWhiteLabelSubscription, refreshEntitlement, refreshWhiteLabelEntitlement } from "../_shared/billing.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";

async function setPurchase(db: BillingTransaction, pi: string | null | undefined, status: string) {
  if (!pi) return;
  await db`select billing.block_payment(${pi}, ${status})`;
  const affected = await db`select user_id from billing.plus_checkouts where payment_intent_id = ${pi}`;
  for (const r of affected) if (r.user_id) await refreshEntitlement(r.user_id as string, db);
}
async function fulfill(db: BillingTransaction, s: Stripe.Checkout.Session) {
  const intent = s.metadata?.gk_intent || s.metadata?.gk_plus_intent || s.metadata?.gk_wl_intent || "";
  if (s.mode === "subscription") {
    const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
    if (sub) {
      if(!await syncWhiteLabelSubscription(sub, db))await syncSubscription(sub, db);
      if (intent && /^[0-9a-f-]{36}$/.test(intent)) {
        await db`update billing.plus_checkouts set state = 'complete', checkout_session_id = ${s.id} where id = ${intent}::uuid and item in ('plus_monthly','plus_yearly')`;
      }
    }
    return;
  }
  if (s.mode === "payment" && intent && ["plus_5y", "plus_10y"].includes(s.metadata?.gk_item || "")) {
    if (!["paid", "no_payment_required"].includes(s.payment_status)) return;
    const pi = (typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id) || s.id;
    let paidAt = new Date((s.created || Math.floor(Date.now() / 1000)) * 1000);
    if (pi.startsWith("pi_")) {
      const payment = await stripe().paymentIntents.retrieve(pi, { expand: ["latest_charge"] }).catch(() => null);
      const charge = payment?.latest_charge;
      if (charge && typeof charge !== "string" && charge.paid && charge.created) paidAt = new Date(charge.created * 1000);
    }
    const rows = await db`select billing.fulfill_plus_checkout(${intent}::uuid, ${s.id}, ${pi}, ${paidAt}) as uid`;
    if (rows[0]?.uid) await refreshEntitlement(rows[0].uid as string, db);
    return;
  }
  const product = purchaseProduct(s);
  if (!product) return; // Keine Freigabe für unbezahlte oder fremde Checkout-Sitzungen.
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id || null;
  const email = s.customer_details?.email || null;
  await db`select billing.fulfill_purchase(${s.id}, ${pi}, ${email}, ${product}, ${s.amount_total}, ${s.currency})`;
}
async function suspendWhiteLabel(db: BillingTransaction, subId:string|null,reason:string){
 if(!subId)return false;
 const rows=await db`update billing.whitelabel_licenses set status='suspended',grace_until=null,updated_at=now() where provider='stripe' and provider_reference=${subId} and status<>'cancelled' returning user_id,id,lang,claim_email`;
 for(const r of rows){
  await db`insert into billing.whitelabel_email_outbox(event_key,user_id,email,license_id,template,lang) values(${'stripe:'+subId+':'+reason},${r.user_id},${r.claim_email},${r.id},'license_cancelled',${r.lang==='en'?'en':'de'}) on conflict(event_key) do nothing`;
  if(r.user_id)await refreshWhiteLabelEntitlement(r.user_id as string, db);
 }
 return rows.length>0;
}
async function invoiceFromCharge(ch: Stripe.Charge, retryOnFailure = false): Promise<Stripe.Invoice | null> {
  const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
  return pi ? await invoiceForPaymentIntent(pi, retryOnFailure) : null;
}
async function invoiceForPaymentIntent(pi: string, retryOnFailure: boolean): Promise<Stripe.Invoice | null> {
  const payments = await stripe().invoicePayments.list({ payment: { type: "payment_intent", payment_intent: pi }, limit: retryOnFailure ? 2 : 1, ...(retryOnFailure ? { status: "paid" as const } : {}), expand: ["data.invoice"] }).catch((error) => {
    if (retryOnFailure) throw error;
    return null;
  });
  if (retryOnFailure && (payments?.has_more || (payments?.data.length ?? 0) > 1)) {
    throw new Error("stripe_refund_invoice_mapping_ambiguous");
  }
  const invoice = payments?.data[0]?.invoice;
  if (retryOnFailure && typeof invoice === "string") {
    const expanded = await stripe().invoices.retrieve(invoice);
    return expanded.deleted ? null : expanded;
  }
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

// B2B-Partnerpilot-Helfer: nur aktiv bei WHITELABEL_PARTNER_PILOT_ENABLED=1.
async function partnerCustomerContext(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id || "";
  const cust = customerId ? await stripe().customers.retrieve(customerId, { expand: ["tax_ids"] }).catch(() => null) : null;
  const activeCust = cust && !("deleted" in cust && cust.deleted) ? cust : null;
  const taxId = activeCust?.tax_ids?.data?.[0]?.value || null;
  const label = activeCust?.name || activeCust?.email || customerId;
  return { customerId, email: activeCust?.email || null, taxId, label };
}
async function confirmPartnerLicense(db: BillingTransaction, subId: string, eventId: string, livemode: boolean, sessionId?: string | null) {
  const store = pgPartnerStore(db);
  if (!await isPartnerPilotActive(store)) return;
  const sub = await stripe().subscriptions.retrieve(subId).catch(() => null);
  const wl = sub ? whiteLabelSubscription(sub) : null;
  if (!sub || !wl) return;
  const { customerId, email, taxId, label } = await partnerCustomerContext(sub);
  if (!customerId) return;
  const licRows = await db`select id, user_id, status from billing.whitelabel_licenses where provider = 'stripe' and provider_reference = ${sub.id} limit 1`;
  const lic = licRows[0] || null;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  await engine.confirmLicenseActivation({
    partnerCodeRaw: sub.metadata?.gk_partner_ref || null,
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    licenseId: lic ? String(lic.id) : null,
    licenseActive: lic?.status === "active",
    checkoutSessionId: sessionId || null,
    customerUserId: (lic?.user_id as string | null) || wl.userId || null,
    customerEmail: email,
    companyTaxId: taxId,
    companyLabel: label,
    plan: wl.plan as "professional" | "business",
    currency: wl.currency,
    livemode,
    stripeEventId: eventId,
  });
}
async function recordPartnerInvoice(db: BillingTransaction, inv: Stripe.Invoice, eventId: string, livemode: boolean) {
  const store = pgPartnerStore(db);
  if (!await isPartnerPilotActive(store)) return;
  const subId = subFromInvoice(inv);
  if (!subId) return;
  await lockPartnerInvoice(db, inv.id);
  const sub = await stripe().subscriptions.retrieve(subId).catch(() => null);
  const wl = sub ? whiteLabelSubscription(sub) : null;
  if (!sub || !wl) return;
  const { customerId, email, taxId, label } = await partnerCustomerContext(sub);
  if (!customerId) return;
  const licRows = await db`select id, user_id, status from billing.whitelabel_licenses where provider = 'stripe' and provider_reference = ${sub.id} limit 1`;
  const lic = licRows[0] || null;
  const invExt = inv as Stripe.Invoice & { tax?: number | null; total_taxes?: Array<{ amount: number }> | null; charge?: string | Stripe.Charge | null };
  const chargeId = typeof invExt.charge === "string" ? invExt.charge : invExt.charge?.id || null;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  const invoiceEntry = await engine.recordInvoicePaid({
    stripeEventId: eventId,
    livemode,
    partnerCodeRaw: sub.metadata?.gk_partner_ref || null,
    stripeSubscriptionId: sub.id,
    stripeCustomerId: customerId,
    customerUserId: (lic?.user_id as string | null) || wl.userId || null,
    customerEmail: email,
    companyTaxId: taxId,
    companyLabel: label,
    plan: wl.plan as "professional" | "business",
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
  if (lic?.status === "active") {
    await engine.confirmLicenseActivation({
      partnerCodeRaw: sub.metadata?.gk_partner_ref || null,
      stripeSubscriptionId: sub.id,
      stripeCustomerId: customerId,
      licenseId: String(lic.id),
      licenseActive: true,
      customerUserId: (lic.user_id as string | null) || wl.userId || null,
      customerEmail: email,
      companyTaxId: taxId,
      companyLabel: label,
      plan: wl.plan as "professional" | "business",
      currency: wl.currency,
      livemode,
      stripeEventId: eventId,
    });
  }
  // A refund can arrive before invoice.paid. Once the commission exists, reconcile
  // any successful refunds from the invoice's Stripe payments under the same lock.
  if (invoiceEntry.entry) {
    await sweepInvoiceRefunds(
      stripe().invoicePayments.list({ invoice: inv.id, status: "paid", limit: 100 }),
      chargeId,
      async (pi) => (await stripe().paymentIntents.retrieve(pi)).latest_charge,
      async (charge, paymentIntentId) => {
        let verifiedOwner = false;
        await scanSettledChargeRefunds(stripe().refunds.list({ charge, limit: 100 }),
          async (refund) => {
            if (paymentIntentId && !verifiedOwner) {
              const owner = await invoiceForPaymentIntent(paymentIntentId, true);
              if (owner?.id !== inv.id) throw new Error("stripe_refund_invoice_mapping_unverified");
              verifiedOwner = true;
            }
            await recordRefundAdjustment(engine, inv.id, charge, refund, eventId, livemode);
          });
      },
    );
  }
}
async function lockPartnerInvoice(db: BillingTransaction, id: string) {
  const lock = await db`select pg_try_advisory_xact_lock(hashtextextended(${"billing:stripe:invoice:" + id}, 0)) as acquired`;
  if (!lock[0]?.acquired) throw new Error("partner_invoice_busy");
}

async function recordRefundAdjustment(
  engine: PartnerPilotEngine, invoiceId: string, chargeId: string,
  refund: { id: string; amount: number }, eventId: string, livemode: boolean,
) {
  await engine.recordRefundOrChargeback({
    stripeEventId: eventId, livemode, kind: "refund", stripeInvoiceId: invoiceId,
    stripeChargeId: chargeId, stripeRefundId: refund.id, refundDeltaGrossMinor: refund.amount,
  });
}

async function applySettledRefunds(db: BillingTransaction, ch: Stripe.Charge, eventId: string, livemode: boolean) {
  const invoice = await invoiceFromCharge(ch, true);
  const store = pgPartnerStore(db);
  const partnerEnabled = invoice && await isPartnerPilotActive(store);
  if (partnerEnabled) await lockPartnerInvoice(db, invoice.id);
  const engine = partnerEnabled ? new PartnerPilotEngine(store, isPartnerSandboxAllowed()) : null;
  const grossRefunded = await scanSettledChargeRefunds(
    stripe().refunds.list({ charge: ch.id, limit: 100 }),
    async (refund) => {
      if (engine && invoice) await recordRefundAdjustment(engine, invoice.id, ch.id, refund, eventId, livemode);
    },
  );
  if (ch.amount > 0 && grossRefunded >= ch.amount &&
      !await suspendWhiteLabel(db, invoice ? subFromInvoice(invoice) : null, "refunded:" + ch.id)) {
    const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
    await setPurchase(db, pi, "refunded");
  }
}
async function recordPartnerDispute(db: BillingTransaction, dp: Stripe.Dispute, ch: Stripe.Charge | null, eventId: string, livemode: boolean) {
  if (!ch) return;
  const store = pgPartnerStore(db);
  if (!await isPartnerPilotActive(store)) return;
  const inv = await invoiceFromCharge(ch);
  if (!inv) return;
  await lockPartnerInvoice(db, inv.id);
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

// A verified payment observation must survive a failed fulfillment transaction.
async function observeStripePayment(db: BillingTransaction, event: Stripe.Event) {
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return;
  const session = event.data.object as Stripe.Checkout.Session;
  const paid = paidWhiteLabelCheckout(session);
  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!paid || !subId) return;
  await db`update billing.whitelabel_checkouts
    set stripe_paid_at = now(), provider_reference = ${subId}
    where id = ${paid.intentId}::uuid and provider = 'stripe' and checkout_session_id = ${session.id}
      and stripe_paid_at is null`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const expectedLivemode = expectedStripeLiveMode(Deno.env.get("STRIPE_SECRET_KEY"));
  if (!secret || expectedLivemode === null) return new Response("not_configured", { status: 503 });
  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("bad_signature", { status: 400 });
  const raw = await req.text();
  let event: Stripe.Event;
  try { event = await stripe().webhooks.constructEventAsync(raw, sig, secret, undefined, cryptoProvider); }
  catch { return new Response("bad_signature", { status: 400 }); }

  if (event.livemode !== expectedLivemode) return new Response("wrong_mode", { status: 400 });

  try {
    const result = await handleBillingEventOnce(sql(), event, async (db) => {
      const o = event.data.object as unknown;
      switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
          const sess = o as Stripe.Checkout.Session;
          await fulfill(db, sess);
          if (sess.mode === "subscription") {
            const subId = typeof sess.subscription === "string" ? sess.subscription : sess.subscription?.id;
            if (subId) await confirmPartnerLicense(db, subId, event.id, event.livemode, sess.id);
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
          if (await syncWhiteLabelSubscription(subId, db)) await confirmPartnerLicense(db, subId, event.id, event.livemode);
          else await syncSubscription(subId, db);
          break;
        }
        case "invoice.paid": {
          const inv = o as Stripe.Invoice, sub = subFromInvoice(inv);
          if (sub && await syncWhiteLabelSubscription(sub, db)) await recordPartnerInvoice(db, inv, event.id, event.livemode);
          else if (sub) await syncSubscription(sub, db);
          break;
        }
        case "invoice.payment_failed": {
          const sub = subFromInvoice(o as Stripe.Invoice); if(sub&&!await syncWhiteLabelSubscription(sub, db))await syncSubscription(sub, db); break; }
        case "charge.refunded":
          await applySettledRefunds(db, o as Stripe.Charge, event.id, event.livemode);
          break;
        case "refund.updated": {
          const refund = o as Stripe.Refund;
          const chargeId = typeof refund.charge === "string" ? refund.charge : refund.charge?.id;
          if (chargeId) await applySettledRefunds(db, await stripe().charges.retrieve(chargeId), event.id, event.livemode);
          break;
        }
        case "charge.dispute.created": {
          const dp=o as Stripe.Dispute,pi=typeof dp.payment_intent==='string'?dp.payment_intent:dp.payment_intent?.id;let sub:string|null=null;let chObj:Stripe.Charge|null=null;
          if(pi){const payment=await stripe().paymentIntents.retrieve(pi,{expand:['latest_charge']}).catch(()=>null),ch=payment?.latest_charge;if(ch&&typeof ch!=='string'){chObj=ch;sub=await subscriptionFromCharge(ch);}}
          await recordPartnerDispute(db, dp, chObj, event.id, event.livemode);
          if(!await suspendWhiteLabel(db, sub,'disputed:'+dp.id))await setPurchase(db, pi,"disputed");
          console.warn("Streitfall eröffnet", dp.id); break; }
        case "charge.dispute.closed": {
          const dp=o as Stripe.Dispute,pi=typeof dp.payment_intent==='string'?dp.payment_intent:dp.payment_intent?.id;let sub:string|null=null;
          if(pi){const payment=await stripe().paymentIntents.retrieve(pi,{expand:['latest_charge']}).catch(()=>null),ch=payment?.latest_charge;if(ch&&typeof ch!=='string')sub=await subscriptionFromCharge(ch);}
          if(dp.status==='won'&&sub){if(!await syncWhiteLabelSubscription(sub, db))await syncSubscription(sub, db);}
          else if(sub)await suspendWhiteLabel(db, sub,'dispute_'+dp.status+':'+dp.id);
          break; }
        case "radar.early_fraud_warning.created": {
          const w=o as Stripe.Radar.EarlyFraudWarning,pi=typeof w.payment_intent==='string'?w.payment_intent:w.payment_intent?.id;let sub:string|null=null;
          if(pi){const payment=await stripe().paymentIntents.retrieve(pi,{expand:['latest_charge']}).catch(()=>null),ch=payment?.latest_charge;if(ch&&typeof ch!=='string')sub=await subscriptionFromCharge(ch);}
          if(!await suspendWhiteLabel(db, sub,'flagged:'+w.id))await setPurchase(db, pi,"flagged");
          console.warn("Frühe Betrugswarnung", w.id); break; }
      }
    }, (tx) => observeStripePayment(tx, event));
    return new Response(result, { status: result === "busy" ? 503 : 200 });
  } catch (e) {
    console.error("webhook failed", event.type, (e as Error)?.message);
    return new Response("retry", { status: 500 });
  }
});

