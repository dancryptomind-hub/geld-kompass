import { pathToFileURL } from 'node:url';

export const endpoint = 'https://cwznthfefbeglamnwyry.supabase.co/functions/v1/service-health';
const statusUrl = 'https://status.brevo.com/api/v2/summary.json';
const requiredComponents = ['Transactional emails delivery', 'SMTP'];
export function assessHealth(body, now = Date.now()) {
  const age = now - Date.parse(body?.checkedAt || '');
  if (body?.version !== 1 || !Number.isFinite(age) || age < -60000 || age > 120000) return ['Supabase: ungültige oder veraltete Antwort'];
  const failures = [];
  if (body.database !== true) failures.push('Supabase: Datenbank nicht erreichbar');
  if (body.scheduler !== true) failures.push('Supabase: automatische Prüfung ausgefallen oder veraltet');
  if (body.mailApi !== true) failures.push('Mailanbieter: authentifizierter API-Aufruf fehlgeschlagen');
  return failures;
}
export function assessMailStatus(body) {
  if (!Array.isArray(body?.components)) return ['Mailanbieter: Statusabfrage ungültig'];
  return requiredComponents.flatMap(name => {
    const component = body.components.find(c => c.name === name);
    return component?.status === 'operational' ? [] : [`Mailanbieter: ${name} gestört oder unbekannt`];
  });
}
export async function probe({ token, fetcher = fetch, simulate = 'none' }) {
  if (!['none', 'supabase', 'mail'].includes(simulate)) throw new Error('Invalid simulation');
  if (!/^[a-f0-9]{64}$/.test(token || '')) throw new Error('Monitor-Zugang fehlt oder ist ungültig');
  const failures = [];
  await Promise.all([
    (async () => {
      try {
        const response = await fetcher(endpoint, { headers: { 'x-monitor-token': token }, signal: AbortSignal.timeout(20000), redirect: 'error' });
        if (!response.ok) { await response.body?.cancel(); failures.push(`Supabase: Prüfpunkt HTTP ${response.status}`); return; }
        failures.push(...assessHealth(await response.json()));
      } catch { failures.push('Supabase: Prüfpunkt nicht erreichbar'); }
    })(),
    (async () => {
      try {
        const response = await fetcher(statusUrl, { signal: AbortSignal.timeout(8000), redirect: 'error' });
        if (!response.ok) { await response.body?.cancel(); failures.push(`Mailanbieter: Statusabfrage HTTP ${response.status}`); return; }
        failures.push(...assessMailStatus(await response.json()));
      } catch { failures.push('Mailanbieter: Statusabfrage nicht erreichbar'); }
    })(),
  ]);
  // Local fault injection, after real probes. Never change a live service.
  if (simulate === 'supabase') failures.push('[TEST] Supabase-Komplettausfall simuliert');
  if (simulate === 'mail') failures.push('[TEST] Mailanbieter-Komplettausfall simuliert');
  return [...new Set(failures)].sort();
}
async function github(path, options = {}) {
  const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${path}`, {
    ...options, headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000), redirect: 'error',
  });
  if (!response.ok) throw new Error(`GitHub-Alarmablage HTTP ${response.status}`);
  return response.json();
}
async function main() {
  const simulate = process.env.SIMULATE || 'none';
  const failures = await probe({ token: process.env.MONITOR_TOKEN, simulate });
  console.log(JSON.stringify({ test: simulate !== 'none', failures }));
  const { appendFileSync } = await import('node:fs');
  const link = `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const report = `${simulate !== 'none' ? '[TEST] ' : ''}Unabhängige Ausfallüberwachung\n\n${failures.length ? failures.join('\n') : 'Alle Erreichbarkeitsprüfungen bestanden.'}\n\nPrüflauf: ${link}\nKeine Zahlung oder Änderung an Kundenkonten.\n`;
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  // Test runs intentionally fail, exercising GitHub's own notification delivery.
  if (simulate !== 'none') { process.exitCode = 1; return; }
  if (await reconcileIncident(failures, report)) process.exitCode = 1;
}
export async function reconcileIncident(failures, report, { api = github, now = Date.now() } = {}) {
  const marker = '<!-- geld-kompass-external-watchdog-v1 -->';
  let incident;
  for (let page = 1; ; page++) {
    const issues = await api(`/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100&page=${page}`);
    incident = issues.find(i => !i.pull_request && i.body?.includes(marker));
    if (incident || issues.length < 100) break;
  }
  if (!failures.length) {
    if (incident) {
      await api(`/issues/${incident.number}/comments`, { method: 'POST', body: JSON.stringify({ body: report }) });
      await api(`/issues/${incident.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
    }
    return false;
  }
  // One incident; reminder at most daily. Failure of this storage also fails the job.
  const fingerprint = JSON.stringify(failures);
  const body = `${marker}\n${report}\n<!-- fingerprint:${fingerprint} -->`;
  if (!incident) {
    await api('/issues', { method: 'POST', body: JSON.stringify({ title: '[ALARM] Geld-Kompass: externer Dienst ausgefallen', body }) });
    return true;
  } else if (!incident.body.includes(`<!-- fingerprint:${fingerprint} -->`) || now - Date.parse(incident.updated_at) >= 86400000) {
    await api(`/issues/${incident.number}/comments`, { method: 'POST', body: JSON.stringify({ body: report }) });
    await api(`/issues/${incident.number}`, { method: 'PATCH', body: JSON.stringify({ body }) });
    return true;
  } else console.log(`Störung unverändert; offener Alarm #${incident.number}, keine weitere E-Mail vor Ablauf von 24 Stunden.`);
  return false;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(() => {
  // Do not print errors that might contain request headers or credentials.
  console.error('Unabhängige Überwachung fehlgeschlagen; Prüfzugang und GitHub-Alarmablage prüfen.');
  process.exitCode = 1;
});
