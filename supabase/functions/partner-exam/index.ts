// POST { action: "status"|"start"|"submit"|"certificate"|"withdraw"|"revoke" }
// Abschlussprüfung: erst nach allen Videos, 30 Fragen, 80 % und alle Pflichtfragen, nächster Versuch nach 24 Stunden.
// Zertifikat mit zufälliger Nummer; bleibt nach dem Ausstieg gültig, nur bei Missbrauch sperrt die Verwaltung.
import { handle, HttpError, json, rateLimit, readJson, sql, userFrom } from "../_shared/billing.ts";
import { bewerte, fehlt, fuerClient, pruefungBestanden, wartenBis, WARTEZEIT_H, zertifikatNummer, ziehe, zufallSicher, ziehePruefung, type Gezogen } from "../_shared/course.ts";
import { completedVideos, lessonState, MODULE_AKTIV, questionsBy, requirePartner, sichtbar, uuid, type Partner } from "../_shared/course-db.ts";

async function missing(partnerId: string) {
  const v = await sql()`select video_id,module_id from billing.partner_course_videos where video_id not in ('intro','ende')`;
  const aktiv = v.filter((x) => sichtbar(x.module_id as string));
  const vorhanden = new Set(aktiv.map((x) => x.module_id as string));
  // Fehlt ein Modul in der Videoliste, kann niemand prüfen (statt still zu wenig zu verlangen).
  if (MODULE_AKTIV.some((m) => !vorhanden.has(m))) throw new HttpError(503, "course_not_configured");
  return fehlt(aktiv.map((x) => x.video_id as string), await completedVideos(partnerId));
}

// Die Prüfung öffnet erst, wenn auch jedes Abschnitts-Quiz bestanden ist.
async function openQuizzes(partnerId: string) {
  const st = await lessonState(partnerId);
  return st.liste.map((l) => l.id).filter((id) => st.mitQuiz.has(id) && !st.bestanden.has(id));
}

async function lastStart(partner: Partner) {
  const r = await sql()`select started_at from billing.partner_quiz_attempts where partner_id=${partner.id}::uuid and kind='exam' order by started_at desc limit 1`;
  return r[0] ? new Date(r[0].started_at as string).getTime() : null;
}

