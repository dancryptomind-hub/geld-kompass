// Return null for missing, unsupported or ambiguous credentials. Never log or return the key.
export function expectedStripeLiveMode(key: string | undefined): boolean | null {
  if (/^(?:sk|rk)_live_\S+$/.test(key ?? "")) return true;
  if (/^(?:sk|rk)_test_\S+$/.test(key ?? "")) return false;
  return null;
}

export type RefundForLedger = {
  id: string;
  amount: number;
  status?: string | null;
};

// A commission adjustment must map to a distinct successful Stripe refund.
export function settledRefundForLedger(refund: RefundForLedger): boolean {
  return refund.status === "succeeded" &&
    /^re_\S+$/.test(refund.id) &&
    Number.isSafeInteger(refund.amount) && refund.amount > 0;
}


export async function scanSettledChargeRefunds(
  refunds: AsyncIterable<RefundForLedger>, apply: (refund: RefundForLedger) => Promise<void>,
): Promise<number> {
  const seen = new Set<string>();
  let total = 0;
  for await (const refund of refunds) {
    if (!settledRefundForLedger(refund) || seen.has(refund.id)) continue;
    seen.add(refund.id);
    total += refund.amount;
    await apply(refund);
  }
  return total;
}

type StripeObjectId = string | { id: string } | null | undefined;
function idOf(value: StripeObjectId): string | null {
  return typeof value === "string" ? value : value?.id ?? null;
}

export async function sweepInvoiceRefunds(
  payments: AsyncIterable<{
    status: string;
    payment: { type: string; charge?: StripeObjectId; payment_intent?: StripeObjectId };
  }>,
  legacyCharge: string | null,
  latestCharge: (paymentIntentId: string) => Promise<StripeObjectId>,
  reconcileCharge: (chargeId: string, paymentIntentId?: string) => Promise<void>,
) {
  const seenCharges = new Set<string>();
  const seenIntents = new Set<string>();
  for await (const entry of payments) {
    if (entry.status !== "paid") continue;
    const payment = entry.payment;
    const pi = payment.type === "payment_intent" ? idOf(payment.payment_intent) : null;
    if (pi && seenIntents.has(pi)) continue;
    if (pi) seenIntents.add(pi);
    const charge = payment.type === "charge" ? idOf(payment.charge) : pi ? idOf(await latestCharge(pi)) : null;
    if (!charge || seenCharges.has(charge)) continue;
    seenCharges.add(charge);
    await reconcileCharge(charge, pi ?? undefined);
  }
  if (legacyCharge && !seenCharges.has(legacyCharge)) await reconcileCharge(legacyCharge);
}
