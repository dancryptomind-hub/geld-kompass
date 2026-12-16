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

