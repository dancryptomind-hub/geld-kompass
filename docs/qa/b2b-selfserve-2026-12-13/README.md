# B2B-Selbstberatung · 13.12.2026

## Umfang

- Bestehende DE-/EN-Einbindungsseiten: Entscheidungshilfe mit eigenen Kostenangaben, geführte interaktive Vorführung am echten Konfigurator, angeforderter Website-Check.
- Keine Änderung bestehender Preise, Steuern, Zahlungsanbieter, Lizenzrechte oder Kaufwege.
- Die Vorführung ist interaktiv und wird vom Besucher gesteuert. Kein vorgetäuschter Live-Termin. Testaufzeichnungen sind Prüfbelege, keine fertig vertonten Verkaufsfilme.
- Eigene Website: Free mit sichtbarem Anbieterhinweis oder passende eigene-Domain-Lizenz. Kundenwebsites, zusätzliche Rechte und mehr als zehn Domains: individuelle Vereinbarung.

## Prüfung

- `node --test tests/b2b-decision.test.mjs`: Rechenfälle, Domain-/Rechtegrenzen, Null vs. fehlende Eingabe und feste Marktpreise.
- `deno test --allow-env --allow-read=supabase/functions/ supabase/functions/_shared/`: bestehende Serverprüfungen plus zehn bekannte HTML-Referenzseiten, Gegenproben, HTTP-Eingaben und öffentlicher Seitenabruf.
- `deno check supabase/functions/website-check/index.ts`
- `python3 scripts/csp.py --check`
- `GK_TEST_BASE=http://127.0.0.1:8765 GK_TEST_PROOF_DIR=b2b-proof GK_TEST_RECORDING=1 node tests/b2b-selfserve-ui.js`: DE/EN, Desktop/Mobil, Empfehlungen, Kosten, tatsächliche Vorschau-/Codeänderung, Wiederherstellung und simulierte Website-Check-Ergebnisse/Fehler. Sämtliche externen Anfragen sind dabei gesperrt oder ausdrücklich simuliert; keine Zahlung.
- GitHub-Job „Firmenlizenzen – Selbstberatung DE und EN“ speichert Screenshots, zwei kurze Testaufzeichnungen und die einzelnen Ergebnisse sieben Tage als `b2b-selfserve-proof`. Er gehört zum Pflicht-Sammelstatus `smoke`.

## Website-Check: Sicherheit und Grenzen

- Nur eine ausdrücklich angeforderte öffentliche HTTPS-Seite, Port 443, keine Zugangsdaten, Suchparameter oder Sprungmarken. Streng geprüfte öffentliche DNS-Adressen; Verbindung wird auf eine geprüfte Adresse festgelegt. Weiterleitungen erneut prüfen; keine Cookies und keine Anmeldung.
- Höchstens drei Weiterleitungen, acht Sekunden insgesamt, 1 MiB HTML und 16 KiB Header; keine komprimierten Antworten oder Skriptausführung.
- Nur erkennbare HTML-Merkmale. Fehlendes Merkmal ist kein Nachweis für dessen Abwesenheit. Keine echte Mobil-, Sicherheits-, Rechts-, SEO- oder Umsatzbewertung.
- Server verwendet ausschließlich vorhandene `billing.hit`-Zähler: drei Checks pro IP/Stunde, 60 insgesamt/Stunde und 500/Tag. IP nur als HMAC-Hash. Bei nicht verfügbarem Zähler keine Seitenanfrage. Keine neue Datenbankstruktur; keine Speicherung von E-Mail, Ziel-URL, HTML oder Bericht durch die Funktion. Infrastrukturprotokolle und die normale Anfrage beim Zielserver bleiben möglich.
- Publishable-Key-Prüfung und erlaubte Browser-Herkunft ersetzen keine Benutzeridentität. Die persistenten Limits begrenzen die Arbeit. Sonderfälle bleiben sichtbar unprüfbar.

## Lokale Einschränkung

Lokale Paketinstallation (Cache-Zugriffsrechte) und Headless-Browserstart (SIGABRT/EPERM) blockiert. Keine Wiederholung. Browserabnahme deshalb über den separaten GitHub-Job; erfolgreiche Quelltextprüfungen werden nicht als Browsernachweis ausgegeben.

## Veröffentlichung

Backend `website-check` vor Freischaltung der öffentlichen Formulare deployen und mit eigener öffentlicher Referenzseite prüfen. Erst nach grüner CI und visueller Sichtung veröffentlichen. Produktive Zahlungsabläufe nicht auslösen. Öffentliches Formular funktioniert ohne Kundenkonto und versendet keine E-Mail.
