import postgres from 'npm:postgres@3.4.5';
import { fetchNativePublicWebsite } from '../_shared/website-fetch-native.ts';
import { createWebsiteCheckHandler } from '../_shared/website-check-handler.ts';
import { checkWebsiteLimits } from '../_shared/website-check-limits.ts';

const db = postgres(Deno.env.get('SUPABASE_DB_URL') || '', { prepare: false, max: 1, connect_timeout: 4, connection: { statement_timeout: 4000 } });
const encoder = new TextEncoder();
Deno.serve(createWebsiteCheckHandler({
  fetchWebsite: async url => {
    try { return await fetchNativePublicWebsite(url); }
    catch (error) {
      // Internal diagnostics contain no requested URL, response body or raw error message.
      const e = error as { name?: unknown; code?: unknown; message?: unknown };
      const name = typeof e?.name === 'string' && /^[A-Za-z]{1,40}$/.test(e.name) ? e.name : 'Error';
      const code = typeof e?.code === 'string' && /^[A-Z0-9_]{1,60}$/.test(e.code) ? e.code : 'none';
      const reason = typeof e?.message === 'string' && /^(?:Website HTTP error \(\d{3}\)|Incomplete response|Unsupported content encoding|HTML content type required|DNS returned a non-public or invalid address|Website request timed out|Invalid body chunk|Response headers too large|Too many response headers|Duplicate response header)$/.test(e.message) ? e.message : 'unclassified';
      console.error(JSON.stringify({ event: 'website_check_fetch_failed', name, code, reason }));
      throw error;
    }
  },
  checkLimit: async req => {
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!secret) throw Error('unavailable');
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    const hash = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(ip))), x => x.toString(16).padStart(2, '0')).join('');
    // Existing internal counters only. No URL, HTML, email or report is stored.
    return await checkWebsiteLimits(hash, async (counterKey, seconds) => {
      const [row] = await db`select billing.hit(${counterKey}, ${seconds}) as count`;
      return row?.count;
    });
  },
}));
