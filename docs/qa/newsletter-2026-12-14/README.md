# Newsletter beim Websitecheck – 14.12.2026

Dans Freigabe: freiwillige Newsletter-Anmeldung mit E-Mail-Bestätigung, automatische Trennung zwischen Interessenten und zahlenden Kunden. Der Websitecheck bleibt ohne Anmeldung nutzbar.

## Bereits überprüft
- Brevo angemeldet, zwei neue leere Listen angelegt und frisch nachgelesen: Interessenten #3, zahlende Kunden #4. Allgemeine vorhandene Liste #2 unverändert.
- Ausgangsstand origin/main 55c47ca; eigener Branch codex/website-check-newsletter. git worktree list vor Arbeitsbeginn kontrolliert, keine anderen Arbeitskopien verändert.
- Ursprüngliche betroffene Dateien einmalig unter dem kanonischen Projektordner _Backups/Websitecheck-Newsletter-2026-12-14 gesichert.

## Noch nachzuweisen
- E-Mail-Bestätigung einschließlich wirklicher Zustellung; vor Bestätigung kein Newsletterkontakt.
- Automatische Interessenten-/Kundenzuordnung; kein Probeabo als Zahlung.
- Abmeldung, Anbieter-Sperre, wiederholte Anmeldung und Kauf dürfen keine Wiederaufnahme verursachen.
- Browser DE/EN, Desktop/mobil, Servertests, CI und Live-Nachprüfung.

## Umgebung
Der automatische Übergabeeintrag wurde einmal versucht. agent-sync konnte den außerhalb des freigegebenen Projektordners liegenden DanAi/07_Meta/AGENT_SYNC_BUS.md nicht öffnen (PermissionError: Operation not permitted). Keine Wiederholung; Übergabe deshalb zunächst hier. Keine Aussage über vollständigen Betrieb vor den offenen Nachweisen.

## Aktuelle Prüfung (14.12.2026)

- `node --test tests/b2b-decision.test.mjs`: 14 bestanden, 0 fehlgeschlagen.
- `deno check supabase/functions/newsletter/index.ts`: bestanden.
- `deno test --allow-env --allow-read=supabase/functions/ supabase/functions/_shared/newsletter_test.ts`: 24 bestanden, 0 fehlgeschlagen.
- Gesamte Serverprüfung `deno test --allow-env --allow-read=supabase/functions/ supabase/functions/_shared/`: 163 bestanden, 0 fehlgeschlagen.
- `python3 scripts/csp.py --check`: CSP in allen Seiten aktuell.
- Syntaxprüfungen der vier betroffenen Browser-/Testskripte und `git diff --check`: bestanden.
- Lokaler Chromium-Browser startete mit SIGABRT nicht. Kein lokales Browser-Bestanden; die Browserprüfung läuft deshalb in GitHub CI.

Die unabhängige Gegenprüfung fand zunächst drei echte Fehler: monatliche/jährliche Plus-Abos wurden nicht als belegte Zahlungen erfasst; ein nach verlorener Anbieterantwort gelöschter Kontakt konnte neu angelegt werden; eine bei Brevo gesperrte Bestätigung konnte fälschlich Erfolg melden. Dafür bestehen jetzt gezielte Gegenfälle. Tatsächlich bezahlte aktive Plus-Abos erfordern zusätzlich einen passenden bezahlten Stripe-Rechnungsbeleg mit positivem Zahlbetrag. Dieser zusätzliche Zugriff ist ausschließlich lesend.

## Brevo und Freigabegrenze

Die tatsächliche Oberfläche wurde erneut frisch gelesen: Liste #3 „Geld-Kompass – Interessenten (bestätigt)“ und #4 „Geld-Kompass – Zahlende Kunden (bestätigt)“ jeweils 0 Kontakte. #2 „Ihre erste Liste“ mit einem vorhandenen Kontakt blieb unverändert. Die alte Projektnotiz nennt andere Listen/Willkommensserien; im aktuell angemeldeten Konto zeigt Automations dagegen „Create your first automation“. Daraus wird keine laufende Versandserie behauptet oder übernommen.

