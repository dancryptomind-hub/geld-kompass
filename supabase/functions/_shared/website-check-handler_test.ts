import { createWebsiteCheckHandler } from './website-check-handler.ts';
function assert(value: unknown, message: string) { if (!value) throw Error(message); }
const headers = { origin: 'https://geld-kompass.com', apikey: 'sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc', 'content-type': 'application/json' };
function req(input: unknown = { url: 'https://example.com/', requested: true }, custom = {}) { return new Request('https://service.test/', { method: 'POST', headers: { ...headers, ...custom }, body: JSON.stringify(input) }); }
Deno.test('checker rejects missing key, foreign origin, wrong method and consent before network', async () => {
  let calls = 0; const handler = createWebsiteCheckHandler({ checkLimit: async () => { calls++; return true; }, fetchWebsite: async () => { calls++; throw Error(); } });
  assert((await handler(req(undefined, {apikey: ''}))).status === 401, 'key');
  assert((await handler(req(undefined, {origin: 'https://evil.example'}))).status === 403, 'origin');
  assert((await handler(new Request('https://service.test/'))).status === 405, 'method');
  assert((await handler(req({url: 'https://example.com/'}))).status === 400, 'request required');
  assert((await handler(req({url: 'x'.repeat(3000), requested: true}))).status === 413, 'body bounded');
  assert(calls === 0, 'no work before validation');
});
Deno.test('checker fails closed on limit outage or exhausted limit without upstream work', async () => {
  let calls = 0;
  const fetchWebsite = async () => { calls++; throw Error(); };
  const down = createWebsiteCheckHandler({ checkLimit: async () => { throw Error(); }, fetchWebsite });
  assert((await down(req())).status === 503, 'DB outage must stop');
  const limited = createWebsiteCheckHandler({ checkLimit: async () => false, fetchWebsite });
  assert((await limited(req())).status === 429, 'limit must stop');
  assert(calls === 0, 'no upstream');
});
Deno.test('checker reports only fetched HTML and uncheckable pages never become a negative report', async () => {
  const checkLimit = async () => true;
  for (const html of ['not html', '{"value":1}', '']) {
    const handler = createWebsiteCheckHandler({ checkLimit, fetchWebsite: async () => ({html, url: 'https://example.com/'}) });
    const result = await handler(req()); assert(result.status === 422, 'wrong content');
    assert(!(await result.json()).report, 'no fabricated report');
  }
  const handler = createWebsiteCheckHandler({ checkLimit, fetchWebsite: async () => ({html: '<html><title>Example &amp; test</title><meta name="viewport" content="width=device-width"></html>', url: 'https://example.com/'}) });
  const result = await handler(req()); const value = await result.json();
  assert(result.status === 200 && value.report.title === 'Example & test' && value.report.viewport, 'independent expected content');
  assert(result.headers.get('cache-control') === 'no-store', 'no caching');
});

Deno.test('checker cancels a stalled request body without consuming a limit or fetching', async () => {
  let calls = 0; let cancelled = false;
  const body = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
  const handler = createWebsiteCheckHandler({ checkLimit: async () => { calls++; return true; }, fetchWebsite: async () => { calls++; throw Error(); } });
  const response = await handler(new Request('https://service.test/', { method: 'POST', headers, body }));
  assert(response.status === 408, 'stalled body must time out');
  assert(cancelled && calls === 0, 'body cancelled before any persistent or upstream work');
});
