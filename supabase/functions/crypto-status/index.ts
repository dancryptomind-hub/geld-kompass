// GET ?ref=GK-CR-… → Stand einer Krypto-Bestellung. Prüft dabei das Netz sofort (höchstens alle 20 Sekunden je Bestellung),
// damit die Seite die Bestätigung ohne Warten auf den Zeitplan zeigt. Bezahltes Arbeitsbuch: zeitlich begrenzter Download-Link.
import { handle, json, HttpError, rateLimit, sql, admin } from "../_shared/billing.ts";
import { processNetwork } from "../_shared/crypto-process.ts";
import type { Network } from "../_shared/crypto.ts";

const FILES: Record<string, string> = { workbook: "arbeitsbuch-de.pdf" };

Deno.serve(handle(async (req) => {
  if (req.method !== "GET") throw new HttpError(405, "method_not_allowed");
  await rateLimit(req, "crypto_status", 120, 600);
  const ref = new URL(req.url).searchParams.get("ref") || "";
  if (!/^GK-CR-[0-9A-F]{16}$/.test(ref)) throw new HttpError(400, "bad_reference");
  let rows = await sql()`select id,item,network,status,checked_at,expires_at,amount_text,asset from billing.crypto_payments where reference=${ref}`;
  const p = rows[0];
  if (!p) throw new HttpError(404, "not_found");
  if (["pending", "detected", "expired"].includes(p.status as string) && (!p.checked_at || Date.now() - new Date(p.checked_at as string).getTime() > 20_000)) {
    await sql()`update billing.crypto_payments set checked_at=now() where id=${p.id}`;
    try { await processNetwork(p.network as Network); } catch (e) { console.error("crypto status check failed", p.network, (e as Error)?.message); }
    rows = await sql()`select id,item,network,status,checked_at,expires_at,amount_text,asset from billing.crypto_payments where reference=${ref}`;
  }
  const r = rows[0], out: Record<string, unknown> = { status: r.status, item: r.item, expires_at: r.expires_at };
  if (r.status === "paid" && FILES[r.item as string]) {
    const { data, error } = await admin().storage.from("downloads").createSignedUrl(FILES[r.item as string], 3600, { download: true });
    out.download = error ? null : data?.signedUrl;
  }
  return json(req, out);
}));
