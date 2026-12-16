# Begrenzte automatische Wiederherstellung

Alle fünf Minuten darf die Datenbank drei ausdrücklich erfasste Zeitpläne wieder aktivieren:
Lizenzmails, Zustandsprüfung und Alarmversand. Voraussetzung: derselbe Auftrag mit
derselben Kennung, Verbindung, Uhrzeit und unverändertem Inhalt. Höchstens drei
Reparaturen je Auftrag innerhalb von 24 Stunden; danach bleibt der Fehler bestehen.
Reparaturen stehen 90 Tage in `billing.scheduler_recovery_log`, ohne Schlüssel oder Kundendaten.

Die bestehende Versandwarteschlange übernimmt vorübergehend fehlgeschlagene Mails
mit höchstens fünf Versuchen und gibt nach 15 Minuten verwaiste Versandaufträge frei.
Die neue Wiederherstellung erstellt keine Lizenzen und wiederholt keine Zahlungen.
Sie repariert weder Programmfehler noch falsche Zugangsdaten oder komplette Anbieterausfälle.
Bei einem Ausfall von pg_cron kann auch diese Wiederherstellung nicht laufen.
Die unabhängige Überwachung bei cron-job.org bleibt deshalb erforderlich.

## Wartung und Abschalten (nur Administrator)

Vor einer beabsichtigten Pause zuerst das Ziel abmelden, dann den eigentlichen Auftrag pausieren:

```sql
update billing.scheduler_recovery_targets set enabled=false where jobname='whitelabel-email-5m';
```

Für eine vollständige Pause den Auftrag `billing-safe-scheduler-recovery-5m` deaktivieren.
Geänderte oder neu angelegte Aufträge werden nicht automatisch übernommen. Nach
einer geprüften Änderung ist eine neue ausdrückliche Registrierung erforderlich.
Bei drei wiederholten Reparaturen Ursache untersuchen, statt das Limit zurückzusetzen.

## Lokaler Nachweis

Nur gegen die künstliche lokale Supabase-Datenbank:

```sh
PGOPTIONS='-c app.synthetic_recovery_test=yes' psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f scripts/verify-scheduler-recovery.sql
```

Der Test legt synthetische Zeitpläne innerhalb einer Transaktion an und rollt alles
zurück. Er prüft Reparatur, unveränderten gesunden Zustand, Wiederholbarkeit,
Tageslimit, geänderte Befehle, ausdrückliches Abschalten, fremde Aufträge,
öffentliche Zugriffssperren und Protokollierung. Er löst keine HTTP-Aufrufe aus.
