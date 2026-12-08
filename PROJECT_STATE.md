# PROJECT_STATE.md — Geld-Kompass

> Zuletzt aktualisiert: 2026-11-28 (OmniRoute-OAuth abgeschlossen, Checkout nach `~/Developer/geld-kompass` verlagert, Wise-Business-Integration neben Stripe umgesetzt & getestet)

## 1. Projektziel

Geld-Kompass (`https://geld-kompass.com`, Repo `dancryptomind-hub/geld-kompass`) ist die deutsch-/englischsprachige Finanz-, Rechner-, Tracker- und White-Label-Plattform von Dan (`FreedomByDan LLC`).
**Aktueller Schwerpunkt:** Integration von **Wise Business** als zusätzlicher Zahlungsalternative neben **Stripe** (für Arbeitsbuch, Freiheits-Report, Plus-Pässe und White-Label-Lizenzen). **Stripe bleibt dabei zu 100 % unverändert erhalten.**

## 2. Aktueller Entwicklungsstand

- **Aktiver lokaler Git-Checkout (außerhalb von iCloud):** `/Users/dancryptomind/Developer/geld-kompass` (Branch `codex/whitelabel-billing-nov28`, Basis `origin/main` `88807e8`).
- **Stripe (Live auf `main` — vollständig erhalten):** `billing-checkout`, `billing-webhook`, `billing-status`, `billing-portal`, `#abBuy` und Plus-/Report-Checkout unverändert aktiv.
- **Wise Business (neu auf `codex/whitelabel-billing-nov28`, sicher hinter Feature-Flag `wiseEnabled: false` / `WISE_ENABLED=1`):**
  - `billing-config.js`: um `wiseEnabled: false`, `providers: { stripe: true, wise: false }` und White-Label-Preise erweitert.
  - `supabase/migrations/20261128_wise_business_payments.sql`: neue Tabelle `billing.wise_payments` inkl. Indizes & RLS (Stripe-Tabellen unberührt).
  - `supabase/functions/_shared/wise.ts`: Wise-Katalog (EUR), eindeutiger Referenz-Generator (`GK-WISE-<CODE>-<8HEX>`), Payment-Link-/IBAN-Resolver, offizielle RSA-SHA256-Webhook-Signaturprüfung (`X-Signature-SHA256`).
  - `supabase/functions/wise-checkout/index.ts`: Edge Function für Wise-Zahlungsanweisungen (`payment_link` oder `bank_transfer`) mit Rate-Limiting & Persistenz in `billing.wise_payments`.
  - `supabase/functions/wise-webhook/index.ts`: Edge Function für `balances#credit` & `transfers#state-change` mit RSA-SHA256-Verifikation und idempotentem `paid`-Update.
  - `arbeitsbuch/index.html` & `en/workbook/index.html`: optionaler Zweit-Button `#abBuyWise` (bei `wiseEnabled: false` verborgen; bei `true` neben Stripe `#abBuy` sichtbar) inkl. aktualisierter CSP-Hashes (`scripts/csp.py`).
  - `supabase/functions/_shared/wise_test.ts` & `tests/wise-billing.js`: automatisierte Unit- und UI-Tests.
- **Offener PR #2:** `codex/confirmed-embed-pricing-nov28` („Aktualisiere White-Label-Tarife auf DE/EN-Seiten“) — unberührt.

## 3. Git-Branch und Commit

- **Repository:** `https://github.com/dancryptomind-hub/geld-kompass`
- **Aktiver Arbeits-Checkout:** `/Users/dancryptomind/Developer/geld-kompass`
- **Aktiver Branch:** `codex/whitelabel-billing-nov28` (gepusht auf `origin/codex/whitelabel-billing-nov28`)
- **Basis-Commit (`origin/main`):** `88807e8`

## 4. Erledigte Aufgaben

