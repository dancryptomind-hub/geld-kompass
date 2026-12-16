// POST { action: "create"|"refresh"|"join"|"ask"|"confirm"|"end" }: gemeinsam ansehen am Fernseher.
// Jedes Mitglied bestätigt am eigenen Handy mit dem eigenen Konto; nur Partner, Gäste werden nicht gespeichert.
import QRCode from "npm:qrcode@1.5.4";
import { handle, HttpError, json, rateLimit, readJson, SITE, sql } from "../_shared/billing.ts";
import { videoOffen, BESTAETIGEN_INNERHALB_S, CODE_GUELTIG_S, MAX_MITGLIEDER, zufallSicher, type Spanne } from "../_shared/course.ts";
import { credit, lessonState, requirePartner, uuid, videoById } from "../_shared/course-db.ts";

const code = () => String(Math.floor(zufallSicher() * 1e6)).padStart(6, "0");

// QR-Code entsteht auf dem Server (kein externer Dienst); er führt zur Kursseite mit dem Beitrittscode.
async function joinCode(c: string) {
  const join_url = `${SITE}/partner/kurs/?code=${c}`;
  const svg = await QRCode.toString(join_url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return { code: c, valid_s: CODE_GUELTIG_S, join_url, qr: "data:image/svg+xml;base64," + btoa(svg) };
}

async function hostGroup(id: unknown, partnerId: string) {
  const g = await sql()`select group_id from billing.partner_group_sessions where group_id=${uuid(id)}::uuid and host_partner_id=${partnerId}::uuid and ended_at is null`;
  if (!g[0]) throw new HttpError(403, "not_host");
  return g[0].group_id as string;
}

Deno.serve(handle(async (req) => {
  if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
  const body = await readJson(req);
  const partner = await requirePartner(req);
  await rateLimit(req, "course_group", 120, 600, partner.id);
  const action = String(body.action || "");

  if (action === "create") {
    await sql()`update billing.partner_group_sessions set ended_at=now() where host_partner_id=${partner.id}::uuid and ended_at is null`;
    const c = code();
    const g = await sql()`insert into billing.partner_group_sessions(host_partner_id,join_code,code_expires_at) values(${partner.id}::uuid,${c},now()+make_interval(secs=>${CODE_GUELTIG_S})) returning group_id`;
    await sql()`delete from billing.partner_group_members where partner_id=${partner.id}::uuid`;
    await sql()`insert into billing.partner_group_members(group_id,partner_id) values(${g[0].group_id}::uuid,${partner.id}::uuid)`;
    return json(req, { group_id: g[0].group_id, ...await joinCode(c) });
  }

  if (action === "refresh") {
    const id = await hostGroup(body.group_id, partner.id), c = code();
    await sql()`update billing.partner_group_sessions set join_code=${c}, code_expires_at=now()+make_interval(secs=>${CODE_GUELTIG_S}) where group_id=${id}::uuid`;
    return json(req, await joinCode(c));
  }

  if (action === "join") {
    await rateLimit(req, "course_group_join", 10, 600, partner.id); // gegen Durchprobieren des Codes
    const c = String(body.code || "");
    if (!/^[0-9]{6}$/.test(c)) throw new HttpError(400, "invalid_code");
    const res = await sql().begin(async (tx) => {
      const g = (await tx`select group_id from billing.partner_group_sessions where join_code=${c} and ended_at is null and code_expires_at>now() order by created_at desc limit 1 for update`)[0];
      if (!g) return "invalid_code";
      const n = (await tx`select count(*)::int as n, bool_or(partner_id=${partner.id}::uuid) as da from billing.partner_group_members where group_id=${g.group_id}::uuid`)[0];
      if (!n.da && n.n >= MAX_MITGLIEDER) return "group_full";
      await tx`delete from billing.partner_group_members where partner_id=${partner.id}::uuid and group_id<>${g.group_id}::uuid`;
      await tx`delete from billing.partner_video_sessions where partner_id=${partner.id}::uuid and group_id is null`;
      await tx`insert into billing.partner_group_members(group_id,partner_id) values(${g.group_id}::uuid,${partner.id}::uuid) on conflict do nothing`;
      return g.group_id as string;
    });
    if (res === "invalid_code" || res === "group_full") throw new HttpError(409, res);
    return json(req, { group_id: res });
  }

  if (action === "ask") {
    const id = await hostGroup(body.group_id, partner.id), nr = String(10 + Math.floor(zufallSicher() * 90));
    // Letzte Nachfrage verpasst: das Vorgemerkte verfällt.
    await sql()`update billing.partner_group_members set pending='{}'::jsonb where group_id=${id}::uuid and not answered`;
    await sql()`update billing.partner_group_members set answered=false where group_id=${id}::uuid`;
    await sql()`update billing.partner_group_sessions set presence_number=${nr}, presence_expires_at=now()+make_interval(secs=>${BESTAETIGEN_INNERHALB_S}) where group_id=${id}::uuid`;
    return json(req, { number: nr, valid_s: BESTAETIGEN_INNERHALB_S });
  }

  if (action === "confirm") {
    const id = uuid(body.group_id);
    const res = await sql().begin(async (tx) => {
      const m = (await tx`select m.pending, m.answered, g.presence_number, g.presence_expires_at>now() as frisch
        from billing.partner_group_members m join billing.partner_group_sessions g using(group_id)
        where m.group_id=${id}::uuid and m.partner_id=${partner.id}::uuid for update of m`)[0];
      if (!m) return null;
      if (m.answered) return { open: false, pending: {} as Record<string, Spanne[]> };
      // Genau ein Versuch je Nachfrage, egal ob richtig.
      await tx`update billing.partner_group_members set answered=true, pending='{}'::jsonb where group_id=${id}::uuid and partner_id=${partner.id}::uuid`;
      const gilt = m.frisch === true && String(body.number || "") === m.presence_number;
      return { open: true, pending: (gilt ? m.pending : {}) as Record<string, Spanne[]> };
    });
    if (!res) throw new HttpError(403, "not_member");
    if (!res.open) throw new HttpError(409, "nothing_to_confirm");
    const videos = Object.entries(res.pending);
    // Auch in der Gruppe zählt nur, was für dieses Mitglied schon offen ist (sonst ließe sich die Reihenfolge über die Gruppe umgehen).
    let angerechnet = 0;
    for (const [vid, spans] of videos) {
      const v = await videoById(vid);
      if (v && videoOffen(v.id, v.section, await lessonState(partner.id))) { await credit(partner.id, v.id, v.duration, spans); angerechnet++; }
    }
    return json(req, { credited: angerechnet > 0, ...(angerechnet < videos.length ? { locked: videos.length - angerechnet } : {}) });
  }

  if (action === "end") {
    const id = await hostGroup(body.group_id, partner.id);
    await sql()`update billing.partner_group_sessions set ended_at=now() where group_id=${id}::uuid`;
    await sql()`delete from billing.partner_video_sessions where partner_id=${partner.id}::uuid and group_id=${id}::uuid`;
    return json(req, { ok: true });
  }

  throw new HttpError(400, "unknown_action");
}));
