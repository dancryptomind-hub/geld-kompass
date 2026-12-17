import { NewsletterError } from "./newsletter.ts";
/** Read-only invoice evidence, independent of trial/licence/100%-coupon status. */
export function stripeNewsletterProof(
  key: string,
  transport: typeof fetch = fetch,
) {
  return async (id: string): Promise<boolean> => {
    if (
      !/^(?:rk|sk)_(?:live|test)_/.test(key) || !/^sub_[A-Za-z0-9]+$/.test(id)
    ) throw new NewsletterError("payment_proof_unavailable");
    try {
      const r = await transport(
        "https://api.stripe.com/v1/invoices?" +
          new URLSearchParams({
            subscription: id,
            status: "paid",
            limit: "10",
          }),
        {
          headers: {
            Authorization: "Bearer " + key,
            "Stripe-Version": "2026-10-28.endive",
          },
          signal: AbortSignal.timeout(3000),
          redirect: "error",
        },
      );
      if (!r.ok) {
        await r.body?.cancel();
        throw Error();
      }
      // Invoice payload is bounded and discarded, never logged or returned.
      const reader = r.body?.getReader();
      if (!reader) throw Error();
      let bytes = new Uint8Array(0);
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          if (bytes.length + part.value.length > 262144) throw Error();
          const next = new Uint8Array(bytes.length + part.value.length);
          next.set(bytes);
          next.set(part.value, bytes.length);
          bytes = next;
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      const body = JSON.parse(new TextDecoder().decode(bytes));
      if (!Array.isArray(body.data)) throw Error();
      const live = key.startsWith("rk_live_") || key.startsWith("sk_live_");
      const paid = body.data.some(
        (
          i: {
            status?: string;
            amount_paid?: number;
            livemode?: boolean;
            subscription?: unknown;
            parent?: { subscription_details?: { subscription?: unknown } };
          },
        ) => {
          const subscription = i.parent?.subscription_details?.subscription ??
            i.subscription;
          return subscription === id && i.status === "paid" &&
            Number.isSafeInteger(i.amount_paid) && Number(i.amount_paid) > 0 &&
            i.livemode === live;
        },
      );
      if (!paid && body.has_more === true) throw Error(); // never downgrade from a truncated history
      return paid;
    } catch {
      throw new NewsletterError("payment_proof_unavailable");
    }
  };
}
