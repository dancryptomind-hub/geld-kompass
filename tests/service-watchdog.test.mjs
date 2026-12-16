import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessHealth, assessMailStatus, probe, reconcileIncident } from '../scripts/service-watchdog.mjs';
const now = Date.now();
const healthy = { version: 1, checkedAt: new Date(now).toISOString(), database: true, scheduler: true, mailApi: true };
const mail = { components: ['Transactional emails delivery', 'SMTP'].map(name => ({ name, status: 'operational' })) };
test('actual healthy flags and both mail components required', () => {
  assert.deepEqual(assessHealth(healthy, now), []);
  assert.deepEqual(assessMailStatus(mail), []);
  for (const key of ['database', 'scheduler', 'mailApi']) assert.equal(assessHealth({ ...healthy, [key]: false }, now).length, 1);
  assert.ok(assessHealth({ ...healthy, checkedAt: new Date(now - 180000).toISOString() }, now).length);
  assert.ok(assessHealth({ ...healthy, checkedAt: new Date(now + 120000).toISOString() }, now).length);
  assert.ok(assessHealth(null, now).length);
  assert.ok(assessMailStatus({ components: [] }).length);
  assert.ok(assessMailStatus({ components: [{ name: 'SMTP', status: 'major_outage' }] }).length);
});
test('provider outage is detected even if Supabase also cannot answer; no retry', async () => {
  let requests = 0;
  const failures = await probe({ token: 'a'.repeat(64), fetcher: async () => { requests++; throw new Error('network down'); } });
  assert.equal(requests, 2);
  assert.equal(failures.length, 2);
});
test('401 is an alert, never a health proof', async () => {
  const failures = await probe({ token: 'a'.repeat(64), fetcher: async () => new Response('', { status: 401 }) });
  assert.equal(failures.length, 2);
});
test('two simulated outages use the real checks and cannot turn an existing failure green', async () => {
  for (const simulate of ['none', 'supabase', 'mail']) {
    const fetcher = async url => Response.json(url.includes('status.brevo') ? mail : healthy);
    const failures = await probe({ token: 'a'.repeat(64), fetcher, simulate });
    assert.equal(failures.length, simulate === 'none' ? 0 : 1);
    if (simulate !== 'none') assert.match(failures[0], /\[TEST\]/);
  }
});
test('incident lifecycle: first alert, deduplication, changed outage, daily reminder, recovery', async () => {
  const failures = ['Supabase: Prüfpunkt nicht erreichbar'];
  let issue;
  const writes = [];
  const api = async (path, options) => {
    if (!options) return issue ? [issue] : [];
    const body = JSON.parse(options.body); writes.push({ path, ...body });
    if (path === '/issues') issue = { number: 123, body: body.body, updated_at: new Date(now).toISOString() };
    else if (options.method === 'PATCH') Object.assign(issue, body, { updated_at: new Date(now).toISOString() });
    return {};
  };
  assert.equal(await reconcileIncident([], 'healthy', { api, now }), false);
  assert.equal(writes.length, 0);
  assert.equal(await reconcileIncident(failures, 'down', { api, now }), true);
  assert.equal(writes.length, 1);
  assert.equal(await reconcileIncident(failures, 'still down', { api, now: now + 600000 }), false);
  assert.equal(writes.length, 1);
  assert.equal(await reconcileIncident(failures, 'daily', { api, now: now + 86400001 }), true);
  assert.equal(await reconcileIncident(['Mailanbieter: nicht erreichbar'], 'changed', { api, now }), true);
  assert.equal(await reconcileIncident([], 'recovered', { api, now }), false);
  assert.equal(issue.state, 'closed');
  assert.equal(writes.at(-2).body, 'recovered');
});
test('failure to record an incident cannot silently suppress the alert', async () => {
  await assert.rejects(reconcileIncident(['down'], 'down', { api: async () => { throw Error('GitHub unavailable'); } }));
});