- **2026-12-05 · Plus-Rechner rechnen richtig (Claude Code):** Monatsbericht/Geldjahr mit Ist-Zahlen (kein Dividenden-Durchschnitt), Depot-Kursgewinn/-verlust je Monat und im Jahr (`mrDepot`), Dividenden in Fremdwährung umgerechnet (PR #35). Privates Repo: Stresstest, Freiheits-Report, Cashflow, Schneeball, Szenarien, Umzug rechnen mit typischem Monat (`typData`, Ø der letzten bis zu 3 vollen Monate, nur eigene Daten) statt angebrochenem laufendem Monat; Cashflow-Kalender rechnet USD-Dividenden um (geld-kompass-plus #1 live, #2). Tests: `month-report-depot.js`, `stress-typical-month.js`, `dividend-currency.js` (noch nicht in `.github/workflows/test.yml`, Workflow-Dateien nicht schreibbar).
- [x] OmniRoute-OAuth für **OpenAI Codex** (`codex`) und **Google / Antigravity** (`antigravity`) über sicheren lokalen Loopback-Callback abgeschlossen (keine OAuth-Codes im Chat oder Obsidian gespeichert).
- [x] Routing-Profil `FREE-CODING` mit Priority-Rotation **Codex OAuth → Google/Antigravity OAuth → Ollama Lokal** konfiguriert und live getestet (automatisches Failover bei Codex `429 model_cooldown` auf Antigravity `claude-sonnet-5-5-medium` in < 1 s).
- [x] Aktiven Git-Checkout sauber aus iCloud nach `/Users/dancryptomind/Developer/geld-kompass` verlagert.
- [x] Wise Business als zusätzliche Zahlungsalternative neben Stripe implementiert (Migration, `_shared/wise.ts`, `wise-checkout`, `wise-webhook`, `billing-config.js`, DE/EN Arbeitsbuch-UI, CSP, Deno- & Playwright-Tests).
- [x] Branch `codex/whitelabel-billing-nov28` auf GitHub gepusht und `PROJECT_STATE.md` mit Projektordner + Obsidian-Vault synchronisiert.

## 5. Offene Aufgaben

- [ ] **White-Label-Checkout-UI (`/einbinden/` & `/en/embed/`):** Optional nach Merge von PR #2 (`codex/confirmed-embed-pricing-nov28`) den Wise-Business-Button (`wise-checkout` für `whitelabel_pro_*` / `whitelabel_team_*`) auch auf den White-Label-Seiten ergänzen.
- [ ] **Supabase Deployment & Secrets (nach Freigabe durch Dan):**
  1. Migration `supabase/migrations/20261128_wise_business_payments.sql` auf Projekt `cwznthfefbeglamnwyry` anwenden.
  2. Edge Functions `wise-checkout` und `wise-webhook` deployen.
  3. Wise-Business-Secrets in Supabase setzen (`WISE_ENABLED=1`, `WISE_PAYMENT_LINKS_JSON` und/oder `WISE_ACCOUNT_IBAN` + `WISE_ACCOUNT_HOLDER` + `WISE_ACCOUNT_BIC`, `WISE_WEBHOOK_PUBLIC_KEY`).
  4. Erst nach erfolgreichem End-to-End-Test `wiseEnabled: true` in `billing-config.js` freischalten.
- [ ] **PR für `codex/whitelabel-billing-nov28` erstellen & CI (`Tests`-Workflow inkl. Playwright) prüfen.**

## 6. Testergebnisse (2026-11-28)

- **OmniRoute `FREE-CODING` Live-Failover:** Bestanden — Codex `429 model_cooldown` → automatischer Wechsel auf Google/Antigravity (`claude-sonnet-5-5-medium`, `200 OK`; `gemini-3.8-flash-high`, 2,8 s `200 OK`) + lokaler Ollama-Fallback (`qwen2.5-32k`, 14 s `200 OK`).
- **`python3 scripts/csp.py --check`:** Bestanden (`OK: CSP in allen Seiten aktuell`).
- **`deno check` (`wise-checkout`, `wise-webhook`, `billing-checkout`, `billing-webhook`):** Bestanden (0 Fehler).
- **`deno test --allow-env supabase/functions/_shared/`:** Bestanden (**18/18 Tests grün**: 14 bestehende Stripe-/Policy-Tests + 4 neue Wise-Tests inkl. RSA-SHA256-Signaturprüfung).
- **JS-Syntaxprüfung (`node --check billing-config.js tests/wise-billing.js`):** Bestanden.
- **Playwright lokal:** `playwright` ist im lokalen Repo nicht installiert (läuft in GitHub Actions CI).

## 7. Bekannte Fehler / Einschränkungen

- **Wise Business noch nicht live aktiviert (`wiseEnabled: false`):** Bewusst sicher deaktiviert, bis Dan die Wise-Business-Secrets in Supabase hinterlegt und einen echten Live-/Sandbox-Test freigibt.
- **Codex OAuth temporär im Cooldown (`429 model_cooldown`):** OmniRoute umgeht den Cooldown automatisch über Google/Antigravity OAuth und bindet Codex nach Ablauf des Cooldowns wieder automatisch ein.

## 8. Exakter nächster Arbeitsschritt

1. In `/Users/dancryptomind/Developer/geld-kompass` auf Branch `codex/whitelabel-billing-nov28` einen Pull Request gegen `main` öffnen (oder nach Merge von PR #2 `scripts/build_embed.py` um die Wise-Zahlungsoption für White-Label-Tarife erweitern) und die GitHub-Actions-CI inkl. Playwright (`tests/billing-ui.js` & `tests/wise-billing.js`) prüfen.
2. Nach Dans Freigabe und Hinterlegung der Wise-Secrets in Supabase: Migration + `wise-checkout`/`wise-webhook` deployen, testen und `wiseEnabled: true` schalten.

## Ergänzung 2026-12-03 · Realistische Weltkugel (separater Entwurf)

- PR #19, Branch `dot/realistic-world-globe`, auf Main `49f70ed` abgeglichen. Kein eigener Eingriff in Stripe, Wise, Kontoabläufe oder CI-Konfiguration.
- Vollbildansicht mit 63 Städten. Suche nach Stadt, Land oder Währung auf Deutsch/Englisch, inkl. Tastatursteuerung. Bei Ausfall des 3D-Renderers bleibt der 2D-Globus bedienbar. Bildquellen siehe `globus/SOURCES.md`; Wetter ist nicht Teil dieser Version.
- Nächster Schritt: GitHub-Checks zum neuen Stand prüfen, lokale Mac-Änderungen mit Claude abgleichen und die Veröffentlichung separat freigeben. Keine Arbeiten am Zahlungsweg daran koppeln.
- White-Label erst nach Abnahme des eigenen Globus: Partner-Branding und responsive Einbettung festlegen, Domain-/Lizenzregeln serverseitig anwenden, Quellenhinweise erhalten und Einbettung in einer echten Partner-Testseite prüfen. Noch kein Verkaufsversprechen.

## Ergänzung 2026-12-08 · Tarifcheck Kfz-Werbespiel (Review-Entwurf)

- Branch `dot/tarifcheck-kfz-werbespiel`, Basis `1b56734`. Nur deutscher Kfz-Ratgeber; CHECK24, App, Zahlungswege und bisherige Partnerlinks unverändert.
- Der gelieferte Tarifcheck-Code (Partner-ID 207896) bindet das Werbemittel Monster Pursuit ein, keinen Tarifvergleich. Der Anbieteraufruf erfolgt erst per Klick in einem separaten Sandbox-Frame ohne Same-Origin-Rechte. Script- und Frame-CSP sind auf das Werbemittel im Car-Guide-Unterpfad begrenzt.
- Vor Veröffentlichung: Klauseln und Partner-Portal-Anleitung für dieses Werbemittel prüfen; Desktop/Mobilvorschau inkl. CSP, bewusstem Laden, Schließen, Rendering und Tracking ohne künstliche Konversion verifizieren. Kein Produktionsdeploy erfolgt.

- CI-Nachtrag: Nur der exakte technische Spielrahmen ist vom allgemeinen Layout-Scan ausgenommen und wird im eigenen Browser-Test auf Mobil/Desktop geprüft. Der öffentliche Kfz-Ratgeber bleibt im Layout-Test, alle Seiten bleiben in der CSP-Prüfung. Der Browser-Test simuliert Anbieter-Skript, Spiel und Ladefehler; er erzeugt keine Partner-Requests oder Conversions. Die echte Anbieter-/Trackingabnahme bleibt offen.

## Ergänzung 2026-12-08 · Wiederkehrende CI-Fehler (Review-Branch)

- Branch `dot/ci-regression-fixes-dec08`, Basis `d1aab5d`. Keine Änderung an Zahlungswegen, Produktseiten oder Veröffentlichung.
- Der Währungstest prüft die deutschen EUR/USD-Rechner in beide Richtungen gegen einen festen Kurs mit exakter Cent-Anzeige. Der öffentliche Layout-Test wartet auf das DOM und sein echtes Bereitschaftssignal statt auf alle Nebenressourcen. Der bestehende Browser-CSP-Test bleibt erhalten; der generierte CSP-Stand wird zusätzlich schon vor dem Browserstart geprüft.
- Der Dividenden-Generator fasst nur noch die beiden Kalender an. Am früheren Fehlerstand `1b56734` schrieb der alte Generator auch `globus/index.html` um; diese Änderung blieb außerhalb der erlaubten Commit-Pfade liegen. Neues Verhalten lokal mit vorhandenen Daten verifiziert: nur zwei Kalender geändert, vollständiger CSP-Check grün. Tests auf `main` erst nach erfolgreichem Push anstoßen.
- Nächster Schritt: vollständigen PR-Testlauf prüfen und sicher zusammenführen. Das isolierte Werbespiel in PR #50 getrennt abnehmen; diese Änderung schließt keine öffentlichen Seiten aus dem visuellen Test aus.

## Ergänzung 2026-12-08 · White-Label-Conversion (Review-Entwurf)

- Branch `dot/white-label-conversion`, Basis `c64e71a`. Erfasst beim vorhandenen Stripe-Checkout-Aufruf auf `/en/embed/` und `/einbinden/` ausschließlich eine feste Kanalgruppe, optional ein fest definiertes Kampagnenkürzel und die Seitensprache als Stripe-Metadaten für Checkout Session und Subscription. Keine zusätzliche Anfrage, kein Tracking-Cookie, kein Analytics-Identifier, keine Rohreferrer/Query-Parameter; GPC/DNT lässt das Signal weg. Preise, Weiterleitungen, Besteuerung, Lizenzfreigabe, Wise und Plus bleiben unverändert. Bestehende offene Stripe-Sitzungen behalten ihre ursprünglichen Metadaten.
- Erlaubte Kampagnenkürzel (jeweils `?gk_campaign=…` auf der passenden Landingpage): `uk_white_label_outreach`, `de_white_label_outreach`, `youtube_white_label`, `instagram_white_label`. Ein Besuch ohne feststellbare Herkunft bleibt unklassifiziert; kein angeblicher E-Mail-Treffer aus fehlendem Referrer.
- Cloudflare bleibt die Quelle für ganze Besuche, Seite, Land und Referer; es wertet diese Kampagnenparameter oder eigene Ereignisse nicht aus. Die Änderungsdateien liefern Käufen künftig eine Zuordnung, aber keine Kaufquote je Quelle/Kampagne. Gesamtquote: im selben Berichtsfenster bestätigte White-Label-Erstzahlungen durch Besuche der White-Label-Seiten teilen; zeitversetzte Käufe und nicht empfangene Beacons machen das zu einer Näherung. Für eine belastbare Quellenquote sind passende anonyme Besuchszähler je Quellenkategorie und Sandbox-QA separat nötig.
- Auswertung: nur echte erste positive Zahlungen nach dem qualifizierten White-Label-Checkout aus Stripe, keine Checkout-Klicks, Verlängerungen, Testkäufe (auch markierte Live-Tests) oder vollständig erstattete Käufe. Der bestehende signaturgeprüfte Webhook verschickt dadurch keine zusätzlichen Nachrichten und bleibt unverändert. Keine Alt-Daten nachträglich zuschreiben.
- Nächster Schritt vor Veröffentlichung: Datenschutzhinweis für Kategorie-Metadaten im Checkout ergänzen/prüfen und in einer Stripe-Sandbox den gesamten GBP-Pfad für Gast und Bestandskonto mit einem erlaubten Kampagnenkürzel und ohne Analytics-Signal testen. Danach Frontend und Supabase-Funktion nach Freigabe veröffentlichen. Kein Produktionsdeploy und keine live Zahlungen aus diesem Branch.
