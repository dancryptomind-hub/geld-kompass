// POST { action: "url"|"uebung"|"start"|"beat"|"progress" }
// Videofortschritt serverseitig: gezählt wird nur, was in der vergangenen Zeit wirklich laufen konnte (Vorspulen zählt nicht).
// Videos kommen als befristete Links aus dem privaten Speicher "partner-course"; Gäste nur Einführung und Modul 1, ohne Anrechnung.
import { admin, handle, HttpError, json, rateLimit, readJson, sql } from "../_shared/billing.ts";
import { darfSehen, meldung, type Spanne } from "../_shared/course.ts";
import { completedVideos, credit, lessonState, partnerFrom, requireOpenLesson, requireOpenVideo, requirePartner, sichtbar, uuid, VERSTECKT, videoById } from "../_shared/course-db.ts";

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const body = await readJson(req);
  const action = String(body.action || "");

  if (action === "url") {
    await rateLimit(req, "course_url", 120, 600);
    const { partner } = await partnerFrom(req);
    const v = await videoById(String(body.video_id || ""));
    if (!v) throw new HttpError(404, "video_unknown");
    if (!darfSehen(v.id, !!partner)) throw new HttpError(403, "partner_required");
    if (partner) await requireOpenVideo(partner.id, v.id, v.section);
    const lang = body.lang === "en" ? "en" : "de";
    const { data, error } = await admin().storage.from("partner-course").createSignedUrl(`${lang}/${v.id}.mp4`, 3 * 3600);
    if (error || !data?.signedUrl) throw new HttpError(404, "video_missing");
    return json(req, { url: data.signedUrl, duration_s: v.duration, credit: !!partner });
  }

  if (action === "uebung") {
    // Übungstexte: Partner alle, Gäste nur Modul 1. Die Texte stehen nur in der Datenbank.
    await rateLimit(req, "course_exercise", 120, 600);
    const section = String(body.section_id || "");
    if (!sichtbar(section)) throw new HttpError(404, "exercise_unknown");
    const { partner } = await partnerFrom(req);
    if (!partner && !section.startsWith("M01.")) throw new HttpError(403, "partner_required");
    if (partner) await requireOpenLesson(partner.id, section);
    const r = (await sql()`select script,drill,homework from billing.partner_course_exercises where section_id=${section}`)[0];
    if (!r) throw new HttpError(404, "exercise_unknown");
    return json(req, { skript: r.script, drill: r.drill, hausaufgabe: r.homework });
  }

  const partner = await requirePartner(req);
  await rateLimit(req, "course_watch", 200, 600, partner.id);

  if (action === "progress") {
    const st = await lessonState(partner.id);
    return json(req, { completed: [...await completedVideos(partner.id)].sort(), lessons_open: [...st.offen], lessons_done: [...st.fertig], quiz_passed: [...st.bestanden].sort(), hidden_modules: [...VERSTECKT] });
  }

  const pos = Number(body.pos);
  if (!Number.isFinite(pos) || pos < 0) throw new HttpError(400, "invalid_input");

  if (action === "start") {
    const v = await videoById(String(body.video_id || ""));
    if (!v) throw new HttpError(404, "video_unknown");
    await requireOpenVideo(partner.id, v.id, v.section);
    let groupId: string | null = null;
    if (body.group_id) {
      groupId = uuid(body.group_id);
      const g = await sql()`select 1 from billing.partner_group_sessions where group_id=${groupId}::uuid and host_partner_id=${partner.id}::uuid and ended_at is null`;
      if (!g[0]) throw new HttpError(403, "not_host");
    } else {
      // Allein weiterschauen heißt: die Gruppe verlassen.
      await sql()`delete from billing.partner_group_members where partner_id=${partner.id}::uuid`;
    }
    await sql()`insert into billing.partner_video_sessions(partner_id,video_id,group_id,started_at,last_at,last_pos,playing,credited_s)
      values(${partner.id}::uuid,${v.id},${groupId}::uuid,now(),now(),${Math.min(pos, v.duration)},false,0)
      on conflict(partner_id) do update set video_id=excluded.video_id, group_id=excluded.group_id, started_at=now(), last_at=now(), last_pos=excluded.last_pos, playing=false, credited_s=0`;
    return json(req, { ok: true });
  }

  if (action === "beat") {
    // Sitzung sperren, damit gleichzeitige Meldungen nicht doppelt gutschreiben.
    const step = await sql().begin(async (tx) => {
      const s = (await tx`select * from billing.partner_video_sessions where partner_id=${partner.id}::uuid for update`)[0];
      if (!s) return null;
      const now = (await tx`select extract(epoch from clock_timestamp())*1000 as ms`)[0].ms;
      const r = meldung({ start: new Date(s.started_at).getTime(), pos: Number(s.last_pos), zeit: new Date(s.last_at).getTime(), spielt: s.playing, gutS: Number(s.credited_s) }, pos, body.playing === true, Number(now));
      await tx`update billing.partner_video_sessions set last_pos=${r.sitzung.pos}, last_at=to_timestamp(${r.sitzung.zeit / 1000}), playing=${r.sitzung.spielt}, credited_s=${r.sitzung.gutS} where partner_id=${partner.id}::uuid`;
      return { video: s.video_id as string, group: s.group_id as string | null, neu: r.neu as Spanne | null };
    });
    if (!step) throw new HttpError(409, "no_session");
    const v = await videoById(step.video);
    if (step.neu && v) {
      if (step.group) {
        // Gruppe: erst vormerken, gutgeschrieben wird nach der Bestätigung am eigenen Handy.
        await sql()`update billing.partner_group_members set pending = jsonb_set(pending, array[${v.id}], coalesce(pending->${v.id},'[]'::jsonb) || ${sql().json([step.neu])}) where group_id=${step.group}::uuid`;
      } else await credit(partner.id, v.id, v.duration, [step.neu]);
    }
    return json(req, { ok: true, completed: v ? (await completedVideos(partner.id)).has(v.id) : false });
  }

  throw new HttpError(400, "unknown_action");
}));
