import postgres from 'npm:postgres@3.4.5';

// Only availability flags leave this endpoint. No customer or account data.
const db = postgres(Deno.env.get('SUPABASE_DB_URL') || '', {
  prepare: false, max: 1, connect_timeout: 5, idle_timeout: 20,
  connection: { statement_timeout: 5000 },
});
const headers = { 'Cache-Control': 'no-store' };
Deno.serve(async (req: Request) => {
  if (req.method !== 'GET') return new Response('method_not_allowed', { status: 405, headers });
  const token = req.headers.get('x-monitor-token') || '';
  if (!/^[a-f0-9]{64}$/.test(token)) return new Response('unauthorized', { status: 401, headers });
  try {
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), b => b.toString(16).padStart(2, '0')).join('');
    const [auth] = await db`select exists(select 1 from vault.decrypted_secrets where name in ('billing_external_monitor_token_sha256', 'billing_http_monitor_token_sha256') and decrypted_secret=${digest}) as allowed`;
    if (auth?.allowed !== true) return new Response('unauthorized', { status: 401, headers });
    const simulation = req.headers.get('x-monitor-test');
    if (simulation === 'supabase' || simulation === 'mail') {
      return Response.json({ test: true, simulatedOutage: simulation }, { status: 503, headers });
    }
    const [snapshot] = await db`select checked_at, summary from billing.billing_health_snapshot where id=true`;
    const age = Date.now() - Date.parse(snapshot?.checked_at || '');
    const scheduler = Number.isFinite(age) && age >= -60000 && age <= 12 * 60000 &&
      snapshot?.summary?.healthSchedulerConfigured === true && snapshot?.summary?.healthSchedulerStale === false && snapshot?.summary?.cronStale === false;
    // A real authenticated, read-only SMTP statistics request. Discard all data.
    let mailApi = false;
    let mailApiStatus = 'not_configured';
    const key = Deno.env.get('BREVO_API_KEY') || '';
    if (key) {
      try {
        const response = await fetch('https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1', {
          headers: { 'api-key': key, Accept: 'application/json' }, signal: AbortSignal.timeout(6000), redirect: 'error',
        });
        mailApi = response.status === 200;
        mailApiStatus = String(response.status);
        await response.body?.cancel();
      } catch { mailApiStatus = 'unreachable'; }
    }
    return Response.json({ version: 1, checkedAt: new Date().toISOString(), database: true, scheduler, mailApi, mailApiStatus }, { status: scheduler && mailApi ? 200 : 503, headers });
  } catch {
    return Response.json({ error: 'service_unavailable' }, { status: 503, headers });
  }
});
