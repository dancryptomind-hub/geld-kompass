import { analyzeWebsiteHtml } from './website-check.ts';
const SITE = 'https://geld-kompass.com';
const PUBLIC_KEY = 'sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc';
export function createWebsiteCheckHandler(deps: {
  checkLimit: (req: Request) => Promise<boolean>;
  fetchWebsite: (url: string) => Promise<{html: string; url: string}>;
}) { return async (req: Request) => {
  const origin = req.headers.get('origin') || '';
  const headers = { 'Access-Control-Allow-Origin': origin === 'https://www.geld-kompass.com' ? origin : SITE, 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store', 'Vary': 'Origin' };
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
  // Public, read-only website checker. Publishable-key validation is not a user
  // identity or an abuse defence; persistent limits below bound network work.
  if (req.headers.get('apikey') !== PUBLIC_KEY) return reply({ error: 'unauthorized' }, 401);
  if (origin !== SITE && origin !== 'https://www.geld-kompass.com') return reply({ error: 'origin_not_allowed' }, 403);
  try {
    if (Number(req.headers.get('content-length')) > 2048) return reply({ error: 'too_large' }, 413);
    const reader = req.body?.getReader();
    if (!reader) return reply({ error: 'invalid_request' }, 400);
    let bytes = new Uint8Array(0);
    let bodyTimedOut = false;
    const bodyTimer = setTimeout(() => { bodyTimedOut = true; void reader.cancel(); }, 3000);
    try { while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (bytes.length + value.length > 2048) { await reader.cancel(); return reply({ error: 'too_large' }, 413); }
      const joined = new Uint8Array(bytes.length + value.length); joined.set(bytes); joined.set(value, bytes.length); bytes = joined;
    }
    } finally { clearTimeout(bodyTimer); }
    if (bodyTimedOut) return reply({ error: 'request_timeout' }, 408);
    const input = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof input?.url !== 'string' || input.url.length > 1000 || input.requested !== true) return reply({ error: 'invalid_request' }, 400);
    let allowed: boolean;
    try { allowed = await deps.checkLimit(req); } catch { return reply({ error: 'unavailable' }, 503); }
    if (!allowed) return reply({ error: 'rate_limited' }, 429);
    const page = await deps.fetchWebsite(input.url);
    const report = analyzeWebsiteHtml(page.html, page.url);
    if (report.inputStatus !== 'html') return reply({ error: 'uncheckable' }, 422);
    return reply({ checkedAt: new Date().toISOString(), url: page.url, report });
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: 'invalid_request' }, 400);
    // No original URL or upstream HTML in error output or logs.
    return reply({ error: 'uncheckable' }, 422);
  }
}; }
