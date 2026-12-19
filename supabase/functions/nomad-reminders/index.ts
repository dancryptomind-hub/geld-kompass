import { createClient, type User } from "npm:@supabase/supabase-js@2.49.4";
import postgres from "npm:postgres@3.4.5";
import webpush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";

const origins = new Set(["https://geld-kompass.com", "https://www.geld-kompass.com"]);
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const auth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth;
const kinds = new Set(["visa", "visa-expiry", "schengen"]);

function plus(user?: User | null) {
  const m = user?.app_metadata;
  return !!user?.email && !!user.email_confirmed_at && !user.is_anonymous &&
    (m?.gk_admin === true || (m?.gk_plus?.active === true && Number(m.gk_plus.until) > Date.now()));
}

function subscription(input: unknown) {
  if (input == null) return null;
  const p = input as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (typeof p.endpoint !== "string" || p.endpoint.length > 2048) throw new Error("invalid_push");
  const url = new URL(p.endpoint);
  const host = url.hostname;
  if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash ||
    !(host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
      host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
      host === "notify.windows.com" || host.endsWith(".notify.windows.com"))) throw new Error("invalid_push");
  if (!/^[\w-]{87}$/.test(p.keys?.p256dh ?? "") || !/^[\w-]{22}$/.test(p.keys?.auth ?? "")) {
    throw new Error("invalid_push");
  }
  return { endpoint: url.href, keys: { p256dh: p.keys!.p256dh!, auth: p.keys!.auth! } };
}

async function config() {
  const [current] = await sql`select * from gk_private.nomad_config where id`;
  if (current.vapid_public) return current;
  const key = webpush.generateVAPIDKeys();
  await sql`update gk_private.nomad_config set vapid_public=${key.publicKey}, vapid_private=${key.privateKey}
    where id and vapid_public is null`;
  const [updated] = await sql`select * from gk_private.nomad_config where id`;
  return updated;
}

function date(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
}

async function save(user: User, body: Record<string, unknown>) {
  const push = subscription(body.push);
  if (typeof body.email !== "boolean" || !Array.isArray(body.deadlines) || body.deadlines.length > 3) throw new Error("invalid_settings");
  if (!body.email && !push) {
    await sql`delete from gk_private.nomad_preferences where user_id=${user.id}`;
    return;
  }
  const zone = String(body.zone ?? "UTC");
  if (zone.length > 70 || !/^[A-Za-z0-9_+/-]+$/.test(zone) ||
    !(await sql`select 1 from pg_timezone_names where name=${zone}`).length) throw new Error("invalid_timezone");
  const deadlines = body.deadlines.map(d => {
    if (!d || !kinds.has(d.kind) || !date(d.date) ||
      Number(new Date(d.date)) > Date.now() + 3660 * 86400000 ||
      typeof d.trip !== "string" || !/^[a-f0-9]{64}$/.test(d.trip)) throw new Error("invalid_deadline");
    return {kind: d.kind as string, date: d.date, key: d.trip};
  });
  await sql.begin(async tx => {
    await tx`insert into gk_private.nomad_preferences (user_id,email_enabled,push_subscription,lang)
      values (${user.id},${body.email as boolean},${push ? tx.json(push) : null},${body.lang === "en" ? "en" : "de"})
      on conflict (user_id) do update set email_enabled=excluded.email_enabled,
      push_subscription=excluded.push_subscription,lang=excluded.lang,updated_at=now()`;
    await tx`delete from gk_private.nomad_deliveries where user_id=${user.id} and sent_at is null
      and not (channel=any(${[...(body.email ? ["email"] : []), ...(push ? ["push"] : [])]}::text[])
      and (event_key,kind,deadline) in (select x.key,x.kind,x.date::date from
        jsonb_to_recordset(${tx.json(deadlines)}::jsonb) x(key text,kind text,date text)))`;
    for (const d of deadlines) {
      await tx`insert into gk_private.nomad_deliveries (user_id,event_key,kind,deadline,lead,channel,due_at,expires_at)
        select ${user.id},${d.key},${d.kind},${d.date}::date,n.lead,c.channel,
          (${d.date}::date-n.lead+time '09:00') at time zone ${zone},
          (${d.date}::date-n.lead+1+time '00:00') at time zone ${zone}
        from (values (7),(3),(1),(0)) n(lead)
        cross join unnest(${[...(body.email ? ["email"] : []), ...(push ? ["push"] : [])]}::text[]) c(channel)
        where (${d.date}::date-n.lead+1+time '00:00') at time zone ${zone} > now()
        on conflict (user_id,event_key,kind,deadline,lead,channel) do update
        set due_at=excluded.due_at,expires_at=excluded.expires_at
        where gk_private.nomad_deliveries.sent_at is null`;
    }
    await tx`delete from gk_private.nomad_deliveries where user_id=${user.id} and expires_at<now()-interval '30 days'`;
  });
}

