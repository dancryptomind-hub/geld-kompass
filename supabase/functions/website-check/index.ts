import postgres from 'npm:postgres@3.4.5';
import { fetchPublicWebsite } from '../_shared/website-fetch.ts';
import { createWebsiteCheckHandler } from '../_shared/website-check-handler.ts';

const db = postgres(Deno.env.get('SUPABASE_DB_URL') || '', { prepare: false, max: 1, connect_timeout: 4, connection: { statement_timeout: 4000 } });
const encoder = new TextEncoder();
Deno.serve(createWebsiteCheckHandler({
  fetchWebsite: fetchPublicWebsite,
  checkLimit: async req => {
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!secret) throw Error('unavailable');
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    const hash = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(ip))), x => x.toString(16).padStart(2, '0')).join('');
    // Existing internal counters only. No URL, HTML, email or report is stored.
    const [limits] = await db`select billing.hit(${'website-check:ip:' + hash}, 3600) as ip, billing.hit('website-check:global-hour', 3600) as hour, billing.hit('website-check:global-day', 86400) as day`;
    if (!limits || ![limits.ip, limits.hour, limits.day].every(x => Number.isFinite(Number(x)) && Number(x) > 0)) throw Error('unavailable');
    return Number(limits.ip) <= 3 && Number(limits.hour) <= 60 && Number(limits.day) <= 500;
  },
}));
