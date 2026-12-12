# Kaufüberwachung und Partnerprüfung — 12. Dezember 2026

Basis: main `86d0a4dc67670e61ea3789c1d2127a49fb9fb162` (abgenommener White-Label-Checkout, PR #65).
Dieser Änderungsvorschlag enthält weder neue Preise noch die gestapelten Partner-Entwürfe #68–#75.

## Reproduzierbarer Fehler und Korrektur

Zwei gleichzeitige Meldungen (Lizenz aktiviert und Rechnung bezahlt) konnten beide dieselbe Empfehlung anlegen wollen. Vor der Korrektur schlugen die beiden neuen Paralleltests an der Eindeutigkeitsbedingung fehl. Jetzt liest die zweite Meldung nach einem echten Eindeutigkeitskonflikt den bereits gespeicherten Datensatz nach. Andere Datenbankfehler werden weitergereicht. Dasselbe gilt für zweimal gleichzeitig eingehende Rechnungen. Fremde Empfehlungen werden nicht überschrieben.

Der signierte, bezahlte White-Label-Abo-Checkout setzt vor der Lizenzverarbeitung einen Zahlungsmarker. Zuordnung nur über gültige Kauf-ID, Anbieter und exakt gespeicherte Checkout-Session. Offene/fehlgeschlagene Zahlungen, Plus-Käufe und fremde Kaufarten setzen keinen Marker.

Die private Überwachung erkennt bezahlte Käufe ohne Lizenz nach fünf Minuten, hängende Webhooks, offene E-Mails und fehlende/überfällige Prüfläufe. Eine bereits vorhandene Gastlizenz genügt auch ohne Kundenkonto. Eine fehlende oder unvollständige Überwachung führt zu einer Warnung, niemals zu einer grünen Anzeige. Unbekannte Messwerte werden als Gedankenstrich statt als grüne Null angezeigt. Eine zusätzliche Browser-Gegenprobe zeigte vor dieser Absicherung bei einer älteren Serverantwort fälschlich „Gesund · 0 Fehler“ und schlägt nach der Korrektur nicht mehr fehl. Bei vorhandenem pg_cron wird alle fünf Minuten geprüft und genau ein privater Statusdatensatz aktualisiert. Es wurde kein externer E-Mail-/Alarmversand eingerichtet.

## Eigene Nachweise

Nur künstliche Daten, ausschließlich lokale Datenbank `127.0.0.1:54322`. Keine Produktionsdaten abgefragt oder kopiert. Das Datenbank-Prüfskript akzeptiert keine externe Datenbankadresse. Schema-Gegenproben laufen in einer zurückgerollten Transaktion; die eigenen künstlichen Paralleltestdaten werden anschließend entfernt.

| Prüfung | Ergebnis |
|---|---|
| `deno test --allow-env --allow-read=supabase/functions/ supabase/functions/_shared/` | 62 bestanden, 0 fehlgeschlagen |
| `deno check supabase/functions/billing-webhook/index.ts supabase/functions/whitelabel-partner-admin/index.ts scripts/verify-payment-safety-local.ts` | bestanden |
| `deno run --allow-env --allow-read --allow-net=127.0.0.1:54322 scripts/verify-payment-safety-local.ts` | echte lokale PostgreSQL-Parallelität: beide Meldungen erfolgreich, 1 Empfehlung, 1 Provision, Zahlung + Lizenz bestätigt, Wiederholungen folgenlos |
| Datenbank-Gegenproben | bezahlter Kauf ohne Lizenz erkannt; Gastlizenz hebt Alarm auf; fehlgeschlagener Kauf zählt nicht; hängender Webhook erkannt; überfälliger Prüflauf erkannt; öffentlicher Zugriff verweigert |
| `BASE=http://localhost:8768 node tests/whitelabel-partner-ui.js` | bestanden mit lokal installiertem Chrome; DE/EN, hell/dunkel, Rollen, Bedingungen, Admin; zusätzliche Warnfälle mobil |
| `python3 scripts/csp.py --check` | bestanden |

Die Browserprüfung verwendete Playwright aus der bestehenden lokalen Testumgebung und Chrome über deren lokalen Startadapter. Drei geprüfte Ausschnitte enthalten keine Personendaten: [fehlende Lizenz](missing-license-alert.png), [Überwachung nicht verfügbar](monitor-unavailable.png), [ältere unvollständige Antwort](monitor-incomplete.png).

**Grenze:** Lokal fehlt pg_cron. Der Code zeigt dies korrekt als nicht eingerichtet an. Ein tatsächlich selbstständig ausgeführter Fünf-Minuten-Lauf ist noch nicht belegt. Der neue Zahlungsmarker erfasst zukünftige signierte Checkout-Ereignisse; historische Käufe wurden nicht rückwirkend als vollständig geprüft behauptet.

## Separat: vorbereiteter Partnerbereich

Read-only geprüft: Claude-Arbeitsstand `17aa57c` aus `gk-wl-laufzeit`, gestapelte Entwürfe #68–#75. Eigene Ergebnisse: 100 Serverprüfungen bestanden; CSP bestanden; Partneroberfläche einschließlich Bewerbungs-/Connect-Anzeigen, Abrechnungsdarstellung und zwei Seiten-/Regeltests bestanden. Unabhängiges `scripts/pruefe-partner-abrechnung.mjs` gegen die künstliche lokale Datenbank bestätigt je Währung die Summen zwischen Buchungen und Abrechnungen, Nummerierung und Auszahlungsstatus.

Diese begrenzten Nachweise bestätigen keine echte Bankauszahlung, keinen Gebührenabzug, keine rechtliche Freigabe und keine vollständige E-Mail-Zustellung. Sichtprüfung aller Abrechnungs-PDFs sowie vollständiges persönliches Stripe-Onboarding bleiben offen. Frühere Stripe-Testüberweisungen aus Claudes Sync-Bus sind fremde Belege, keine hier erneut ausgeführten Bankauszahlungen. Die Entwürfe enthalten außerdem neue Laufzeiten/Preise, Wise- und Kryptoänderungen und sind deshalb nicht Teil dieser Freischaltung.

## Geplante Freischaltung — noch nicht ausgeführt

Automatische Freigabeprüfung hat selbst eine reine Metadatenabfrage der Produktionsdatenbank wegen der ursprünglichen ausdrücklichen Sperre abgelehnt. Keine Umgehung. Vor jedem Live-Zugriff ist eine ausdrückliche Aufhebung dieser Sperre erforderlich.

Nach bestandener CI und dieser Freigabe:

1. Neue additive Migration `20261212120000_payment_health_safety.sql` anwenden; bestehende Migration bleibt unverändert. Vorher benötigte vorhandene Billing-Tabellen und pg_cron prüfen. Keine Kundendaten kopieren.
2. Sicherstellen, dass der benannte Fünf-Minuten-Auftrag existiert, tatsächlich gelaufen ist und der private Status frisch ist. Ohne pg_cron keine Freigabe.
3. `billing-webhook` und `whitelabel-partner-admin` deployen. Migration zwingend vor dem Webhook, da dieser die neue Spalte verwendet. Bestehende Stripe-Signaturprüfung beibehalten.
4. Regulär nach main mergen, alle Main-Prüfungen und Veröffentlichung abwarten; DE/EN-Konto-/Kaufseiten und Warnanzeige gezielt nachprüfen, keine Zahlung ausführen.
5. Live-Status und konkrete Laufnachweise in PR und Sync-Bus ergänzen. Partnerauszahlungen bleiben ohne vollständige eigene Abnahme ausgeschaltet.
