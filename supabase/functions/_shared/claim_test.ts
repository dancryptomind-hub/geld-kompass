import { assertEquals } from "jsr:@std/assert@1";
import { checkGuestSession, sha256Hex, claimHashFrom } from "./claim.ts";

const secret = "a".repeat(64);
const base = async (over: Record<string, unknown> = {}, meta: Record<string, string> = {}) => ({
  mode: "subscription", status: "complete", subscription: "sub_123",
  metadata: { gk_guest: "1", gk_claim_hash: await sha256Hex(secret), ...meta }, ...over,
});

Deno.test("richtiges Geheimnis ordnet zu", async () => assertEquals(await checkGuestSession(await base(), secret, "plus"), "sub_123"));
Deno.test("Session-Nummer ohne passendes Geheimnis genügt nicht", async () => {
  assertEquals(await checkGuestSession(await base(), "b".repeat(64), "plus"), null);
  assertEquals(await checkGuestSession(await base(), "", "plus"), null);
});
Deno.test("ohne gespeicherten Hash keine Zuordnung", async () => assertEquals(await checkGuestSession(await base({}, { gk_claim_hash: "" }), secret, "plus"), null));
Deno.test("nicht abgeschlossene oder Konto-Session nicht", async () => {
  assertEquals(await checkGuestSession(await base({ status: "open" }), secret, "plus"), null);
  assertEquals(await checkGuestSession(await base({}, { gk_guest: "" }), secret, "plus"), null);
  assertEquals(await checkGuestSession(await base({ mode: "payment" }), secret, "plus"), null);
});
Deno.test("Plus und White-Label strikt getrennt", async () => {
  const wl = await base({}, { gk_scope: "whitelabel" });
  assertEquals(await checkGuestSession(wl, secret, "plus"), null);
  assertEquals(await checkGuestSession(wl, secret, "whitelabel"), "sub_123");
  assertEquals(await checkGuestSession(await base(), secret, "whitelabel"), null);
});
Deno.test("Hash aus Anfrage nur in gültiger Form", () => {
  assertEquals(claimHashFrom({ claim_hash: "F".repeat(64) }), "f".repeat(64));
  assertEquals(claimHashFrom({ claim_hash: "xyz" }), null);
  assertEquals(claimHashFrom({}), null);
});