const certificateOf = async (partnerId: string) =>
  (await sql()`select number,holder_name,issued_at,status from billing.partner_certificates where partner_id=${partnerId}::uuid and status in ('valid','withdrawn')`)[0] || null;

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const body = await readJson(req);
  const action = String(body.action || "");

  if (action === "revoke") {
    const user = await userFrom(req);
    if (!user || user.app_metadata?.gk_admin !== true) throw new HttpError(403, "admin_required");
    const reason = String(body.reason || "").trim();
    if (reason.length < 5) throw new HttpError(400, "reason_required");
    const u = await sql()`update billing.partner_certificates set status='revoked', revoked_reason=${reason}, revoked_at=now() where number=${String(body.number || "")} and status<>'revoked' returning number`;
    if (!u[0]) throw new HttpError(404, "not_found");
    return json(req, { revoked: u[0].number });
  }

  const partner = await requirePartner(req);
  await rateLimit(req, "course_exam", 60, 600, partner.id);

  if (action === "status") {
    const open = await missing(partner.id);
    const passed = (await sql()`select 1 from billing.partner_quiz_attempts where partner_id=${partner.id}::uuid and kind='exam' and passed limit 1`).length > 0;
    return json(req, { missing_videos: open, missing_quizzes: await openQuizzes(partner.id), wait_ms: wartenBis(await lastStart(partner), Date.now()), passed, certificate: await certificateOf(partner.id) });
  }

  if (action === "start") {
    const open = await missing(partner.id);
    if (open.length) return json(req, { error: "videos_missing", missing: open }, 403);
    const quiz = await openQuizzes(partner.id);
    if (quiz.length) return json(req, { error: "quizzes_missing", missing: quiz }, 403);
    // Offener Versuch wird fortgesetzt (Neuladen zieht keine neuen Fragen).
    const offen = (await sql()`select id,questions from billing.partner_quiz_attempts where partner_id=${partner.id}::uuid and kind='exam' and submitted_at is null and started_at>now()-make_interval(hours=>${WARTEZEIT_H}) order by started_at desc limit 1`)[0];
    if (offen) {
      const gezogen = offen.questions as Gezogen[];
      const fragen = new Map((await questionsBy({ ids: gezogen.map((g) => g.id) })).map((f) => [f.id, f]));
      return json(req, { attempt_id: offen.id, questions: gezogen.map((g) => fuerClient(g, fragen.get(g.id)!)) });
    }
    const wait = wartenBis(await lastStart(partner), Date.now());
    if (wait > 0) return json(req, { error: "wait", wait_ms: wait }, 429);
    const fragen = ziehePruefung(await questionsBy(), zufallSicher, MODULE_AKTIV);
    if (!fragen) throw new HttpError(503, "course_not_configured");
    const gezogen = fragen.map((f) => ziehe(f, zufallSicher));
    const a = await sql()`insert into billing.partner_quiz_attempts(partner_id,kind,questions) values(${partner.id}::uuid,'exam',${sql().json(gezogen)}) returning id`;
    return json(req, { attempt_id: a[0].id, questions: gezogen.map((g, i) => fuerClient(g, fragen[i])) });
  }

  if (action === "submit") {
    const id = uuid(body.attempt_id);
    const a = (await sql()`select questions from billing.partner_quiz_attempts where id=${id}::uuid and partner_id=${partner.id}::uuid and kind='exam' and submitted_at is null and started_at>now()-make_interval(hours=>${WARTEZEIT_H})`)[0];
    if (!a) throw new HttpError(409, "attempt_closed");
    const open = await missing(partner.id);
    if (open.length) return json(req, { error: "videos_missing", missing: open }, 403);
    const gezogen = a.questions as Gezogen[];
    const fragen = new Map((await questionsBy({ ids: gezogen.map((g) => g.id) })).map((f) => [f.id, f]));
    const r = bewerte(gezogen, (body.answers || {}) as Record<string, unknown>, fragen);
    const passed = pruefungBestanden(r.richtig, r.pflichtFalsch);
    const u = await sql()`update billing.partner_quiz_attempts set submitted_at=now(), correct=${r.richtig}, passed=${passed}, weak_modules=${r.schwach} where id=${id}::uuid and submitted_at is null returning id`;
    if (!u[0]) throw new HttpError(409, "attempt_closed");
    return json(req, { passed, correct: r.richtig, total: gezogen.length, rules_ok: r.pflichtFalsch === 0, weak_modules: r.schwach });
  }

  if (action === "certificate") {
    const name = String(body.name || "").replace(/\s+/g, " ").trim();
    if (body.consent !== true) throw new HttpError(400, "consent_required");
    if (name.length < 3 || name.length > 80 || /[<>@\/\\]|https?:/i.test(name)) throw new HttpError(400, "invalid_name");
    const vorhanden = await certificateOf(partner.id);
    if (vorhanden) {
      // Zurückgezogenes Zertifikat wieder veröffentlichen: gleiche Nummer, gleicher Name.
      if (vorhanden.status === "withdrawn") await sql()`update billing.partner_certificates set status='valid' where number=${vorhanden.number}`;
      return json(req, { number: vorhanden.number, name: vorhanden.holder_name });
    }
    const passed = await sql()`select 1 from billing.partner_quiz_attempts where partner_id=${partner.id}::uuid and kind='exam' and passed limit 1`;
    if (!passed[0]) throw new HttpError(403, "exam_not_passed");
    // Wer wegen Missbrauchs gesperrt wurde, bekommt kein neues.
    const gesperrt = await sql()`select 1 from billing.partner_certificates where partner_id=${partner.id}::uuid and status='revoked' limit 1`;
    if (gesperrt[0]) throw new HttpError(403, "certificate_revoked");
    const c = await sql()`insert into billing.partner_certificates(number,partner_id,holder_name) values(${zertifikatNummer(new Date().getUTCFullYear())},${partner.id}::uuid,${name}) returning number,holder_name`;
    return json(req, { number: c[0].number, name: c[0].holder_name });
  }

  if (action === "withdraw") {
    const u = await sql()`update billing.partner_certificates set status='withdrawn' where partner_id=${partner.id}::uuid and status='valid' returning number`;
    if (!u[0]) throw new HttpError(404, "not_found");
    return json(req, { withdrawn: u[0].number });
  }

  throw new HttpError(400, "unknown_action");
}));
