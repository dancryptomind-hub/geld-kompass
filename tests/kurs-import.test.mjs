// Kurs-Import mit erfundenen Daten: erzeugt SQL und bricht bei falscher Nummerierung, fehlender Länge und unbekannter Pflichtfrage ab.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const d = mkdtempSync(join(tmpdir(), 'kurs-'));
const w = (n, t) => writeFileSync(join(d, n), t);
w('m01.md', '# M01 · Test\n## Abschnitt: A\n### M01.1.1 · Eins\nText\n');
w('pflicht.md', '# P\n## Abschnitt: B\n### P.1.1 · Zwei\nText\n');
w('fragen.md', "M01.1 | W | Was gilt's? | richtig | falsch | falsch | Beleg\nP.1 | U | Wo steht der Hinweis? | vorn | hinten | nirgends | Beleg\n");
w('l.json', JSON.stringify({ 'M01.1.1': 100, 'P.1.1': 50 }));
w('pflicht.txt', "Was gilt's?\n");
const run = (...extra) => execFileSync('python3', ['scripts/kurs_import.py', '--kurs', d, '--laengen', join(d, 'l.json'), ...extra], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

const sql = run();
assert.match(sql, /'M01\.1\.1','M01\.1','M01',100\.0/);
assert.match(sql, /'Was gilt''s\?'[^\n]*false\)/, 'Anführungszeichen maskiert, ohne Liste keine Pflicht');
assert.match(sql, /'Wo steht der Hinweis\?'[^\n]*true\)/, 'P-Fragen sind Pflicht');
assert.match(run('--pflicht', join(d, 'pflicht.txt')), /'Was gilt''s\?'[^\n]*true\)/);

const fails = (re, ...extra) => assert.throws(() => run(...extra), (e) => re.test(e.stderr.toString()));
w('pflicht.txt', 'Gibt es nicht?\n'); fails(/Pflichtfrage nicht in fragen\.md/, '--pflicht', join(d, 'pflicht.txt'));
w('l.json', JSON.stringify({ 'M01.1.1': 100, 'P.1.1': 50, ende: 60 }));
w('u.json', JSON.stringify({ 'M01.1': { skript: "Sag's", drill: 'D', hausaufgabe: 'H' } }));
const voll = run('--uebungen', join(d, 'u.json'));
assert.match(voll, /values\('ende','ende','ende',60\.0\)/, 'Abschlussvideo');
assert.match(voll, /partner_course_exercises\(section_id,script,drill,homework\) values\('M01\.1','Sag''s','D','H'\)/);
assert.doesNotMatch(sql, /partner_course_exercises/, 'ohne --uebungen bleiben vorhandene Übungen stehen');
w('u.json', JSON.stringify({ 'kaputt': {} })); fails(/falsche Form/, '--uebungen', join(d, 'u.json'));
w('l.json', JSON.stringify({ 'M01.1.1': 100 })); fails(/ohne Länge/);
w('m01.md', '# M01\n### M02.1.1 · Falsches Modul\n'); fails(/anderen Moduls/);
rmSync(d, { recursive: true });
console.log('Kurs-Import: SQL, Pflichtfragen und Abbrüche geprüft.');
