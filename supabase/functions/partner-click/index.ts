// Zählt einen Klick auf einen Partner-Link. Öffentlich, ohne Anmeldung. Gespeichert wird nur ein Zähler je Partner, Kampagne und Tag
// (keine IP, keine Kennung, kein einzelner Besucher). Ungültige Codes werden stillschweigend ignoriert.
import { handle, json, rateLimit, readJson, sql } from "../_shared/billing.ts";
import { isPartnerPilotActive } from "../_shared/whitelabel-partner.ts";
import { pgPartnerStore } from "../_shared/whitelabel-partner-db.ts";
import { normalizeCampaign, normalizePartnerCode } from "../../../whitelabel-partner-policy.mjs";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") return json(req, { ok: false }, 405);
  await rateLimit(req, "partner_click", 120, 600);
  if (!await isPartnerPilotActive(pgPartnerStore()).catch(() => false)) return json(req, { ok: false });
  const body = await readJson(req).catch(() => ({} as Record<string, unknown>));
  const code = normalizePartnerCode(body.ref);
  if (!code) return json(req, { ok: false });
  const r = await sql()`select billing.count_partner_click(${code}, ${normalizeCampaign(body.c) || ""}) as ok`;
  return json(req, { ok: r[0]?.ok === true });
}));
