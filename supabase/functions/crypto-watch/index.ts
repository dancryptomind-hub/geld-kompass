// Interner Lauf (alle 2 Minuten): prüft offene Krypto-Bestellungen auf allen Netzen. Fehler eines Netzes halten die anderen nicht auf.
import { processNetwork } from "../_shared/crypto-process.ts";
import type { Network } from "../_shared/crypto.ts";

const ALL: Network[] = ["bitcoin", "ethereum", "bsc", "solana", "optimism", "base"];

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });
  const secret = Deno.env.get("CRYPTO_CRON_SECRET") || "";
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("unauthorized", { status: 401 });
  const results = [], failed: string[] = [];
  for (const n of ALL) {
    try { results.push(await processNetwork(n)); }
    catch (e) { failed.push(n); console.error("crypto watch failed", n, (e as Error)?.message); }
  }
  // Ein Netz, das nicht gelesen werden konnte, ist kein ruhiger Lauf: Status 500 macht es im Protokoll sichtbar.
  return Response.json({ results, failed }, { status: failed.length ? 500 : 200 });
});