Die vorhandene SMTP-Berechtigung erlaubt keine Kontaktverwaltung: tatsächlicher geschützter Providercheck ergab Brevo HTTP403. Unter API keys ist kein API-Schlüssel vorhanden. Die getrennte Variable `BREVO_NEWSLETTER_CONTACTS_KEY` hat absichtlich keinen Rückfall auf den SMTP-Schlüssel.

Automatische Freigabeprüfung hat das Einrichten des neuen Kontaktschlüssels abgelehnt: Die allgemeine Newsletter-Freigabe sei keine ausdrückliche Zustimmung zum Erstellen und Gewähren dieses konkreten Zugangs an Supabase. Kein erneuter Versuch oder Umgehen. Erforderliche nächste Freigabe: separater Brevo-Schlüssel, nur Kontakte/Listen lesen und bearbeiten, sicher als Supabase-Secret hinterlegen. Der vorhandene SMTP-Schlüssel bleibt unverändert. Kein Schlüssel im Chat oder Repository.

Die Funktion newsletter v1 wurde für einen geschützten lesenden Providercheck bereitgestellt; sie ist noch nicht die endgültige geprüfte Fassung dieses Branches. Keine neue Newsletter-Produktivmigration, kein neuer Zeitplan, keine öffentlichen Formularänderungen veröffentlicht, keine Testnewsletter versendet. Echte Zustellung/Bestätigung/Listenzuordnung/Abmeldung und Veröffentlichung bleiben bis zur Freigabe BLOCKIERT. Die Codeprüfungen sind kein Ersatz für diesen Endnachweis.


## Unabhängige Nachprüfung und echte lokale Datenbank

Der zweite Prüfer bestätigte die drei Korrekturen durch eigene Gegenproben, zusätzlich acht Frontend-Gegenproben. Der endgültige 24. Test deckt die verlorene Antwort bei der ersten Listenaufnahme eines bereits vorhandenen Kontakts ab: nach manueller Listenentfernung keine automatische Wiederaufnahme.

Echte lokale PostgreSQL-Prüfung, ausschließlich künstliche Daten:

```sh
docker exec -i supabase_db_wl psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 < /private/tmp/gk-newsletter-rollback-test.sql
```

Die Eingabedatei umfasst BEGIN, nur lokal benötigte stripe_paid_at-Kompatibilitätsspalte, beide Migrationen, `newsletter-checks.sql` und ROLLBACK. Exitcode 0: **25 SQL-Prüfungen bestanden**. Nach ROLLBACK wurden getrennt nachgelesen: Newsletter-Schema, künstlicher Benutzer und Kompatibilitätsspalte sind jeweils vollständig zurückgerollt. Keine Anbieteranfrage, kein Produktivdatenbank-Link, keine echten Kundendaten. Der Syntax-/Typcheck und abschließende gesamte Serverlauf wurden danach erfolgreich erneut ausgeführt: **163/163**.


Erster Browserlauf 49253939801: Fehler im Messaufbau erkannt. Die ungültigen Testlinks änderten nach dem ersten Fall nur noch das URL-Fragment derselben Seite; der Browser lädt dafür das Skript nicht neu. Gegenbeleg: gültige Bestätigungs-/Abmeldehandlungen sowie beide Vorführungsaufzeichnungen hatten bestanden. Jeder unabhängige E-Mail-Link-Fall öffnet jetzt zuerst ein leeres Dokument und dann die Zielseite, um nachweislich neu zu initialisieren. Kein Schutz und kein Produkttext wurde dafür abgeschwächt. Der fehlgeschlagene Lauf bleibt erhalten; der korrigierte Lauf muss separat bestehen. Lehre: Ein geänderter Link ist kein Nachweis einer neu geladenen Seite (bereits bekannte Seitenzustandsregel). Die kanonische Projektnotiz erhält den Fall; Vault-Abgleich ist durch die bestehende Dateizugriffsgrenze blockiert.