async function dispatch() {
  const cfg = await config();
  const rows = await sql`with pending as (
    select user_id,event_key,kind,deadline,lead,channel from gk_private.nomad_deliveries
    where sent_at is null and attempts<4 and due_at<=now() and expires_at>now() and retry_at<=now()
    order by due_at limit 12 for update skip locked
  ), leased as (
    update gk_private.nomad_deliveries d set attempts=d.attempts+1,retry_at=now()+interval '10 min'
    from pending p where (d.user_id,d.event_key,d.kind,d.deadline,d.lead,d.channel)=
      (p.user_id,p.event_key,p.kind,p.deadline,p.lead,p.channel) returning d.*
  ) select l.*,l.deadline::text as date_text,p.lang,p.push_subscription,p.email_enabled
    from leased l join gk_private.nomad_preferences p using(user_id)`;
  const results = await Promise.allSettled(rows.map(async row => {
    const {data,error} = await auth.admin.getUserById(row.user_id);
    if (error) throw new Error("account_lookup_failed");
    if (!plus(data.user)) return false;
    const en = row.lang === "en";
    const title = en ? "Geld-Kompass Pro · Travel reminder" : "Geld-Kompass Pro · Reiseerinnerung";
    const label = row.kind === "visa-expiry" ? (en ? "Recorded visa expiry" : "Eingetragener Visumablauf") :
      row.kind === "schengen" ? (en ? "Estimated Schengen deadline" : "Errechnete Schengen-Frist") :
      (en ? "Recorded departure deadline" : "Eingetragene Ausreisefrist");
    const link = en ? "/app/?lang=en#nomad" : "/app/#nomad";
    const tag = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(
      [row.user_id,row.event_key,row.kind,row.date_text,row.lead].join(":")));
    const id = Array.from(new Uint8Array(tag), x=>x.toString(16).padStart(2,"0")).join("");
    if (row.channel === "push" && row.push_subscription) {
      try {
        await webpush.sendNotification(row.push_subscription, JSON.stringify({
          kind:"nomad", title, body:en ? "A recorded travel deadline is approaching. Open Nomad mode for details." :
            "Eine gespeicherte Reisefrist steht bevor. Öffne den Nomaden-Modus für Details.", link, tag:id,
        }), {TTL:3600, timeout:9000, vapidDetails:{
          subject:"mailto:kontakt@geld-kompass.com",publicKey:cfg.vapid_public,privateKey:cfg.vapid_private,
        }});
      } catch (error) {
        if ([404,410].includes((error as {statusCode?: number}).statusCode ?? 0)) {
          await sql`update gk_private.nomad_preferences set push_subscription=null
            where user_id=${row.user_id} and push_subscription=${sql.json(row.push_subscription)}`;
        }
        throw new Error("push_delivery_failed");
      }
    } else if (row.channel === "email" && row.email_enabled) {
      const key = Deno.env.get("BREVO_API_KEY");
      if (!key) throw new Error("missing_email_provider");
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method:"POST", signal:AbortSignal.timeout(9000),
        headers:{"api-key":key,"Content-Type":"application/json"},
        body:JSON.stringify({sender:{name:"Geld-Kompass Pro",email:"kontakt@geld-kompass.com"},
          to:[{email:data.user!.email}], subject:title, headers:{idempotencyKey:id},
          textContent:label+" · "+row.date_text+"\nhttps://geld-kompass.com"+link+
            (en ? "\nManage reminders in Nomad mode." : "\nErinnerungen im Nomaden-Modus verwalten.")}),
      });
      if (!response.ok) throw new Error("email_delivery_failed");
    } else return false;
    await sql`update gk_private.nomad_deliveries set sent_at=now()
      where (user_id,event_key,kind,deadline,lead,channel)=
        (${row.user_id},${row.event_key},${row.kind},${row.date_text}::date,${row.lead},${row.channel})`;
    return true;
  }));
  const failed = results.filter(r=>r.status==="rejected").length;
  if (failed) console.error("nomad dispatch failures", failed);
  return { claimed:rows.length, delivered:results.filter(r=>r.status==="fulfilled" && r.value).length, failed };
}

Deno.serve(async req => {
  const origin=req.headers.get("origin") ?? "";
  const headers={"Cache-Control":"no-store","Content-Type":"application/json","Vary":"Origin",
    "Access-Control-Allow-Origin":origins.has(origin)?origin:"https://geld-kompass.com",
    "Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
  const response=(body:unknown,status=200)=>Response.json(body,{status,headers});
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(req.method!=="POST") return response({error:"method_not_allowed"},405);
  if(!req.headers.get("authorization")?.startsWith("Bearer ")) return response({error:"unauthorized"},401);
  const token=req.headers.get("authorization")!.slice(7);
  try {
    const reader=req.body?.getReader();
    if(!reader) return response({error:"invalid_body"},400);
    const decoder=new TextDecoder();
    let raw="",size=0;
    for (;;) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>8192) {await reader.cancel();return response({error:"body_too_large"},413);}
      raw+=decoder.decode(value,{stream:true});
    }
    let body;
    try {body=JSON.parse(raw+decoder.decode());} catch {return response({error:"invalid_body"},400);}
    if(!body || typeof body!=="object") return response({error:"invalid_body"},400);
    if(body.action==="dispatch"){
      const [{worker_token}]=await sql`select worker_token from gk_private.nomad_config where id`;
      const encode=new TextEncoder();
      const actual=encode.encode(token),expected=encode.encode(worker_token);
      if(actual.length!==expected.length||!timingSafeEqual(actual,expected)) return response({error:"forbidden"},403);
      return response(await dispatch());
    }
    const {data,error}=await auth.getUser(token);
    if(error||!plus(data?.user)) return response({error:"plus_required"},403);
    if(body.action==="status"){
      const [pref]=await sql`select email_enabled,push_subscription is not null as push_enabled
        from gk_private.nomad_preferences where user_id=${data.user!.id}`;
      return response({publicKey:(await config()).vapid_public,email:!!pref?.email_enabled,push:!!pref?.push_enabled});
    }
    if(body.action!=="save") return response({error:"invalid_action"},400);
    try {await save(data.user!,body);} catch(error){
      if(error instanceof Error && /^(invalid_|Invalid URL)/.test(error.message)) return response({error:"invalid_settings"},400);
      throw error;
    }
    return response({ok:true});
  } catch {
    console.error("nomad reminders request failed");
    return response({error:"server_error"},500);
  }
});
