/** Sequential counter admission. Each hit must be an atomic, persistent increment.
 * Throw on unavailable/invalid counters so the handler returns 503, never admits.
 * No later budget is touched after an earlier limit has been exceeded.
 */
export type WebsiteCounterHit = (
  key: string,
  seconds: number,
) => Promise<unknown>;

function positiveCount(value: unknown): number {
  // PostgreSQL bigint may be returned as a decimal string. Reject coercions such
  // as true, null, arrays, whitespace, fractions, Infinity and unsafe integers.
  if (
    typeof value !== "number" &&
    !(typeof value === "string" && /^[0-9]+$/.test(value))
  ) {
    throw new Error("Website counter unavailable");
  }
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count <= 0) {
    throw new Error("Website counter unavailable");
  }
  return count;
}

export async function checkWebsiteLimits(
  ipHash: string,
  hit: WebsiteCounterHit,
): Promise<boolean> {
  if (positiveCount(await hit("website-check:ip:" + ipHash, 3600)) > 3) {
    return false;
  }
  if (positiveCount(await hit("website-check:global-hour", 3600)) > 60) {
    return false;
  }
  if (positiveCount(await hit("website-check:global-day", 86400)) > 500) {
    return false;
  }
  return true;
}
