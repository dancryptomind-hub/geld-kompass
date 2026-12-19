// POST { action: "list" } | { action: "save", section_id, text }: eigene Einträge zu den Übungen ("im Kurs eintragen").
// Jeder Partner sieht und ändert nur seine eigenen (Kennung kommt aus der Anmeldung, nie aus der Anfrage). Leerer Text löscht.
import { handle, HttpError, json, rateLimit, readJson, sql } from "../_shared/billing.ts";
import { requirePartner, sichtbar } from "../_shared/course-db.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const body = await readJson(req);
  const partner = await requirePartner(req);
  await rateLimit(req, "course_notes", 120, 600, partner.id);

  if (body.action === "list") {
    const r = await sql()`select section_id,body,updated_at from billing.partner_course_notes where partner_id=${partner.id}::uuid order by section_id`;
    return json(req, { entries: r.filter((x) => sichtbar(x.section_id as string)).map((x) => ({ section_id: x.section_id, text: x.body, updated_at: new Date(x.updated_at as string).toISOString() })) });
  }

  if (body.action === "save") {
    const section = String(body.section_id || ""), text = typeof body.text === "string" ? body.text.trim() : "";
    if (text.length > 4000) throw new HttpError(400, "too_long");
    if (!sichtbar(section) || !(await sql()`select 1 from billing.partner_course_exercises where section_id=${section}`)[0]) throw new HttpError(404, "exercise_unknown");
    if (!text) await sql()`delete from billing.partner_course_notes where partner_id=${partner.id}::uuid and section_id=${section}`;
    else await sql()`insert into billing.partner_course_notes(partner_id,section_id,body) values(${partner.id}::uuid,${section},${text})
      on conflict(partner_id,section_id) do update set body=excluded.body, updated_at=now()`;
    return json(req, { saved: !!text });
  }

  throw new HttpError(400, "unknown_action");
}));
