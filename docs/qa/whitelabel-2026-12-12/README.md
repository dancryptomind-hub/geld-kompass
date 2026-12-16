# White-Label-Abnahme PR #65 · 12.12.2026

Basis: c5c216d; Zusatzkorrektur: Währung im Lizenzpanel sichtbar.
Nur künstliche Daten, lokale Supabase-Datenbank und Stripe-Testkonto
`acct_1UYdVV7NWTdriQe4`. Kein Echtgeld, kein Zugriff auf Produktionskundendaten.

## Ergebnis

- EUR-Gast: echte Stripe-Kasse, abgelehnte Testkarte 4000…0002 zeigt Ablehnung;
  zu diesem Zeitpunkt keine Lizenz. Danach 4242-Testkarte erfolgreich.
  Session `cs_test_a0Pj7MjuCUWVQ5fP7UWWavnWWhndMNwidseX0mvVZcRKHd4Uq0Xi4sgavh`.
  Originale PR65-Seite leitet automatisch zur Registrierung; Formular ausgefüllt,
  Bestätigungsmail im lokalen Mailpit geöffnet, automatische Rückkehr zur Lizenz:
  `Professional · active · EUR · 0/3 Domains`. Keine erneute Zahlung.
- GBP-Bestandskonto: vorhandene, am 11.12. tatsächlich bezahlte Testbestellung im
  Browser mit dem bestehenden Konto geprüft:
  `Business · active · GBP · 0/10 domains`; keine zweite Registrierung.
- Offene/abgebrochene/fehlgeschlagene Zahlung, doppelte signierte Zustellung und
  Partnerempfehlung/Zustimmung: Backend-Belege vom 11.12. in PR65,
  Kommentare 7616758299 und 7623817641. Diese Tests wurden hier nicht als neue
  vollständige Läufe ausgegeben.

## Aufbau und Grenzen des Nachweises

Die Browser laden die unveränderten PR65-Dateien über eine lokale Umleitung.
Auth-Anfragen gehen ausschließlich an lokales Supabase; Checkout, Status und
Lizenzabfrage an einen separaten Deno-Server mit den PR65-Funktionen.
Keine simulierten Erfolgsantworten. Registrierung nutzt die echte lokale
Bestätigungsmail und den Rückweg im selben Browser.
Der gemeinsame lokale Webhook-Server bindet inzwischen den späteren Branch
`gk-wl-laufzeit` ein. Deshalb ergänzen die Browserbelege die ursprünglichen
signierten Backend-Läufe vom 11.12.; sie sind kein erneuter vollständiger
Backend-Lauf ausschließlich mit PR65. Der Webhook-Code wurde in dieser
Nachprüfung nicht geändert.

Bekannter früherer Partnerbefund: gleichzeitig eintreffende Ereignisse konnten
bei der Referral-Anlage einmal HTTP 500 auslösen. Die erneute Zustellung ergab
200 und genau eine Provision (siehe Kommentar 7623817641).

## Befehle und Ausgaben

```text
node --test tests/whitelabel-*.test.mjs
# tests 6; pass 6; fail 0
python3 scripts/csp.py --check
OK: CSP in allen Seiten aktuell
```

Playwright mit installiertem Chrome, temporären Abhängigkeiten und lokalem
Server (Port 58765): guest/embed/offer/partner/wise bestanden.
Browsernachweise: `/private/tmp/gk-acceptance/license-check.cjs` und
`guest-registration.cjs`; Ausgaben enthalten `currencyVisible: true`,
`registrationForm: true`, `confirmationMail: true`, `automaticReturn: true`.
Temporäre Zugangsdaten und Checkout-URLs werden nicht eingecheckt.

## Bilder ohne Personendaten

![EUR-Gast nach Bestätigung](eur-guest-license.png)
![GBP im vorhandenen Konto](gbp-existing-license.png)

Veröffentlichung erfolgt erst nach Freigabe aller Abnahmepunkte und grüner CI.
