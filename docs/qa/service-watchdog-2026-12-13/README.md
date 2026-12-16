# Unabhängige Überwachung · 13.12.2026

Auftrag: vollständigen Supabase- oder Mailanbieter-Ausfall außerhalb dieser Dienste erkennen und unabhängig benachrichtigen. Kein Geld, keine Kundenänderungen und keine weiteren Live-Zahlungslinks.

## Aufbau

- GitHub Actions, alle zehn Minuten (Minute 7/17/27/37/47/57 UTC, rund um die Uhr). Kein eingeschalteter Mac nötig. Das öffentliche Repository verwendet kostenlose Standard-Runner.
- Geschützter, ausschließlich lesender `service-health`-Prüfpunkt: echte Datenbankabfrage, vorhandener Überwachungsstand höchstens zwölf Minuten alt, Zeitplan-Zustand und authentifizierter Brevo-API-Aufruf. Keine Kunden-, Konto- oder Schlüsselwerte in der Antwort.
- Zusätzlich direkte Abfrage der öffentlichen Brevo-Statusmeldungen für Transaktionsmails und SMTP von GitHub aus. Diese läuft auch bei einem Supabase-Ausfall.
- Neuer unabhängiger Prüfzugang: Klartext nur im verschlüsselten GitHub-Secret `SERVICE_MONITOR_TOKEN`, in Supabase Vault nur sein SHA256-Prüfwert. Kein Datenbank-/Mail-Schlüssel in GitHub, Chat oder Repository.
- GitHub verschickt Fehlermeldungen selbst an die dort hinterlegte Gmail-Adresse. Safari-Einstellungen am 13.12.2026 gelesen: Standardadresse Gmail, Actions-Benachrichtigungen per E-Mail und auf GitHub, nur fehlgeschlagene Läufe. Kein Brevo-Versand in diesem Alarmweg.
- Ein öffentlicher GitHub-Störungseintrag enthält ausschließlich allgemeine Erreichbarkeitsfehler und einen Prüflauf-Link. Unveränderte Ausfälle erinnern höchstens täglich; geänderter Ausfall alarmiert erneut. Nach Erholung wird der Eintrag geschlossen. Ein grüner Lauf bei einem bereits gemeldeten Ausfall bedeutet nur, dass keine neue Benachrichtigung nötig ist; maßgeblich sind Prüfbericht und offener Störungseintrag.
- Der bekannte alte Stripe-Testeintrag bleibt vollständig erhalten und wird von der bestehenden Kaufüberwachung gemeldet. Die externe Verfügbarkeitsüberwachung bewertet ausschließlich Dienstzustand und Aktualität.

## Grenzen

GitHub kann Zeitpläne verzögert starten oder bei hoher Auslastung auslassen; zehn Minuten sind kein garantierter Alarmzeitpunkt. In öffentlichen Repositories werden Zeitpläne nach 60 Tagen ohne Repository-Aktivität deaktiviert. Ein Ausfall von GitHub selbst oder des empfangenden Gmail-Postfachs ist durch diesen zweiten Weg nicht abgesichert. Brevos grüne API und Statusseite beweisen nicht die Zustellung jeder einzelnen Kundenmail; Versandrückstände werden weiterhin separat von der Kaufüberwachung erfasst. Dies ist keine automatische Fehlerreparatur.

## Prüfung

`node --test tests/service-watchdog.test.mjs`: sechs Tests, null Fehler. Enthalten: gesunder Zustand, fehlende/falsche/veraltete Antwort, Authentifizierungsfehler, beide Dienste gleichzeitig nicht erreichbar ohne Wiederholschleife, beide simulierten Ausfälle, erster Alarm, Unterdrückung gleicher Warnungen, Tageserinnerung, geänderte Ursache, Entwarnung, Fehler der Alarmablage.

`python3 scripts/csp.py --check`: alle Seiten aktuell.

Lokale Serverprüfung über npx wegen gesperrtem npm-Zwischenspeicher EPERM nicht ausgeführt. Die bereits gestartete zweite npx-Prüfung traf denselben Fehler; danach gestoppt, keine weiteren Versuche. Serverprüfung erfolgt in GitHub CI. Dieser lokale Aufruf zählt nicht als bestandener Test.

Veröffentlichungs- und Zustellnachweise werden nach tatsächlicher Prüfung ergänzt. Die beiden ausdrücklich als TEST benannten GitHub-Läufe müssen absichtlich fehlschlagen, damit GitHubs eigener Alarmversand geprüft wird. Es werden keine echten Dienste ausgeschaltet und keine Zahlung ausgelöst.

## Betrieb

Prüfläufe: https://github.com/dancryptomind-hub/geld-kompass/actions/workflows/service-watchdog.yml

Bei Alarm: Dienststatus und offenes Störungsticket prüfen. Supabase/Brevo separat wiederherstellen; keine Kundenkäufe erneut ausführen. Nach Behebung bestätigt der nächste Prüflauf die Erholung. Gezielte Zustellprüfung jederzeit manuell über diesen Workflow mit `simulate=supabase` oder `simulate=mail`; Normalprüfung mit `none`. Bei Zugangserneuerung neues zufälliges 32-Byte-Token in GitHub Secret setzen und nur dessen SHA256-Wert im genannten Supabase-Vault-Eintrag ersetzen.

## Echter Prüfaufbau und Diagnose

- Unabhängiger Workflow auf PR #83: Lauf `49057715964`, Gegenproben und Deno-Typprüfung erfolgreich. Bestehende vollständige CI `49057715859`: alle vier Prüfgruppen erfolgreich.
- Live-Prüfpunkt: fehlender/falscher Prüfzugang HTTP401; POST HTTP405; gültiger Zugang HTTP200. Datenbank und Zeitplan bestätigt.
- Erste allgemeine Brevo-Kontoabfrage: HTTP403 `permission_denied`. Nicht als bestanden behandelt. Auf die dokumentierte, rein lesende SMTP-Statistikabfrage `GET /v3/smtp/statistics/aggregatedReport?days=1` eingegrenzt: HTTP200. Keine Erweiterung der Schlüsselrechte, keine Mail ausgelöst, kein Statistikinhalt gespeichert oder ausgegeben.
- Die anfängliche Einrichtungsmeldung erzeugte Ticket #84 und fehlgeschlagenen Lauf `49057777318`. Echte, unabhängige GitHub-Mail im Gmail-Posteingang bestätigt: ID `1a26d48ce72ec203`, 13.12.2026 09:43:36 ICT. Diese Meldung belegt den Alarmweg, aber keinen echten Supabase-/Brevo-Gesamtausfall. Der Verlauf bleibt nachvollziehbar erhalten.
