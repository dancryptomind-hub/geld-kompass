import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const source = readFileSync(new URL('../supabase/functions/service-health/index.ts', import.meta.url), 'utf8')
  .replace("import postgres from 'npm:postgres@3.4.5';", '')
  .replace('(req: Request)', '(req)');
async function invoke({ authorized = true, dbFails = false, stale = false, mailStatus = 200, simulation, method = 'GET', token = 'a'.repeat(64) } = {}) {
  let handler, requests = 0;
  const context = {
    Response, TextEncoder, Uint8Array, Date, Number, AbortSignal, crypto: webcrypto,
    Deno: { env: { get: name => name === 'BREVO_API_KEY' ? 'private-test-key' : '' }, serve: fn => { handler = fn; } },
    postgres: () => async query => {
      if (dbFails) throw Error('database unreachable');
      if (query.join('').includes('vault.decrypted_secrets')) return [{ allowed: authorized }];
      return [{ checked_at: new Date(Date.now() - (stale ? 900000 : 0)).toISOString(), summary: { healthSchedulerConfigured: true, healthSchedulerStale: false, cronStale: false } }];
    },
    fetch: async () => { requests++; return Response.json({ secretStatistics: 'must never leave endpoint' }, { status: mailStatus }); },
  };
  vm.runInNewContext(source, context);
  const headers = { 'x-monitor-token': token };
  if (simulation) headers['x-monitor-test'] = simulation;
  const response = await handler(new Request('https://example.invalid/service-health', { method, headers }));
  return { status: response.status, body: await response.text(), requests };
}
test('HTTP monitor sees healthy state and receives no provider statistics', async () => {
  const result = await invoke();
  assert.equal(result.status, 200);
  assert.equal(result.requests, 1);
  assert.equal(JSON.parse(result.body).mailApi, true);
  assert.doesNotMatch(result.body, /secretStatistics|private-test-key/);
});
test('HTTP failure for database, stale scheduler and unavailable mail API', async () => {
  for (const options of [{ dbFails: true }, { stale: true }, { mailStatus: 503 }, { mailStatus: 401 }]) {
    assert.equal((await invoke(options)).status, 503);
  }
});
test('synthetic outage requires authorization and does not change services', async () => {
  for (const simulation of ['supabase', 'mail']) {
    const result = await invoke({ simulation });
    assert.equal(result.status, 503);
    assert.deepEqual(JSON.parse(result.body), { test: true, simulatedOutage: simulation });
    assert.equal(result.requests, 0);
    assert.equal((await invoke({ simulation, authorized: false })).status, 401);
  }
});
test('invalid credentials, unsupported methods and unknown simulation cannot report test success', async () => {
  assert.equal((await invoke({ token: 'invalid', simulation: 'mail' })).status, 401);
  assert.equal((await invoke({ method: 'POST' })).status, 405);
  const result = await invoke({ simulation: 'unknown', mailStatus: 503 });
  assert.equal(result.status, 503);
  assert.equal(JSON.parse(result.body).mailApi, false);
});
