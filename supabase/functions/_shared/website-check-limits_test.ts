import { checkWebsiteLimits } from "./website-check-limits.ts";

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

const expectedCalls: [string, number][] = [
  ["website-check:ip:test-hash", 3600],
  ["website-check:global-hour", 3600],
  ["website-check:global-day", 86400],
];

function spy(values: unknown[]) {
  const calls: [string, number][] = [];
  return {
    calls,
    hit: async (key: string, seconds: number) => {
      const index = calls.length;
      calls.push([key, seconds]);
      if (index >= values.length) throw Error("Unexpected later counter hit");
      if (values[index] instanceof Error) throw values[index];
      return values[index];
    },
  };
}

Deno.test("blocked IP consumes neither global-hour nor global-day", async () => {
  const s = spy([4]);
  equal(await checkWebsiteLimits("test-hash", s.hit), false);
  equal(s.calls, expectedCalls.slice(0, 1));
});

Deno.test("blocked global hour does not consume global day", async () => {
  const s = spy([1, 61]);
  equal(await checkWebsiteLimits("test-hash", s.hit), false);
  equal(s.calls, expectedCalls.slice(0, 2));
});

Deno.test("valid counts including exact limits admit; exceeded day rejects", async () => {
  for (
    const [values, allowed] of [
      [[1, 1, 1], true],
      [[3, 60, 500], true],
      [["3", "60", "500"], true],
      [[1, 1, 501], false],
    ] as [unknown[], boolean][]
  ) {
    const s = spy(values);
    equal(await checkWebsiteLimits("test-hash", s.hit), allowed);
    equal(s.calls, expectedCalls);
  }
});

Deno.test("invalid counters and database failures throw before any later hit", async () => {
  const invalid = [
    undefined,
    null,
    false,
    true,
    "",
    " ",
    "1.5",
    "1e2",
    "NaN",
    "Infinity",
    "9007199254740992",
    {},
    [],
    [1],
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
    new Error("database unavailable"),
  ];
  for (let stage = 0; stage < 3; stage++) {
    for (const value of invalid) {
      const s = spy([...Array(stage).fill(1), value]);
      let threw = false;
      try {
        await checkWebsiteLimits("test-hash", s.hit);
      } catch {
        threw = true;
      }
      equal(threw, true);
      equal(s.calls, expectedCalls.slice(0, stage + 1));
    }
  }
});
