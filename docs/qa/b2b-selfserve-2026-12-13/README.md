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

## Früherer Stand vor ausdrücklicher Live-Freigabe

- PR87: https://github.com/dancryptomind-hub/geld-kompass/pull/87
- Browserlauf49115570888, Job151084971368 bestanden: vier Kombinationen DE/EN × Desktop/Mobil sowie zwei aufgezeichnete Durchläufe; keine Seitenfehler oder Zahlungsanforderungen. Alle26 Bildschirmaufnahmen selbst visuell gelesen. Testergebnisse und Aufnahmen im Artefakt `b2b-selfserve-proof` desselben Laufs. Das sind Vorschauprüfungen; Website-Antworten dabei ausdrücklich simuliert.
- Gesamte lokale Serverprüfung nach Sicherheitskorrektur:115 bestanden,0 fehlgeschlagen. Eingehender stockender Anfrageinhalt wird nach drei Sekunden abgebrochen, ohne Zähler oder Fremdseitenabruf. Zusätzliche Zählerprüfungen beweisen: gesperrte IP verbraucht keine globalen Kontingente; gesperrte Stunde verbraucht kein Tageskontingent.
- DNS-Pinning unter lokalem Deno2.9.8 tatsächlich am Transport gegengeprüft: absichtlich falsche öffentliche DNS-Adresse wird verwendet und Abruf scheitert; normaler Abruf der eigenen öffentlichen DE-Seite liefert25.500Bytes. Das beweist noch nicht die Kompatibilität im Supabase-Produktionssystem.
- Alle fünf bestehenden Agentenaufträge frisch rückgelesen: aktiv, neue Aufgaben/PR87 vorhanden, frühere Aufträge und Zeitpläne erhalten. Öffentliche Wiederverwendung erst nach nachgewiesener Veröffentlichung. Noch keine spätere Agentenausführung oder Umsatz behauptet.
- Die automatische Sicherheitsprüfung hat den ersten Deployversuch abgelehnt: neue öffentliche Produktionsfunktion mit eigener Publishable-Key-Prüfung statt JWT und externen HTTPS-Abrufen sei nicht ausdrücklich zur Live-Freischaltung autorisiert. Kein Umgehungsversuch und keine Funktion bereitgestellt. Vor Live-Abruf/Veröffentlichung ist Dans ausdrückliche Freigabe für genau diesen Dienst nötig.
- Kein Merge und keine vollständige Live-Abnahme. Öffentlicher Abruf im Supabase-System bleibt bis zur Freigabe offen.

## Fortsetzung nach ausdrücklicher Freigabe · 13.12.2026

Dan hat den öffentlichen Website-Check ohne Kundenanmeldung und die Veröffentlichung nach bestandener Prüfung ausdrücklich freigegeben. Die frühere Sperre oben ist damit erledigt.

Der erste echte Edge-Abruf zeigte eine zuvor lokal nicht sichtbare Laufzeitlücke: `node:https` unterstützt in Supabase Edge 1.79.1 / Deno2.1.4 die angegebene `lookup`-Option nicht (`ERR_NOT_IMPLEMENTED`). Zwei Abrufe wurden korrekt als unprüfbar abgewiesen. Kein erfolgloser Abruf wurde als bestandener Websitecheck gewertet.

Korrektur: nativer TCP-Aufbau zur geprüften öffentlichen IP, anschließend TLS mit ursprünglichem DNS-Namen für Zertifikatsprüfung und SNI. Kein erneutes DNS, keine unsichere Zertifikatsoption und kein ungesicherter Ausweichweg. Strenger begrenzter HTTP/1.1-Leser mit Content-Length-, Chunking-, Header-, Zeit- und Weiterleitungsprüfung. Zusätzliche unabhängige Gegenproben decken beschädigte und mehrdeutige Antworten ab. CI prüft den neuen Transport zusätzlich unter Deno2.1.4.

- Alle lokalen Serverprüfungen: **135 bestanden**, 0 fehlgeschlagen. Entscheidungshilfe: **14 bestanden**. Typprüfung und `csp.py --check` bestanden.
- Echter Supabase-Abruf am **13.12.2026, 21:08:13 ICT**: `website-check` Version3 ACTIVE, HTTP200 nach4,973Sekunden, URL `https://geld-kompass.com/einbinden/`, tatsächlicher Seitentitel und Rechnerverweise im Bericht. Dauerhafter unveränderter Antwortbeleg: Projektabschlussordner `backend-native-live.json`.
- Begrenzte interne Fehlerdiagnose protokolliert nur kontrollierte Fehlerklassen/-codes/-gründe; keine Ziel-URL, Rohantwort oder freien Fehlermeldungen.
- Vollständige CI für die Korrektur und Veröffentlichung bleiben Voraussetzung. Separate manuell gestartete Live-Prüfung `.github/workflows/b2b-live.yml`: vier Kombinationen DE/EN×Desktop/Mobil, danach genau zwei echte angeforderte Checks der eigenen Seiten bis zum sichtbaren Bericht. Kein Wiederholungsversuch bei Fehler/Prüflimit, keine Zahlungs-/Anmeldeanfragen.

Unabhängige Nachprüfung ergänzte vier Gegenproben: vor Normalisierung absolute/relative Authority prüfen; beide DNS-Familien entweder auflösen oder ausdrücklich keine Einträge melden lassen. Teilweise DNS-Fehler führen zum Abbruch. Endstand **139 lokale Servertests bestanden**, Lint bestanden; eigener EN-Abruf lokal25.162Bytes. Gegenprobe mit tatsächlich unpassendem TLS-Zertifikat (`wrong.host.badssl.com`) abgewiesen: `InvalidData`, Zertifikat für den angefragten Namen ungültig. Endgültiges Backend Version4 ACTIVE. Frühere v3-Ergebnisse bleiben separat erhalten; abschließender öffentlicher v4-Browsernachweis folgt nach Veröffentlichung.

Lehre: Ein erfolgreicher lokaler Abruf beweist keine Kompatibilität einer älteren gehosteten Laufzeit. Vor Freischaltung den vollständigen echten Transport dort prüfen; CI zusätzlich auf die tatsächliche Laufzeit ausrichten. TLS-Namen und geprüfte Verbindungs-IP getrennt halten.
