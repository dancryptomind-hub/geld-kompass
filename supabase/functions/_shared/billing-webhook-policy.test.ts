import { expectedStripeLiveMode, settledRefundForLedger } from "./billing-webhook-policy.ts";
Deno.test("Stripe mode is explicit and accepts both server key types", () => {
  const cases: [string | undefined, boolean | null][] = [
    ["rk_live_fixture", true], ["sk_live_fixture", true],
    ["rk_test_fixture", false], ["sk_test_fixture", false],
    [undefined, null], ["rk_live_", null], ["pk_live_fixture", null],
    ["unrecognized", null],
  ];
  for (const [input, expected] of cases) {
    if (expectedStripeLiveMode(input) !== expected) throw Error("Unexpected Stripe mode");
  }
});
Deno.test("only successful individual refunds count, never charge totals", () => {
  const selected = [
    { id: "re_first", amount: 2800, status: "succeeded" },
    { id: "re_second", amount: 1100, status: "succeeded" },
    { id: "re_third", amount: 5400, status: "failed" },
    { id: "re_fourth", amount: 1200, status: "pending" },
    { id: "re_fifth", amount: 2200, status: "canceled" },
    { id: "ch_fixture:3900", amount: 3900, status: "succeeded" },
    { id: "re_zero", amount: 0, status: "succeeded" },
  ].filter(settledRefundForLedger);
  if (selected.map((entry) => entry.id).join(",") !== "re_first,re_second") {
    throw Error("Incorrect individually settled refunds");
  }
});

