// Gemeinsame Datenbankzugriffe der Kurs-Funktionen.
import { HttpError, sql, userFrom } from "./billing.ts";
import { gesehen, vereine, type Frage, type Spanne } from "./course.ts";

export type Partner = { id: string; userId: string };

// Nur aktive Partner (Bedingungen bestätigt). Alle anderen sind für die Kurse Gäste.
export async function partnerFrom(req: Request): Promise<{ user: Awaited<ReturnType<typeof userFrom>>; partner: Partner | null }> {
  const user = await userFrom(req);
  if (!user) return { user: null, partner: null };
  const r = await sql()`select id from billing.whitelabel_partners where user_id=${user.id}::uuid and status='active'`;
  return { user, partner: r[0] ? { id: r[0].id as string, userId: user.id } : null };
}

export async function requirePartner(req: Request): Promise<Partner> {
  const { user, partner } = await partnerFrom(req);
  if (!user) throw new HttpError(401, "login_required");
  if (!partner) throw new HttpError(403, "partner_required");
  return partner;
}

export async function videoById(id: string) {
  const r = await sql()`select video_id,section_id,module_id,duration_s from billing.partner_course_videos where video_id=${id}`;
  return r[0] ? { id: r[0].video_id as string, section: r[0].section_id as string, module: r[0].module_id as string, duration: Number(r[0].duration_s) } : null;
}

export async function completedVideos(partnerId: string): Promise<Set<string>> {
  const r = await sql()`select video_id from billing.partner_video_progress where partner_id=${partnerId}::uuid and completed_at is not null`;
  return new Set(r.map((x) => x.video_id as string));
}

// Gesehene Spannen dazuzählen; ab 95 % gilt das Video als gesehen (bleibt dann gesehen).
export async function credit(partnerId: string, videoId: string, duration: number, spans: Spanne[]) {
  if (!spans.length) return;
  await sql().begin(async (tx) => {
    await tx`insert into billing.partner_video_progress(partner_id,video_id) values(${partnerId}::uuid,${videoId}) on conflict do nothing`;
    const r = await tx`select ranges from billing.partner_video_progress where partner_id=${partnerId}::uuid and video_id=${videoId} for update`;
    const all = vereine([...(r[0].ranges as Spanne[]), ...spans]);
    await tx`update billing.partner_video_progress set ranges=${tx.json(all)}, completed_at=coalesce(completed_at, ${gesehen(all, duration) ? new Date() : null})
      where partner_id=${partnerId}::uuid and video_id=${videoId}`;
  });
}

export async function questionsBy(filter: { section?: string; ids?: string[] } = {}): Promise<Frage[]> {
  const rows = filter.ids
    ? await sql()`select * from billing.partner_course_questions where question_id = any(${filter.ids})`
    : filter.section
    ? await sql()`select * from billing.partner_course_questions where active and section_id=${filter.section}`
    : await sql()`select * from billing.partner_course_questions where active`;
  return rows.map((r) => ({ id: r.question_id as string, section: r.section_id as string, module: r.module_id as string, kind: r.kind as Frage["kind"], question: r.question as string, answers: r.answers as string[], mandatory: r.mandatory === true }));
}

export const uuid = (v: unknown) => {
  const s = String(v || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) throw new HttpError(400, "invalid_input");
  return s;
};
