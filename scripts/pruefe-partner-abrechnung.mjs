#!/usr/bin/env node
// Unabhängiger Prüfer für die Partner-Abrechnung: liest nur das fertige Ergebnis aus der Datenbank und rechnet nach.
// Kennt den Bauplan der Abrechnung nicht. Aufruf: GK_PSQL='psql "$DATABASE_URL" -At -F"|" -c' node scripts/pruefe-partner-abrechnung.mjs
// Lokal: GK_PSQL='docker exec supabase_db_wl psql -U postgres -At -F| -c'
import { execFileSync } from 'node:child_process';
const base = (process.env.GK_PSQL || '').trim().split(/\s+/).filter(Boolean);
if (!base.length) { console.error('GK_PSQL fehlt'); process.exit(2); }
const q = (sql) => execFileSync(base[0], [...base.slice(1), sql], { encoding: 'utf8' }).trim();
const rows = (sql) => q(sql).split('\n').filter(Boolean).map((l) => l.split('|'));
const problems = []; const checked = [];
const bad = (m) => problems.push(m);

// 1) Je Währung: Summe aller freigegebenen/bezahlten Buchungen = Summe der Belege + noch offener Rest (nicht abgerechnet).
const cur = rows(`select currency, is_test::text, coalesce(sum(commission_minor),0) from billing.whitelabel_partner_ledger where status in ('approved','paid') group by 1,2`);
for (const [c, t, ledger] of cur) {
  const st = rows(`select coalesce(sum(total_minor),0) from billing.whitelabel_partner_statements where currency='${c}' and is_test=${t} and status in ('issued','paid')`)[0][0];
  const open = rows(`select coalesce(sum(commission_minor),0) from billing.whitelabel_partner_ledger where currency='${c}' and is_test=${t} and status='approved' and statement_id is null`)[0][0];
  const legacy = rows(`select coalesce(sum(commission_minor),0) from billing.whitelabel_partner_ledger where currency='${c}' and is_test=${t} and status='paid' and statement_id is null`)[0][0];
  if (Number(ledger) !== Number(st) + Number(open) + Number(legacy)) bad(`${c}${t === 'true' ? ' (Test)' : ''}: Buchungsbuch ${ledger} ≠ Belege ${st} + offen ${open} + früher manuell bezahlt ${legacy}`);
  checked.push(`Summe Buchungsbuch = Belege + offen (${c}${t === 'true' ? ', Test' : ''})`);
}
// 2) Jeder Beleg: Gesamtbetrag = Summe seiner Buchungen = Summe seiner Zeilen; Anzahl stimmt.
for (const [id, num, total, cnt] of rows(`select id, statement_number, total_minor, entry_count from billing.whitelabel_partner_statements`)) {
  const [ls, lc] = rows(`select coalesce(sum(commission_minor),0), count(*) from billing.whitelabel_partner_ledger where statement_id='${id}'`)[0];
  const js = rows(`select coalesce(sum((e->>'commission_minor')::int),0), count(*) from billing.whitelabel_partner_statements s, jsonb_array_elements(s.lines) e where s.id='${id}'`)[0];
  if (Number(ls) !== Number(total)) bad(`${num}: Betrag ${total} ≠ Summe Buchungen ${ls}`);
  if (Number(js[0]) !== Number(total)) bad(`${num}: Betrag ${total} ≠ Summe Zeilen ${js[0]}`);
  if (Number(lc) !== Number(cnt) || Number(js[1]) !== Number(cnt)) bad(`${num}: Anzahl ${cnt} ≠ Buchungen ${lc} / Zeilen ${js[1]}`);
}
checked.push('Beleg-Betrag = Buchungen = Zeilen, Anzahl');
// 3) Keine Buchung auf zwei Belegen ist technisch unmöglich (eine Spalte); aber eine Buchung auf einem Beleg einer anderen Partnerin/Währung?
const mism = rows(`select count(*) from billing.whitelabel_partner_ledger l join billing.whitelabel_partner_statements s on s.id=l.statement_id where l.partner_id<>s.partner_id or l.currency<>s.currency`)[0][0];
if (Number(mism) !== 0) bad(`${mism} Buchungen liegen auf dem Beleg eines anderen Partners oder einer anderen Währung`);
checked.push('Buchung gehört zu Partner und Währung des Belegs');
// 4) Belegnummern lückenlos je Kürzel und Jahr.
const nums = rows(`select split_part(statement_number,'-',1)||'-'||split_part(statement_number,'-',2), split_part(statement_number,'-',3), array_agg(split_part(statement_number,'-',4)::int order by statement_number) from billing.whitelabel_partner_statements group by 1,2`);
for (const [pre, yr, arr] of nums) { const a = arr.replace(/[{}]/g, '').split(',').map(Number); a.forEach((v, i) => { if (v !== i + 1) bad(`Belegnummer ${pre}-${yr}: Lücke bei ${i + 1} (gefunden ${v})`); }); }
checked.push('Belegnummern lückenlos');
// 5) Bezahlte Belege: alle Buchungen bezahlt, gleiche Auszahlung, Auszahlungsbetrag gleich.
for (const [id, num, total, pid] of rows(`select id, statement_number, total_minor, coalesce(payout_id::text,'') from billing.whitelabel_partner_statements where status='paid'`)) {
  const notPaid = rows(`select count(*) from billing.whitelabel_partner_ledger where statement_id='${id}' and (status<>'paid' or payout_id is distinct from nullif('${pid}','')::uuid)`)[0][0];
  const pt = rows(`select coalesce(total_minor,-1) from billing.whitelabel_partner_payouts where id=nullif('${pid}','')::uuid`)[0]?.[0];
  if (Number(notPaid) !== 0) bad(`${num}: ${notPaid} Buchungen nicht bezahlt/anderer Auszahlung`);
  if (Number(pt) !== Number(total)) bad(`${num}: Auszahlung ${pt} ≠ Beleg ${total}`);
}
// 6) Offene Belege dürfen keine bezahlten Buchungen enthalten.
const openBad = rows(`select count(*) from billing.whitelabel_partner_ledger l join billing.whitelabel_partner_statements s on s.id=l.statement_id where s.status='issued' and l.status<>'approved'`)[0][0];
if (Number(openBad) !== 0) bad(`${openBad} Buchungen auf offenen Belegen sind nicht „freigegeben“`);
checked.push('Bezahlte Belege = bezahlte Buchungen = Auszahlungsbetrag; offene Belege nur freigegebene Buchungen');
console.log('Geprüft:\n - ' + checked.join('\n - '));
console.log('NICHT geprüft: echte Überweisung bei Bank/Stripe, Steuerrecht, Inhalt der PDF-Dateien (eigene Prüfung).');
if (problems.length) { console.error('\nFEHLER:\n - ' + problems.join('\n - ')); process.exit(1); }
console.log('Abrechnung stimmig.');
