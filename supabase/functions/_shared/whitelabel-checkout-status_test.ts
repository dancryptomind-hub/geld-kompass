import { whiteLabelCheckoutStatus } from "./whitelabel-checkout-status.ts";

Deno.test("Only a completed, paid White Label subscription confirms payment", () => {
  const fixture = { mode: "subscription", metadata: { gk_scope: "whitelabel" }, status: "complete", payment_status: "paid" };
  for (const [override, expected] of [
    [{}, "paid"],
    [{ payment_status: "unpaid" }, "pending"],
    [{ payment_status: "no_payment_required" }, "pending"],
    [{ status: "open" }, "open"],
    [{ status: "expired" }, "expired"],
    [{ status: null }, null],
    [{ mode: "payment" }, null],
    [{ metadata: null }, null],
    [{ metadata: { gk_scope: "plus" } }, null],
  ] as const) {
    const actual = whiteLabelCheckoutStatus({ ...fixture, ...override });
    if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
  }
});
