// POST { number } öffentlich: zeigt nur Name, Kurs, Datum und Status. Zurückgezogene und unbekannte Nummern sind nicht auffindbar.
import { handle, HttpError, json, rateLimit, readJson, sql } from "../_shared/billing.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  await rateLimit(req, "certificate_verify", 30, 600);
  const body = await readJson(req);
  const number = String(body.number || "").trim().toUpperCase();
  if (!/^GKP-[0-9]{4}-[0-9A-Z]{8}$/.test(number)) throw new HttpError(404, "not_found");
  const r = (await sql()`select number,holder_name,course,issued_at,status from billing.partner_certificates where number=${number} and status in ('valid','revoked')`)[0];
  if (!r) throw new HttpError(404, "not_found");
  return json(req, { number: r.number, name: r.holder_name, course: r.course, issued_at: new Date(r.issued_at as string).toISOString().slice(0, 10), status: r.status });
}));
