// Gastkauf sicher einem Konto zuordnen.
// Beim Start der Kasse erzeugt der Browser des Käufers ein Geheimnis und schickt nur dessen SHA-256-Hash mit;
// der Hash steht in den Metadaten der Stripe-Session. Zuordnen darf nur, wer Session-Nummer UND Geheimnis hat —
// die Session-Nummer aus der Danke-URL allein genügt nicht. Ohne Geheimnis bleibt nur der Weg über die bestätigte Kauf-E-Mail.
import { stripe } from "./billing.ts";

export const CLAIM_HASH_RE = /^[a-f0-9]{64}$/;

export function claimHashFrom(body: Record<string, unknown>): string | null {
  const h = typeof body.claim_hash === "string" ? body.claim_hash.toLowerCase() : "";
  return CLAIM_HASH_RE.test(h) ? h : null;
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type ClaimSession = { mode?: string; status?: string | null; metadata?: Record<string, string> | null; subscription?: string | { id: string } | null };

/** Prüft eine Gast-Session gegen das Geheimnis des Käufers. Liefert die Abo-ID oder null. */
export async function checkGuestSession(s: ClaimSession | null, secret: string, scope: "plus" | "whitelabel"): Promise<string | null> {
  if (!s || s.mode !== "subscription" || s.status !== "complete" || s.metadata?.gk_guest !== "1") return null;
  if ((scope === "whitelabel") !== (s.metadata?.gk_scope === "whitelabel")) return null;
  const want = s.metadata?.gk_claim_hash || "";
  if (!CLAIM_HASH_RE.test(want) || typeof secret !== "string" || secret.length < 32 || secret.length > 200) return null;
  if (!sameHex(await sha256Hex(secret), want)) return null;
  const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
  return sub || null;
}

export async function verifiedGuestSubscription(sessionId: unknown, secret: unknown, scope: "plus" | "whitelabel"): Promise<string | null> {
  if (typeof sessionId !== "string" || !/^cs_(live|test)_[A-Za-z0-9]{20,}$/.test(sessionId) || typeof secret !== "string") return null;
  const s = await stripe().checkout.sessions.retrieve(sessionId).catch(() => null);
  return checkGuestSession(s as ClaimSession | null, secret, scope);
}
