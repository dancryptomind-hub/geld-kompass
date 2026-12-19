// POST { action: "get", section_id } | { action: "submit", attempt_id, answers: {frageId: Position} }
// Abschnitts-Quiz erst nach allen Videos des Abschnitts (beim Abrufen UND Abgeben geprüft). Lösungen verlassen den Server nie.
import { handle, HttpError, json, rateLimit, readJson, sql } from "../_shared/billing.ts";
import { bewerte, fehlt, fuerClient, QUIZ_BESTANDEN_ANTEIL, ziehe, zufallSicher, mischen, type Gezogen } from "../_shared/course.ts";
import { completedVideos, questionsBy, requireOpenLesson, requirePartner, sichtbar, uuid } from "../_shared/course-db.ts";

async function missing(partnerId: string, section: string) {
  const v = await sql()`select video_id from billing.partner_course_videos where section_id=${section}`;
  if (!v.length || !sichtbar(section)) throw new HttpError(404, "section_unknown");
  return fehlt(v.map((x) => x.video_id as string), await completedVideos(partnerId));
}

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const body = await readJson(req);
  const partner = await requirePartner(req);
  await rateLimit(req, "course_quiz", 60, 600, partner.id);

  if (body.action === "get") {
    const section = String(body.section_id || "");
    const open = await missing(partner.id, section);
    if (open.length) return json(req, { error: "videos_missing", missing: open }, 403);
    await requireOpenLesson(partner.id, section);
    const fragen = mischen(await questionsBy({ section }), zufallSicher);
    if (!fragen.length) throw new HttpError(404, "no_questions");
    const gezogen = fragen.map((f) => ziehe(f, zufallSicher));
    const a = await sql()`insert into billing.partner_quiz_attempts(partner_id,kind,section_id,questions) values(${partner.id}::uuid,'quiz',${section},${sql().json(gezogen)}) returning id`;
    return json(req, { attempt_id: a[0].id, questions: gezogen.map((g, i) => fuerClient(g, fragen[i])) });
  }

  if (body.action === "submit") {
    const id = uuid(body.attempt_id);
    const a = (await sql()`select section_id,questions from billing.partner_quiz_attempts where id=${id}::uuid and partner_id=${partner.id}::uuid and kind='quiz' and submitted_at is null`)[0];
    if (!a) throw new HttpError(409, "attempt_closed");
    const open = await missing(partner.id, a.section_id as string);
    if (open.length) return json(req, { error: "videos_missing", missing: open }, 403);
    await requireOpenLesson(partner.id, a.section_id as string);
    const gezogen = a.questions as Gezogen[];
    const fragen = new Map((await questionsBy({ ids: gezogen.map((g) => g.id) })).map((f) => [f.id, f]));
    const r = bewerte(gezogen, (body.answers || {}) as Record<string, unknown>, fragen);
    const passed = r.richtig >= Math.ceil(gezogen.length * QUIZ_BESTANDEN_ANTEIL);
    const u = await sql()`update billing.partner_quiz_attempts set submitted_at=now(), correct=${r.richtig}, passed=${passed} where id=${id}::uuid and submitted_at is null returning id`;
    if (!u[0]) throw new HttpError(409, "attempt_closed");
    return json(req, { correct: r.richtig, total: gezogen.length, passed });
  }

  throw new HttpError(400, "unknown_action");
}));
