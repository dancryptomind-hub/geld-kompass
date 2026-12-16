# Kostenloser externer Zeitdienst: Vorbereitung

Stand: 13. Dezember 2026. Noch NICHT aktiv und NICHT abgenommen.

cron-job.org bietet kostenlose HTTP-Zeitläufe mit eigenen Headern sowie Fehler- und Erholungsbenachrichtigungen. Quelle: https://cron-job.org/en/ und https://docs.cron-job.org/rest-api.html

Vorbereitet:
- Fehlerzustände des authentifizierten service-health-Endpunkts liefern HTTP 503.
- Getrennter Health-only-Token für den externen Dienst möglich; bestehender GitHub-Zugang bleibt gültig.
- Authentifizierte Header x-monitor-test: supabase bzw. mail liefern ausdrücklich markierte künstliche Fehler, ohne Dienste zu verändern. Unberechtigte Anfragen bleiben gesperrt.
- Zehn gezielte Node-Prüfungen bestanden; noch kein Nachweis eines externen automatischen Laufs.

Offen: Kontoregistrierung im bereits geöffneten Safari-Formular. Dan muss selbst das neue Passwort setzen und die Bedingungen bestätigen. Danach Kontaktadresse bestätigen, normalen Job alle fünf Minuten einrichten, native Fehler-/Erholungswarnungen direkt an das unabhängige Postfach aktivieren und zwei zeitgesteuerte Testwarnungen mit tatsächlichem Posteingang nachweisen. Testjobs anschließend pausieren. Erst danach als aktiv melden.

Keine Schlüssel oder privaten Empfängeradressen in diesem Dokument. Noch keine neue Funktion veröffentlicht.
