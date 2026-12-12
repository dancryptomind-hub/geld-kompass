# Automatische Kauf-Alarme

Empfänger: bestehende betriebliche Kontaktadresse kontakt@geld-kompass.com. Versand über vorhandene Brevo-/Resend-Konfiguration; keine neuen Zahlungslinks und keine Zahlungen.

Neue private Tabelle `billing.billing_alert_delivery` enthält nur Versandzustand, keine Kundendaten. Alarmprüfung alle fünf Minuten, zwei Minuten nach dem Snapshot-Prüflauf. Fehlende, unvollständige oder über zwölf Minuten alte Überwachungsstände erzeugen einen Alarm. Gesunde Zustände erzeugen keine täglichen Mails; nach einem zugestellten Alarm gibt es einmalige Entwarnung. Neue/veränderte Hinweise werden sofort beim nächsten Prüflauf gemeldet, unveränderte höchstens täglich. Der vorhandene alte Testhinweis wird weder gelöscht noch als erledigt markiert.

Datenbanksperre und zweiminütige Versandreservierung verhindern parallele reguläre Zustellungen. Erfolgreicher Versand speichert den Fingerabdruck; fehlgeschlagene Zustellung erhält eine Stunde Pause. Keine unmittelbaren Wiederholungsschleifen. Provider-Idempotenz ist zusätzlicher Schutz innerhalb seines begrenzten Zeitfensters, keine Exactly-Once-Garantie bei unklarem Transportabbruch.

Zugang: vorhandenes geheimes Mail-Cron-Kennwort; intern im Vault gespeichert, keine Schlüssel in Git/Chat. Der neue Endpoint prüft das Kennwort selbst, ist ohne gültigen Zugang gesperrt. Private Tabellen/Funktionen verweigern anon/authenticated den Zugriff. Der neue Auftrag verwendet synchrones HTTP statt pg_net, damit seine Zugangsdaten nicht in der gemeinsam lesbaren pg_net-Warteschlange landen. Die verwaltete pg_net-Tabelle gehört supabase_admin; der eingeschränkte postgres-Zugang konnte deren bestehende Rechte nicht ändern. Die entsprechende vorangehende Rechte-Migration blieb ohne Wirkung. Bestehende fremde Cron-Aufträge bleiben unverändert. HTTP nutzt die vorgegebene begrenzte Wartefrist der Erweiterung; Transportfehler erzeugen keinen unmittelbaren Wiederholungsversuch.

Vor Aktivierung: Migration anwenden, billing-alerts deployen und HTTP401 ohne Zugang bestätigen. Danach mit `billing.dispatch_billing_alert(true)` die explizite Selbsttest-Mail zustellen und den Posteingang unabhängig nachlesen. Zwei gleichzeitige Selbsttest-Aufrufe müssen eine Zustellung und eine unterdrückte Wiederholung ergeben. Selbsttest nutzt einen eigenen Versandkanal und ändert weder den echten Überwachungsstand noch Zahlungs-/Lizenzdaten.

Aktivierung:
```sql
select cron.schedule('billing-alert-notifications-5m', '2-59/5 * * * *',
  'select billing.dispatch_billing_alert(false);');
```

Prüfbefehle:
```sh
deno test --allow-env --allow-read=supabase/functions/ supabase/functions/_shared/
deno check supabase/functions/billing-alerts/index.ts
# Ausschließlich lokale künstliche Daten, separater kurzlebiger QA-Bereich:
deno run --allow-env --allow-read --allow-net=127.0.0.1:54322 scripts/verify-billing-alerts-local.ts
```

Grenze: Versand und Snapshot liegen im selben Supabase-Projekt. Ein vollständiger Projekt-/Cron-Ausfall oder ein Ausfall des Mailanbieters kann nicht zuverlässig aus demselben Projekt heraus gemeldet werden. Ein externer Verfügbarkeitswächter ist nicht Teil dieser Einrichtung. Erfolgreiche API-Annahme wird von tatsächlicher Zustellung getrennt; die Abnahme verlangt einen unabhängigen Posteingangsbeleg.

Dokumentation: https://supabase.com/docs/guides/functions/schedule-functions und https://developers.brevo.com/reference/send-transac-email.
