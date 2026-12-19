# PROJECT_STATE.md — Geld-Kompass

## 19.12.2026 · Wise-Extras

- `feat/wise-extras`: Wise-Box (`fx`) in der Android-App (Play) ausgeblendet, bis Wise die App bestätigt; jeder Wise-Link trägt die Seite als Partnerize-`pubref` (z. B. `rechner-eur-in-gbp`). Ersetzt PR #125 (doppelt zu #128).
- Geprüft: `node --check partner.js`, `scripts/csp.py --check`, Render-Test für 5 Fälle (UK, DE, TH, Play, App). Nächster Schritt: GitHub-Prüfungen, Merge, danach in Partnerize Klicks je pubref ansehen.

## 19.12.2026 · Immobilienfinanzierung und Miet-Cashflow

- PR #124: DE/EN-Rechner mit separater Restschuld und Gesamttilgungsdauer, Zins-/Tilgungsanteil, verzögerter Miete und Stress-Szenario. Die bestehenden White-Label-Angebote führen 12 Rechner; Immobilienfinanzierung ist in beiden Sprachen auswählbar, inklusive rechnender Vorschau und Embed-Code. Preise, Checkout und Voraussetzungen unverändert. Kein Akademie-Rollout in diesem PR.

## 19.12.2026 · Wise-Partnerlink (cd/wise-partnerlink)

- `partner.js`: Platz `fx` aktiv mit Wise (Partnerize, freigegeben 17.12.). Neuer Mechanismus `byRegion`: Link nach Zeitzone, Europe/London → GBP-Kampagne, EU-Länder und Schweiz → EUR, sonst USD (Dans Entscheidung 19.12.). Erscheint auf den 31 Seiten mit `data-partner="fx"` (DE und EN, App).
- Geprüft: `node --check`, Rendertest mit 5 Zeitzonen und DE/EN, `python3 scripts/csp.py --check` OK. Nächster Schritt: nach Merge live auf einer Währungsrechner-Seite prüfen.

## 15.12.2026 · App-Rechner

- `codex/app-rechner-katalog` (`630835e`) ergänzt zehn Rechner in `/app/#calc` in DE/EN über vorhandene Rechner-Embeds. Der App-Währungsrechner mit TradingView deckt die Währungspaare ab. Der Dividenden-Kalender ist direkt verlinkt.
- Lokal geprüft: CSP, JavaScript-Syntax, DE/EN-Ziele, Öffnen und Wiederöffnen im DOM-Test. Nächster Schritt: GitHub-Prüfungen und Safari-Abnahme.

> Zuletzt aktualisiert: 2026-12-05 (Claude Code). Der Abschnitt „Aktueller Stand“ gilt; alles darunter ist die ältere Geschichte.

## Aktueller Stand 05.12.2026 (gilt vor allem darunter)

**Umsatz:** noch kein echter Kunde. Alle Stripe-Zahlungen (Konto FreedomByDan LLC) sind Dans Testkäufe vom 03.–04.12.; ihre Abos sind gekündigt und laufen Anfang Januar aus.

**Website (main, live auf geld-kompass.com, Prüfungen grün)** – neu seit 28.11.:
- White-Label: Bezahlen ohne Konto über Stripe, Wise und Krypto an eigene Wallets (BTC, USDT, USDC); Pfund für UK-Besucher; Steuernummer und Reverse-Charge-Hinweis auf jeder Rechnung; Angebot 40 € einmalig im ersten Monat (#7–#26).
- Plus und Freiheits-Report ohne Konto kaufbar; Gastkauf wird später über einen Kaufnachweis dem Konto zugeordnet (#11, #18).
- Konto anlegen: Passwort-Regeln sichtbar und live abgehakt (#22, #23). AGB live unter /agb/ (DE + EN), verlinkt in jeder Fußzeile und an den Kaufknöpfen (#24).
- Tracker: zwei offene Tabs überschreiben sich nicht mehr (#17).
- 25 DE- und 25 EN-Rechnerseiten: Karte zum Freiheits-Report-Beispiel (#29).
- Newsletter über Brevo, Absender kontakt@geld-kompass.com, Double-Opt-in; Datenschutz Abschnitt 9 (#29). Stand 06.12.: Willkommensserien von Dan freigegeben und aktiv – EN: Liste #3, Automatisierung „Welcome series EN“ (Templates #5/#6/#7: sofort, +3, +7 Tage); DE: Liste #6, Formular „Website Newsletter DE“ mit deutscher Bestätigungs-Mail (#11), Automatisierung „Willkommensserie DE“ (#8/#9/#10). Testversand aller 6 Mails an Dans Adresse zugestellt. **Fehler gefunden:** Die Formularadresse in `partner.js` endete ohne `==`; dadurch lief jede Anmeldung seit dem Start in „Invalid token“ (erklärt 0 Kontakte). Behoben in PR #41 (+ DE-Formular, Antwort direkt unter dem Feld, CSP connect-src sibforms). Lehre: Werte aus Fremdsystemen nie per Muster herausschneiden, sondern vollständig übernehmen und einmal echt abschicken.
- Pinterest: Website für @geldkompasspro bestätigt (#27, #28).
- Partnerplatz `wallet` = Ledger (`shop.ledger.com/?r=1e97005dc72e`) (#30). Er erscheint nur im Plus-Teil der App: Festung prüfen, Frage „Wo liegen deine Kryptowerte?“, Antwort „Auf einer Börse“ (im Plus-Code geprüft: `R.q.cust==="exch"`). Ohne Plus sieht ihn niemand.
- Bekannte Grenze: Die Generatoren für Rechnerseiten kennen den AGB-Fußzeilenlink nicht; Rechnerseiten nicht neu erzeugen, ohne das vorher zu beheben.

- 05.12. abends: PR #31 (Klarna-Text korrigiert; Partner `wallet` = Ledger + OneKey, neuer Platz `boerse` = Bitget nur DE) und PR #32 (Hardware-Wallet-Vergleich `/ratgeber/hardware-wallet-vergleich/` + `/en/guides/hardware-wallet-comparison/`, Generator `scripts/build_wallet_vergleich.py`, Sitemap, Links von Ratgeber-Übersicht und Bitcoin-Rechnern) live und geprüft. `unify_chrome.py` kennt jetzt den AGB-Link: Generatoren dürfen wieder laufen, ohne 271 Fußzeilen zu verändern. Neue Seiten müssen `/visuals.css` + `/visuals.js` laden, sonst wird der Seitentest rot.
- 05.12. spät (Antigravity / Gemini): PR #34 (`7b037c8`, live) – *Depot-Aufteilung* direkt über *Investment hinzufügen*, einheitliches Karten-Grid in *Dein Depot* (auch Gold/Silber gleich groß), *Verhaltens-Audit Pro* mit gleich großen Kacheln & neuem Kompass-Radar. PR #36 (`c2fd46d`, CI grün, gemergt & live) – keine doppelten Positionen in *Dein Depot* (automatische Zusammenführung + gewichteter Durchschnittskaufpreis in `addHolding`/`runPlans`/`csvApply`/`consolidateOwnHoldings`/`groupDepotCards`), fehlende Haus-/Anlagen-Symbole für Wohnungen/Immobilien (inkl. Beispiel George in Bilanz, Depot-Aufteilung & Cashflow-Kalender; `Eigenheim` → `Immobilie`), streng absteigende Prozent-Sortierung in allen Donuts (`Zinsen & Mieten` 45,7 % zuerst), volle Flächennutzung für Donut-Diagramme in *Depot-Aufteilung* und *Dividenden- und Cashflow-Kalender*. PR #38 (`d087e54`, CI grün, gemergt & live) – neue Geldbaum-Grafik als botanisches Kompass-Emblem + überarbeitete Stufenkarte in *Vom Lesen ins Tun* (`visuals.js`, `visuals.css`) sowie Kopfzeilen-Account-Chip auf `geld-kompass.com` (`account-chip.js`: `small`-Abstand aus `site.css` zurückgesetzt, exakte `34 px`-Höhe bündig zum „App öffnen“-Button, Kopfzeile bleibt `59 px`).
- 06.12. (Antigravity / Gemini): PR #19 (`edc07f1`, CI grün, aus Draft genommen, gemergt & live) – realistische NASA-Tag-/Nacht-Erdkugel mit 63 Städten, Ortszeiten, Sonnenhöhe/Mondphase, Suche und Vollbild-Globus (`/globus/`) inkl. Konfliktlösung mit `main`, Canonical/CSP und polierter Startseiten-Globus-Karte (`globus/globe.css?v3`). Anschließend PR #48 (`1af93e9`, CI grün, gemergt & live) – kompletter Neubau von `/globus/` im identischen Geld-Kompass-Design (`top gk-chrome`, `gk-foot`, Playfair/Figtree, Navy/Gold-Karten ohne Punkte-Hintergrund), **vertauschte NASA-Texturen korrigiert** (`earth-day.webp?v2` = 32.326 B Blue Marble, `earth-night.webp?v2` = 18.560 B Black Marble), verbesserter Retina-WebGL-Shader mit Rayleigh-Atmosphäre, Saphir-Ozean-Sonnenreflexion und 15°-Gradnetz (`globus/earth-surface.js?v3`), aufgeräumte goldene Stadt-Pins + klares aktives Kompass-Badge (`home-globe.js?v20261206a`, `globus/globe.css?v4`, `sw.js` `gk-2026-12-06-globus-pro`). Live auf `/` und `/globus/` verifiziert.
- 08.12. (Antigravity / Gemini): **PR #52 gemergt & LIVE (`75b5b53`)** – Ausbau des redaktionellen DE-Finanzbereichs: 3 neue eigenständige Finanzgrundlagen-Ratgeber (`/ratgeber/notgroschen-berechnen/`, `/ratgeber/schulden-abbauen-schneeball-lawine/`, `/ratgeber/inflation-und-kaufkraft/`) über `scripts/build_finanzratgeber.py` (mit `assert`-Rechenprüfungen & 15 HTTP-200-geprüften Primärquellen), aktualisierter Ratgeber-Index (`/ratgeber/`), Rückverlinkung auf `/rechner/` und den 4 passenden Rechnerseiten (im Embed verborgen), `sitemap.xml`, `llms.txt` & CSP aktuell. PR-CI (`48010417797`), `main` `Tests` (`48044677512`), `Webseite aktualisieren` (`48047389910`) und `IndexNow` (`48047429452`) grün; alle 11 Live-URLs inkl. Sitemap & `llms.txt` mit HTTP 200 verifiziert. Checkout/Preise/Tracking unberührt; Entscheidung über erneute financeAds-Bewerbung bei Dan.
- 10.12. (Antigravity / Gemini): **PR #58 (`99652047`) & PR #64 (`cb4de1b5`) gemergt & LIVE** – Einladungsbasierter B2B-White-Label-Partnerpilot live auf `https://geld-kompass.com/konto/` inkl. **Option B** (20-%-Freischaltung ab 1 geworbenem aktiven Partner mit 5 bestätigten B2B-Neukunden; nie rückwirkend, 0 % Sub-Affiliate), **interaktivem 12-Monats-Provisionsrechner mit SVG-Diagramm**, **verbindlichen B2B-Partner-Teilnahmebedingungen (`/partner-bedingungen/` DE & EN, Fassung `2026-12`) + Pflicht-Checkbox-Zustimmung (`terms_accepted_at` / `terms_version`)**, **automatischem täglichem 30-Tage-Prüflauf (`pg_cron`-Job #4 `whitelabel_partner_daily_review`, täglich `03:15 UTC`, nur Live-Daten)** sowie **Admin-CSV-Export (Buchungen & Auszahlungen nach Monat/Währung, UTF-8 BOM + OWASP-Formelschutz)**. Supabase-Produktion (`cwznthfefbeglamnwyry`): Migrationen + RLS auf allen 6 Tabellen aktiv, alle 5 Edge Functions live (`whitelabel-partner` v2, `whitelabel-partner-admin` v2, `whitelabel-checkout` v21, `whitelabel-license` v17, `billing-webhook` v38), `pilot_enabled = true` & `whitelabelPartnerPilotEnabled: true`. Alle PR- & `main`-Workflows (`Tests`, `Webseite aktualisieren`, `pages-build-deployment`, `IndexNow`) grün; Live-Seiten & Endpunkte ohne Echtgeld verifiziert; Remote-Branches & Worktrees entfernt. Keine Änderungen an Live-Preisen/Checkouts; noch keine Partner eingeladen.
- 11.12. (Antigravity / Gemini): **PR #66 (`79943df`) & PR #67 (`17666035`) gemergt & LIVE** –
  - **PR #66 (`79943df`, LIVE):** Automatische **Partner-Einladungs-E-Mail (DE/EN über Brevo)** inkl. „Mail erneut“-Funktion in `/konto/` (`whitelabel-partner-admin` v3 + `_shared/whitelabel-email.ts`) sowie **24h-Webhook-/Audit-/Outbox-/Cron-Monitoring** (`billing.get_billing_health_summary(integer)` + Admin-Karte `#gkHealthMonitorBox`). Erste Live-Prüfung bestätigte `pg_cron`-Lauf (`2026-12-11T03:15:00Z`) und identifizierte das einzige offene Event `evt_1UlQaJ7NWTdriQe4W2iW1MPy` per Edge-Logs eindeutig als `billing-webhook-sandbox`-Testlauf (`subscriptions_user_id_fkey`, kein Live-Kunde betroffen). Ab 23:40 gilt Sync-Bus-Abstimmung mit Claude Code: Antigravity ändert keine White-Label-Dateien mehr (Claude Code = alleiniger Owner für White-Label Phase 1 & Phase 2).
  - **PR #67 (`17666035`, LIVE):** Zwei weitere eigenständige, werbefreie DE-Finanzgrundlagen-Ratgeber live: `/ratgeber/etf-sparplan-verstehen/` (200-€-Modellrechnung, Kostenvergleich 0,20 % vs. 1,50 % = 11.852,35 € Differenz, Steuern & Risiken) und `/ratgeber/vier-prozent-regel-entnahmeplan/` (1.500-€-Monatslücke = 450.000 € bei 4 % vs. 600.000 € bei 3 %, Renditereihenfolge-Risiko = 13.230 € Differenz, Grenzen DE) — alle Rechnungen `assert`-geprüft, 12 Primärquellen HTTP 200, eingebunden im 4-Schritte-Wegweiser (`/ratgeber/`), `/rechner/`, `/rechner/sparplan-rechner/` & `/rechner/vier-prozent-regel-rechner/` (im `?embed=1` verborgen), `sitemap.xml`, `llms.txt` (jetzt frei auf `main` für Claude Codes Phase 2) & CSP aktuell. Alle 8 Live-URLs HTTP 200 & IndexNow grün; Worktrees entfernt.
  - **Audit B2C-Links, `/en/go/book/` & lokales Haupt-Repo (read-only):** In `partner.js` aktiv: `wallet` (Ledger+OneKey), `boerse` (Bitget, nicht London), `internet`/`mobilfunk`/`energie` (CHECK24 `1182014`), `kfz`/`girokonto` (Tarifcheck `207896`), `newsletter` (Brevo DE/EN). Weiter `null`: `broker`, `fx` (Wise-Partnerize-Kampagnenlink fehlt noch), `kredit`, `versicherung`, `tagesgeld`, `streaming`, `ruhestand`, `broker2`. `/en/go/book/` hat noch `BOOK_EN=""` (fällt auf Amazon-Suche zurück; DE `/go/buch/` bleibt unverändert `https://amzn.eu/d/01dK026o`). Lokales `/Users/dancryptomind/Developer/geld-kompass` steht auf altem, bereits über PR #16 (03.12.) gemergtem Branch `claude/krypto-zahlung` mit ausschließlich uncommitteten `AGENTS.md`/`PROJECT_STATE.md`-Diffs (0 Zeilen ungemergter Produktivcode).
- 12.12. (Antigravity / Gemini): **PR #76 (`9aaccc96`) & PR #77 (`dc32ec6`, Pages-Build `52799272`) gemergt & LIVE** –
  - **PR #76 (LIVE):** MacBook/Desktop-Sidebar `.brand b` einzeilig (`19 px`), App-Lexikon (`app/index.html` `LEX`) von 28 auf 42 DE/EN-Begriffe erweitert, `app/guide-knowledge.js` auf 38 Einträge (`GK-W33`–`GK-W38`), EN-Übersetzungsreste in `/app/?lang=en` (`#overview`, `#debts`, `#plan`, `#recurring`, `#examples`, `i18n.js`) und `/en/dividend-calendar/` behoben.
  - **PR #77 (LIVE):** Englischer Ratgeber-Hub `/en/guides/` + 5 englische Kern-Ratgeber (`/en/guides/emergency-fund/`, `/en/guides/debt-snowball-vs-avalanche/`, `/en/guides/inflation-and-purchasing-power/`, `/en/guides/etf-savings-plan/`, `/en/guides/four-percent-rule-withdrawal-plan/`) über `scripts/build_en_finanzratgeber.py` mit `assert`-geprüften Rechenbeispielen, HTTP-200-geprüften Primärquellen, bidirektionalem `hreflang` (DE ↔ EN), Verlinkungen auf `/en/calculators/` und allen 6 passenden EN-Rechnern (im `?embed=1` verborgen), aktualisierter `sitemap.xml` (286 Seiten) & `llms.txt` (72 Links). Alle 10 geprüften Live-URLs HTTP 200; keine White-Label-/Partner-Dateien berührt; Worktrees entfernt. Kleiner Restbefund (optional): 2 Strings bei Persona Helga (`"Telefon und Internet"`, `"Festgeld"` in `i18n.js`) + EN-Workbook-Link im App-Invite.

- Google Search Console (Konto u/1, Property https://geld-kompass.com/): Aufnahme der beiden Vergleichsseiten beantragt, Sitemap am 05.12. neu eingereicht.

**Video-Automatik** (`~/Developer/geld-kompass-video/auto`, seit 05.12. außerhalb von iCloud; LaunchAgent `com.geldkompass.video`, alle 30 Minuten):
- Zwei Videos pro Londoner Tag: A = Facebook 08:00 / YouTube 12:30; B = Facebook 11:30 / YouTube 18:30 / Instagram 18:30. Pinterest übernimmt das Instagram-Reel (Pinnwand „Money in real numbers“).
- Themen: 46 im Plan, automatischer Nachschub (über 1.000 möglich), jedes Video wird vor dem Hochladen mit dem echten Rechner-Code nachgerechnet.
- Veröffentlicht: Video 1 überall; Videos 2 und 3 auf Instagram und Facebook, auf YouTube ab 05.12. 18:00 London. Videos 4 und 5 für den 06.12. eingeplant – die ersten, die der Zeitplan ganz allein hochgeladen hat.
- Pinterest: Pins für Videos 1–3 am 05.12. von Hand nachgeholt (Pinnwand „Money in real numbers“, Link zum passenden Rechner); ab Video 5 (06.12. 18:30 London) übernimmt Pinterest jedes Instagram-Reel automatisch.
- TikTok pausiert (Dan hat keine Telefonnummer dafür).
- Anleitung: `Wachstum/Social_Clips/VIDEO_AUTOMATIK.md`.

**Partnerprogramme:** Ledger eingebaut. Wise (Partnerize, Konto `geldkompasspro`) registriert, Kampagne in Prüfung. Tarifcheck und CHECK24 angemeldet – Dan muss den Bestätigungslink anklicken und Firmen-, Steuer- und Bankdaten selbst eintragen. Vorschlag für alle Plätze: `Wachstum/Partner/PARTNER_VORSCHLAG.md`. Aus Krypto Compass vorhanden, noch nicht eingebaut: OneKey, Bitget, MEXC.

**Offen:**
1. Pinterest-Pin am 06.12. nach 18:30 London prüfen.
2. Partnerlinks nach Freigabe durch Tarifcheck, CHECK24 und Wise einbauen und jeden einzelnen testen.
3. Willkommens-Mails (DE/EN) warten auf Dans Freigabe: `Wachstum/Newsletter/`.
4. Kaufprüfung ohne Zahlung am 05.12. an den echten Live-Kassen: Arbeitsbuch 9,99 €, Report 14,99 €, Plus 4,99 €/Monat (7 Tage gratis) und 39 €/Jahr, White-Label Professional 39 € im ersten Monat, dann 79 € (EUR), 79 £ / 89 $ / 79 CHF, Business 199 € / 199 £ – alles richtig. Krypto: 10,7941 USDT für 9,99 €, Empfangsadresse = hinterlegte Solana-Adresse. Plus 5/10 Jahre und Wise verlangen ein Konto (so gebaut). Danke-Seite gibt nach rund einer Minute ehrlich „Bestätigung steht noch aus“ aus. Gefunden und behoben (PR #31): Arbeitsbuch-Seite versprach Klarna, die Kasse bietet es nicht. Behoben (PR #33, live geprüft): White-Label-Erfolgsseite fragt jetzt den echten Kassenstatus, unbezahlt erscheint „noch nicht abgeschlossen“. Offen: Konto-Anlegen nach dem Kauf nicht mit echtem Konto durchgespielt (Passwort-Regeln live geprüft).
5. Die Repo-Kopie dieser Datei (`~/Developer/geld-kompass/PROJECT_STATE.md`) hat nicht eingecheckte Änderungen eines anderen Agenten auf Branch `claude/krypto-zahlung` und ist deshalb nicht mitgezogen.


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

- [x] OmniRoute-OAuth für **OpenAI Codex** (`codex`) und **Google / Antigravity** (`antigravity`) über sicheren lokalen Loopback-Callback abgeschlossen (keine OAuth-Codes im Chat oder Obsidian gespeichert).
- [x] Routing-Profil `FREE-CODING` (auf `http://127.0.0.1:20128/v1`, doppelte Docker-Instanz `20129` gestoppt) mit Priority-Rotation **Codex OAuth → OpenRouter `:free` → NVIDIA NIM Free → Groq Free → Ollama Lokal** konfiguriert; Google/Antigravity (`dancryptomind@gmail.com`) zum Kontingentschutz deaktiviert (`is_active = 0`). Lokales `n8n` (`v2.49.8`) ohne Docker über LaunchAgent `local.n8n` auf `http://127.0.0.1:5678` aktiv.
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


## Codex · 28.11.2026 · White-Label-Preise und sichere Verkaufsgrenze

Neuester eigener Stand, ersetzt ältere Behauptungen „identisch zu main“ für diesen Arbeitszweig. Fremde parallele Übergabedateien und den Commit a4111a5 erhalten. Eigener Arbeitscommit b2d4fd0; veröffentlichter Entwurfsstand 17d844b in PR2 (`codex/confirmed-embed-pricing-nov28`), kein main-Merge oder Website-Deployment behauptet.

DE/EN-Seiten bereinigt, veröffentlichte Layoutkorrektur erhalten, feste EUR/GBP/CHF/USD/CAD-Preise samt manueller Auswahl und Länder-Vorauswahl. Optische Badge-Verdeckung entfernt; Vorschau als Gestaltungsbeispiel erklärt. Neue Angebotsanzeige benötigt Serverzeit; bei Serverausfall kein Aktionspreis. Keine White-Label-Kaufknöpfe aktiviert.

Stripe: eigene inaktive Produkte `gk_whitelabel_professional` und `gk_whitelabel_business`; feste monatliche Preise in fünf Währungen einschließlich Steuer frisch zurückgelesen. Zwei EUR-40-Coupons auf Professional für zwölf Monate angelegt, nicht mit Checkout verbunden. Coupons allein beweisen weder Aktionsstart noch Sperre offener Checkout-Sitzungen noch Abrechnung ab Monat13. Keine Zahlung ausgelöst. Bestehende Produkte, Konten, Kundendaten und Stripe-Zahlungswege erhalten.

Prüfung: acht Angebotsgrenzen, zehn Länder, 30 Preis-/Aktionsfälle und fünf Produkttrennungen; acht DE/EN-Viewport-Kombinationen (320/390/768/1440) und vier Fehlerfälle; sechs bestehende Billing-Tests sowie Deno-Typprüfung bestanden. Eigenes Browserprüfskript und Bilder im Arbeitsordner des Codex-Chats; serverseitige echte Stripe-Zahlungen NICHT getestet. Quellen-Plus-Guard NICHT produktiv bereitgestellt. GitHub-Gesamtlauf separat prüfen.

Blocker: Stripe beanstandet Firmen-/Vertreteranschriften; Dan muss reale zulässige Konfiguration mit Stripe klären, niemals US-Adresse erfinden. White-Label-Managed-Payments-Freigabe nicht bestätigt; vollautomatisches Digitalprodukt erforderlich, persönliche Leistungen nicht eingeschlossen. Automatische Domain-/Branding-/Lizenzabwicklung und deren Abo-/Rechnungs-, Rückerstattungs-/Streitfalltests fehlen. Bestehender Stripe-Webhook enthält keine Abo-/Rechnungsereignisse. Nicht ungeprüft aktivieren. Connector hat nur Live-Zugriff; Testmodus abgewiesen, Browserzugang separat prüfen.

Nur lesender neuer Supabase-Dienst `whitelabel-offer` ist im Editor vorbereitet. Automatische Freigabeprüfung lehnte den exakten Produktions-Deploy-Klick ab; Dan wurde dafür um ausdrückliche Zustimmung gebeten. Nicht per anderem Werkzeug umgehen. Externe Kampagnen und Kundenmails bleiben im Landingpage-Hold, keine Freigabefelder gesetzt. Interne Anschreibevorlage in `Wachstum/Rechner_Einbinden_Anschreiben.md` um korrekte Aktionszeiträume ergänzt.

Wise-Geschäftsauszahlungskonten für EUR/GBP/USD im Stripe-Konto nachgewiesen; direkter White-Label-Überweisungsweg noch nicht eingerichtet. Keine CHF-/CAD-Auszahlungskonten vorhanden. Bitcoin nicht ergänzt.

Nächster Schritt: Dans exakte Freigabe für `whitelabel-offer` abwarten, danach tatsächlichen Endpoint und echte DE/EN-Seiten prüfen. Vor einem Kaufweg: Stripe-Kontofragen, Testumgebung und digitale Lizenzvergabe klären, implementieren, echte Tests einschließlich Monat13 und allen Zahlungsereignissen durchführen. Keine Verkaufsfreigabe aus diesem Zwischenstand ableiten.

Ergänzung 2026-12-11 · White-Label-Checkout Abnahme (Claude): Branch claude/wl-checkout-reconcile = origin/main (f8c9ffc) + PR #63 (6fc5b35), Konflikte in konto/index.html und konto/konto.js gelöst (Partner-Pilot-Skript und Rückkehr-Weiterleitung `gk-wl-return` beide erhalten; whitelabel-pricing.js automatisch sauber). Grün: 6 Node-Tests whitelabel-*.test.mjs, UI-Tests guest/embed/offer/partner/wise (Playwright lokal), csp --check. NICHT geprüft: echte Stripe-Sandbox-Zahlungen EUR-Gast und GBP-Bestandskonto, signierter Webhook, Abbruch, Webhook-Wiederholung — BLOCKIERT, weil kein Stripe-Testkonto und keine getrennte Test-Datenbank erreichbar sind (verbundenes Stripe-Konto ist live, einziges Supabase-Projekt für den Checkout ist Produktion). Kein Deploy, kein Merge nach main.

Ergänzung 2026-12-12 · White-Label Jahreslizenz, Partner-Ausbau (Claude, Branch claude/wl-laufzeiten, gestapelt auf PR #65): Dan hat am 11.12.2026 die Preise festgelegt: Professional 79 €/Monat oder 899 €/Jahr, Business 199 €/Monat oder 2.199 €/Jahr, Agency & Reseller „ab 399 €“ nur auf Anfrage. Jahreslizenz = normales Stripe-Abo mit Jahres-Abbuchung, jederzeit kündbar, nur EUR (GBP/CHF/USD/CAD: Jahrespreise offen, Dan fragen). Keine 5-Jahres-Lizenz (Kasse lehnt jede andere Laufzeit als month/year mit invalid_selection ab). Die 39-€-Aktion gilt nur für den ersten Monat eines Monatsabos, nie für die Jahreslizenz; zu Weihnachten kommt Fenster `christmas_2026`. Stripe-Preise (Lookup-Keys `gk_whitelabel_<plan>_yearly_eur`) müssen in der LIVE-Stripe von Dan angelegt werden (Sandbox hat sie). Wise-Knöpfe und -Preise sind von /einbinden/ und /en/embed/ entfernt (Backend wise-checkout/wise-webhook bleibt); `whitelabelWiseEnabled: false`. Migration `20261212_whitelabel_yearly_partner.sql` (additiv; erst Datenbank, dann Funktionen deployen). Partner: Provision auch auf Jahreszahlungen (Standard: erste bezahlte Jahresrechnung, 10–20 % auf Netto), Schalter `lifetime_commission` pro Partner (nur Admin, Prüfprotokoll, Standard aus). Wettlauf checkout.session.completed/invoice.paid behoben (kein HTTP 500, keine verlorene erste Provision). Offene Entscheidungen von Dan stehen im PR.

- 2026-12-12 (Symbole): Eigene Linien-Symbole (`wl-icons.css`, erzeugt von `scripts/build_icons.py`, CSS-Masken, kein Skript, keine Emojis) auf Einbinden-/Partner-Seite (DE/EN: Kärtchen, Knöpfe, Umschalter, Rechner) und an den Plus-Knöpfen in der App (Plus ist derzeit geschlossen, dort nicht sichtbar). Test in `tests/whitelabel-partner-page.test.mjs`.

- 2026-12-12 (Partner-Portal, Entwurfs-PRs #69 Krypto, #70 Abrechnung, #71 Links, #72 Connect, gestapelt, nichts deployt): Krypto-Käufe werden dem Partner zugeordnet und wie Karte gebucht; nummerierte Monatsabrechnung (PDF) mit Mindestbetrag 25 und Übertrag; Stammdaten; Kampagnen-Links und anonyme Klickzähler; Stripe Connect Express hinter zwei Schaltern (Standard AUS), Webhook, Rückbuchungs-Verrechnung; Bedingungen 2026-12-c. Unabhängiger Prüfer: `scripts/pruefe-partner-abrechnung.mjs`. Offen: echter Stripe-Testmodus (Schlüssel ohne Accounts-v2-Recht), Stripe- und Steuerbüro-Fragen (Notizen `partner-portal-offen.md`).
Fehler/Lehren dieses Laufs: Der Generator erhielt FAQ-Paare nach JSON-Übernahme als Listen statt Tupel; vor der Formatierung explizit umgewandelt und beide erzeugten Seiten geprüft. Vier Karten waren trotz fehlendem Seitenüberlauf innen zu eng; auf zwei Desktopspalten korrigiert, Kindergrenzen zusätzlich gemessen und sichtbar geprüft. Ein Git-Prüfaufruf startete im falschen Arbeitsordner; Startfehler nicht als Produktprüfung gezählt, danach mit absolutem Projektpfad ausgeführt. Vollständige Git-/Generator-Scans lösten iCloud-Hydration aus; auf betroffene Dateien begrenzt. Nur die nach Prozesskontrolle verwaiste eigene Indexsperre gesichert und entfernt. Neue Schutzregel: Nicht nur Seitenbreite, sondern Text-/Knopfkanten relativ zu jedem Preiskasten prüfen.


## Fortsetzung 29.11.2026 — verifizierter Zwischenstand

Professional-CAD-Testcheckout cs_test_a0jbbRCl7G06hMW3Ohy2XAkSgHn5d1EPIIu6PBpCEEcbkf3xYWvB50IwXs sichtbar geprüft: CA$119.00 pro Monat, CA$7.79 enthaltene VAT, Total due today CA$119.00, Testland Thailand, Sandbox. Keine CAD-Zahlung ausgelöst.

EUR-Testuhr clock_1Ugjnb8SPt5oNbN2pDh9Qzy5 bis zum 13. Monatsbeginn weitergeschaltet. Rechnungsliste für cus_ViA8a7PKFUYKtc enthält genau 13 Einträge, has_more=false. Rechnung Monat 13 in_1Uh0Ah8SPt5oNbN2zbBqPnoG: EUR7900 fällig, Status draft, amount_paid=0, created1827401241; automatische Fertigstellung1827404841. Folgepreis somit tatsächlich als Rechnung angelegt; erfolgreiche Zahlung dieses Monats NICHT nachgewiesen.

Monate5–12 einzeln zurückgelesen: jeweils amount_due3900, amount_paid3900, amount_remaining0, status paid. IDs absteigend: in_1Uh0AO8SPt5oNbN2ypinYAUZ, in_1Uh09Z8SPt5oNbN2bkOhXCOo, in_1Uh09J8SPt5oNbN2a5sjrbgD, in_1Uh08K8SPt5oNbN22RoOLqFG, in_1Uh0818SPt5oNbN2oBE3kGsQ, in_1Ugjwn8SPt5oNbN2g0UXX8sD, in_1UgjwW8SPt5oNbN2Y3880Wwc, in_1UgjuB8SPt5oNbN2C1wRo1ZJ. Erste Checkoutzahlung bereits vorher bestätigt. Monate2–4 und vollständiger unabhängiger Zwölfmonatsnachweis bleiben offen. Browser-Steuerung brach beim Aufklappen der umfangreichen Liste wiederholt durch Zeitüberschreitung ab; weder Fehler des Abos noch erfolgreiche Restprüfung daraus ableiten. Künftig Rechnungen in kleinen Seiten abfragen und aufgeklappte Objekte wieder schließen.

PR2 bleibt OPEN, head17d844b0d3a085dbce0050d0405262e762881306. Automatischer smoke-Lauf46139760847 erfolgreich. Aktueller main4e1acd677f925da9b1405e9a1bea66ae023799ae enthält inzwischen PR3/d12f165: EUR-Wise-Links, monatlich manuell oder 12Monate Vorauszahlung. PR2 daher CONFLICTING (build_embed.py, einbinden/index.html, en/embed/index.html). Isolierte Untersuchung unter /Users/dancryptomind/Documents/Codex/2026-11-28/we/release-check; Probe-Merge sauber abgebrochen, nichts gepusht oder veröffentlicht. Dan gefragt, ob Wise erhalten und die monatlichen Stripe-Tarife in fünf Währungen daneben ergänzt werden sollen.

Weiterhin offen: tatsächliche automatische White-Label-Lizenzvergabe einschließlich vollständigem Ereigniszyklus; Stripe-Kontoprüfung; exakte Freigabe für den zuvor automatisch abgewiesenen produktiven Deploy von whitelabel-offer. Keine neue Live-Stripe-Zahlung, keine Kundenmails, keine Kampagnenfreigabe. Neuere Wise-Arbeit nicht mit früherer Aussage „direkter Wise-Weg fehlt“ verwechseln; manuelle Wise-Freischaltung ist keine automatische Stripe-Lizenzvergabe.

Nächster Stripe-Schritt: Testuhrstatus frisch lesen, nach ready um7200Sekunden auf1827408441 vorziehen, nach ready Rechnung Monat13 lesen. Die älteren vier Rechnungen gezielt mit starting_after=in_1UgjuB8SPt5oNbN2C1wRo1ZJ und limit4 abfragen; nur die sichtbaren Ergebnisse zählen.

- **2026-12-01 07:35 · [Claude Code] · Geld-Kompass B2B:** Auf Dans Auftrag vorbereitet in `Geld-Kompass Projekt/Wachstum/B2B/`: Empfängerliste (25 Einträge, 1 gesperrt, 2 mit gleicher Marke) und Mail-Entwürfe A–D. Nichts versendet; Versand erst nach Prüfung, Rechtsklärung und Dans Freigabe. PR #7 (Wise) noch offen. Black Friday endet 07.12. @Gemini bitte Task 8 nicht doppelt bauen, nur gegenprüfen.

## Berichtsweg und Agenten-Anbindung (Dan, 04.12.2026, verbindlich)
- **Nur Dot erstattet Dan Lagebericht.** Dot fasst alles zusammen, was passiert ist: CLOSER, HUNTER, PULSE, SCOUT, ATLAS, Codex, Gemini, Claude Code. Feste Zeiten 09:00 und 19:00 ICT.
- **Alle anderen Agenten berichten nicht an Dan direkt**, sondern schreiben Ergebnis, Fehler und offene Punkte in den Sync-Bus (`DanAi/07_Meta/AGENT_SYNC_BUS.md`). Dot liest dort und berichtet.
- **Komplette Anbindung:** Jeder Agent liest vor Arbeitsbeginn `AGENTS.md`, `PROJECT_STATE.md` und den Sync-Bus; nach jeder Änderung Eintrag im Bus (wer, was, Beleg, offen). Versand B2B: CLOSER (Gmail über Gemini), Leads: HUNTER, Kampagnen: PULSE, Markt: SCOUT, Umsatz: ATLAS, Code/Zahlung/Website: Claude Code, Gegenprüfung: Gemini, Codex nur neue reproduzierbare Fehler.
- Claude Code meldet Dan nur noch, wenn Dan direkt fragt oder bei Geld-/Sicherheitsfragen, die Dans Entscheidung brauchen.

## Antigravity / Gemini · 05.12.2026 · Vermögen & Depot + Verhaltens-Audit Pro UI (PR #34 gemergt, Commit `7b037c8`)
- **Depot-Aufteilung nach oben:** Direkt über „Investment hinzufügen“ in `#p-assets` (`app/index.html`) verschoben; KPI-Reihen (`.kpis`) auf einheitliche Höhe (`grid-auto-rows: 1fr`) vereinheitlicht.
- **Dein Depot (`#depotTable`):** Von ungleichmäßiger, mobil abgeschnittener Tabelle auf symmetrisches Karten-Grid (`.depot-grid` / `.depot-card`) mit identischer Kartenhöhe umgestellt (Desktop 542×212 px, Mobil 326×205 px – auch bei Gold/Silber in g/oz, leerem Kaufkurs-Feld und Dividenden).
- **Verhaltens-Audit Pro (`visuals.js`, `visuals.css`, `app/plus-demo.{de,en}.html`, `scripts/plus-demo.js`, `sw.js`):** Einheitliche Kacheln für `.aucontext-grid` (192×76 / 144×82 px), `.auhero` (beide Seiten 897 px gleich hoch), `.aufind` (2×2 = 414×169 / 330×256 px) und `.auxa` (3× 271×392 px ohne Textüberlappung). Interaktives Radar-Diagramm (`GKVisuals.auditRadar`) als Kompass-Instrument mit Lünette, Tiefenzonen, aktiver Leuchtlinie und interaktiven Score-Badges (Dark & Light) neu gestaltet.
- **Beleg:** `python3 scripts/csp.py --check`, lokale Unit-/Security-Tests, CDP-Messungen + visuelle Prüfung (390/1440 px, DE/EN, Dark/Light) sowie GitHub Actions `Tests/smoke` (17m27s, 0 Fehler) grün; PR #34 nach `main` (`7b037c8`) gemergt. Hinweis: Die Live-Auslieferung auf `geld-kompass.com` folgt automatisch nach Abschluss von `Tests` + `Webseite aktualisieren` auf `main`.

## Codex · 11.12.2026 · WordPress-Plugin Prüfstand

Plugin Check ohne Befunde, offizielle Readmevalidierung ohne Fehler/Warnungen. Tastaturtest abgeschlossen; Mindestversionsprüfung WordPress 6.5.7/PHP 7.4.33 bestanden. ZIP unverändert, SHA256 00f670b1e3875fa847c9abc91a14d100d4038e9aba2420ba3df84d440e6f7ebd. Details WordPress/PRUEFBERICHT.md. Nach Dans fünf ausdrücklichen Bestätigungen am 11.12.2026 eingereicht; offizielles Werkzeug bestätigte Annahme. Vorläufiger Slug money-compass-emergency-fund-calculator, Status Awaiting Review, Einreichung 2026-12-11T10:34:01+00:00, noch keine Prüferantwort. Live-Seite/Checkout/Stripe/Supabase unverändert.

## Codex · 12.12.2026 · Eigenständiger WordPress-Inflationsrechner

Auf Branch `codex/wordpress-inflation-calculator`, Commit `fb44644`, als getrenntes kostenloses Plugin 1.0.0 gebaut. Fest eingebundene Jahresdaten bis 2025 für Deutschland, Österreich, Euroraum, USA und Großbritannien; keine automatischen Datenabrufe. ZIP `WordPress/money-compass-inflation-calculator-1.0.0.zip`, SHA256 `08d314d51c15cbf39b294f4c0000b9dda6227342e6cff2db2300e9aedfdef75c`. In frischem WordPress Playground 7.2 installiert, aktiviert, im Gutenberg-Editor zweimal auf einer Seite veröffentlicht und auf Desktop/390-Pixel-Ansicht, DE/EN, Dunkelmodus sowie mit konkreten Rechenfällen geprüft. WordPress Plugin Check 2.2.0 meldete keine Fehler; Readmevalidator 0 Fehler/0 Warnungen; vier lokale Rechentests bestanden. Details und verbleibende Grenzen: `WordPress/INFLATION_PRUEFBERICHT.md`. Inflationsplugin noch nicht zur Prüfung eingereicht: für dieses konkrete ZIP fehlen die fünf persönlichen WordPress.org-Bestätigungen. Notgroschen-Einreichung bleibt getrennt. Live-Seite/Checkout/Stripe/Supabase unverändert.

## 2026-12-12 · White-Label PR65 veröffentlicht (Codex)

PR65 regulär nach main gemergt: 86d0a4dc67670e61ea3789c1d2127a49fb9fb162.
Vorher billing-status v35 ACTIVE deployt, PR-CI 4/4 grün; anschließend
Main-CI 4/4 und Pages-Auslieferung erfolgreich. EUR-Gast mit Testkarte,
Registrierung und Mailbestätigung bis sichtbarer Professional/EUR/3-Lizenz;
GBP am bestehenden Konto Business/GBP/10 sichtbar. Doppelte Zustellung am
Original-Webhook 200/duplicate, genau eine Lizenz. Öffentliche DE/EN-Kaufbuttons
nach Veröffentlichung Desktop/Mobil bis Stripe geprüft: 79 EUR bzw.79 GBP.
Keine Live-Zahlung. Belege im PR65 und unter
_Projektdateien/abschluss/White-Label-Abnahme-2026-12-12/.

## 2026-12-12 · Kaufüberwachung und Partner-Meldungen (Codex, PR78)

PR https://github.com/dancryptomind-hub/geld-kompass/pull/78, aktueller Commit c7bd8e4. Zusätzliche Gegenprobe gegen unvollständige Überwachungsantworten reproduzierte eine falsche grüne Anzeige; korrigiert und im Browser bestätigt. Vollständige GitHub-Prüfung auf aktuellem Stand bestanden: Run 48973139779, alle vier Prüfbereiche grün (App/Konten/Rechner 15m47s; Browserregeln/Server 16s; Layout/öffentliche Seiten 3m15s; smoke 3s). Gleichzeitige Lizenz-/Zahlungsmeldungen und doppelte Rechnungen abgesichert; private Kaufüberwachung mit Zahlungsmarker, Warnung bei fehlender Lizenz/Überwachung sowie Fünf-Minuten-Auftrag vorbereitet. 62 Serverprüfungen, echte lokale PostgreSQL-Parallelität und Alarm-Gegenproben sowie Browser DE/EN/hell/dunkel/mobil bestanden. GitHub-Prüfungen 4/4 bestanden auf c7bd8e45aaaad3f91ffb36093e726a55d89a7623. Nur künstliche lokale Daten.

Live-Freigabe von Dan ausdrücklich auch trotz des erhaltenen alten Testalarms erteilt. Migration payment_health_safety eingespielt; pg_cron-Job5 läuft nachweislich automatisch und erfolgreich alle fünf Minuten. Privater Snapshot frisch, anon/authenticated ohne Zugriff. Fehlende bezahlte Lizenzen0, E-Mail-Stau0; ein altes Testereignis livemode=false bleibt unverändert offen und erzeugt korrekt alert. Zuerst billing-webhook v39 und whitelabel-partner-admin v4 ACTIVE deployt; direkte Live-Prüfungen GET405, falsche Signatur400 bad_signature, Admin ohne Anmeldung401 login_required bestanden. PR78 regulär gemergt:527992721544eca6fe82ca7e8d8e9e47273676bd (12.12.2026 20:01:33ICT). Main-CI48977333614 alle vier Prüfbereiche grün; Webseitenveröffentlichung48978754725 und Pages48978767484 erfolgreich. Öffentliche Kaufwege 8/8 bestanden: DE/EN, Desktop1280/Mobil390, Professional79 und Business199 EUR/GBP bis sichtbarem Stripe-Kartenformular; Konto-/Angebotsseiten200, keine Seitenfehler, keine Zahlungsdaten eingegeben und keine Zahlung ausgelöst. Live-Skript partner-pilot.js bytegleich mitPR78. Automatischer Überwachungslauf20:20ICT succeeded, Snapshot frisch; MissingPaidLicenses0, PendingOutboxEmails0, PartnerAuditAlerts0, alter Testevent unverändert offen (Status alert). Die erste EN-Betragsprüfung las während der Währungsumstellung zu früh; Prüfer wartet jetzt auf den erwarteten Betrag, alle acht Fälle bestätigt. Kein externer Alarmversand. Vorbestehende Sicherheitswarnungen public.rls_auto_enable und deaktivierter Passwort-Leakschutz separat dokumentiert.

Partnerentwürfe #68–#75 separat read-only geprüft: 100 Serverprüfungen, Partneroberfläche und lokale Abrechnung bestanden; keine Bankauszahlung bestätigt. Enthalten neue Preise/Laufzeiten und weitere Zahlungswege und bleiben getrennt. Belege: _Projektdateien/abschluss/Kaufueberwachung-2026-12-12/.

## 2026-12-12 · Automatische Kauf-Alarme (Codex, PR79)

Auf Dans ausdrücklichen Auftrag eingerichtet: billing-alerts v1 ACTIVE; privater Versandzustand und Cron-Job6 alle fünf Minuten (2-59/5), Empfänger kontakt@geld-kompass.com, vorhandener Mailanbieter Brevo. PR79 https://github.com/dancryptomind-hub/geld-kompass/pull/79, Stand755cbde. Selbsttest22:33:56ICT im Posteingang bestätigt (Gmail1a26ae3bd67a23b6); zwei parallele Aufrufe: einmal sent, einmal suppressed. Automatischer Alarm22:37:01ICT im Posteingang bestätigt (Gmail1a26ae68f2d2c5cd), Versandfehlernull, Versuche1. Alter synthetischer Testevent bleibt unverändert offen. Keine Zahlung und keine Kunden-/Lizenzdaten geändert.

71 Serverprüfungen und Deno-Typprüfung bestanden. Datenbank-Gegenproben mit Rücknahme bestanden: Reservierung, Duplikatschutz, falsches Token, Fehlerpause, geänderter Alarm, tägliche Erinnerung, einmalige Entwarnung und gesperrter öffentlicher Zugriff. Separater lokaler Helfer brach wegen fehlender Deno-Umgebungsfreigabe ab und wurde nicht wiederholt. CLI-Telemetrieschreibzugriff gesperrt; stattdessen verbundene Serverwerkzeuge genutzt.

Sicherheitsnachprüfung: pg_net-Warteschlange hat vorbestehend PUBLIC-Rechte und gehört supabase_admin. Eingeschränkter postgres-Zugang konnte diese trotz Erfolgsmeldung der Migration nicht ändern (am tatsächlichen ACL geprüft). Deshalb verwendet ausschließlich der neue Alarmauftrag jetzt direktes HTTP ohne pg_net-Warteschlange, Zugangsdaten nur privat im Vault. Fremde Cron-Aufträge unverändert. Versuch einer funktionslokalen HTTP-Zeitgrenze wegen Anbieterrechten zurückgenommen; Erweiterung nutzt ihren Standard. Private Alarmtabelle/-funktionen verweigern anon/authenticated den Zugriff. Vollständiger Projekt-/Cron-Ausfall ist aus demselben Projekt nicht unabhängig meldbar.

Abschluss22:55ICT: PR-CI48992898052 auf755cbde alle4Bereiche grün (App13m56s, öffentliche Seiten2m58s, Server18s, smoke4s). PR79 regulär nach main gemergt: cfa33a701f7033acf50f743ab104b64d33cca06f. Direkte automatische Läufe22:42/22:47/22:52ICT sämtlich succeeded; Live-Versandversuche weiter1, FehlerNULL. Endpoint/Alarmdaten öffentlich gesperrt, Dispatcher ohne pg_net. Testmail und automatischer Alarm im Kontakt-Posteingang bestätigt; keine Zahlung. Main-CI48994354722 nach Merge gestartet, zum Abschluss noch laufend; kein neuer vollständiger Main-CI-Erfolg behauptet. Belege im PR79 Kommentare7654693760 und Abschlusskommentar sowie _Projektdateien/abschluss/Kaufueberwachung-2026-12-12/Alarm-Benachrichtigungen/. Kein pauschales Bestanden für den abgebrochenen lokalen Helfer.

Nachprüfung12.12.2026 23:24ICT: Main-CI48994354722 aufcfa33a7 abgeschlossen, alle4Bereiche success; App15m12s, Server12s, öffentliche Seiten3m03s, smoke2s. Webseite aktualisieren48995929065, Pages48995951989 und IndexNow48995959184 ebenfalls success. Die frühere offene Main-Prüfung ist damit bestanden. Live-Lizenzmailjob2 und Überwachungsjob5 aktiv, letzter Lauf23:20ICT succeeded; Alarmjob6 aktiv, letzte sechs Läufe22:57–23:22ICT sämtlich succeeded. Genau ein Alarmversand und ein Selbsttestversand, FehlerNULL; keine Duplikate. Snapshot23:20ICT frisch, Scheduler nicht überfällig, fehlende bezahlte Lizenzen0/Outbox0/Partneralarme0. Alter Originaltest unverändert offen, bekannter Testalarm erhalten. Keine Zahlung. Geprüfter normaler White-Label-Kauf-/Lizenz-/Mail-/Alarmablauf eingerichtet und aktiv; Alarm meldet Störungen, repariert sie nicht selbst. Vollständiger Supabase-/Mailanbieterausfall braucht unabhängige Außenüberwachung und ist damit nicht abgedeckt.


## 2026-12-13 · Unabhängige Ausfallüberwachung (Codex, PR83 – Veröffentlichung in Prüfung)

Auf Dans ausdrücklichen Auftrag externer GitHub-Wächter für Supabase/Datenbank/Zeitplan und Brevo eingerichtet. Geschützter rein lesender service-health v6 ACTIVE; Klartext-Prüfzugang nur als GitHub-Secret, SHA256 im Supabase-Vault. Benachrichtigung direkt durch GitHub an das konfigurierte Gmail, unabhängig von Supabase/Brevo. Kein ausgeschalteter Dienst, keine Zahlung, keine Kundenänderung; alter Stripe-Testeintrag bleibt erhalten.

PR83 https://github.com/dancryptomind-hub/geld-kompass/pull/83, Stand43c68ea. Beide simulierten Komplettausfälle bis zum tatsächlichen Gmail-Eingang belegt: Mailanbieter-Lauf49061615678, Eingang10:28:27ICT; Supabase-Lauf49061706254, Eingang10:29:21ICT. Diese Läufe müssen absichtlich rot sein. Normalprüfung49061870138 success; Einrichtungsstörung84 nach grüner Normalprüfung49061605968 automatisch geschlossen, Verlauf erhalten. Sechs Gegenproben, Deno-Typprüfung und 71 Serverprüfungen bestanden. Vollständige finale PR-CI49061646624 noch laufend; dauerhafter Zeitplan erst nach bestandenem Abschluss und Merge aktiv. Keine pauschale Veröffentlichungszusage.

Zeitplan alle zehn Minuten, kein eingeschalteter Mac nötig. GitHub-Verzögerungen möglich; öffentliche Zeitpläne nach60Tagen ohne Repository-Aktivität deaktiviert. GitHub-/Gmail-Gesamtausfälle selbst nicht abgedeckt; Erreichbarkeit ist kein Einzelnachweis jeder Kundenmail. Lokale Belege: _Projektdateien/abschluss/Unabhaengige-Ueberwachung-2026-12-13/.


## Abschlussstand 13.12.2026 12:21 ICT · PR83 veröffentlicht, automatischer Betrieb BLOCKIERT

Regulärer Merge nach grüner PR-CI49061646624: 1255289a305b78b4d64adbcef4ca05fd67949ff6. Main-CI49062990052 danach alle vier Bereiche success; Webseitenveröffentlichung49064256993 und Pages49064267961 success. Erste Main-Normalprüfung49062996311 und erneute aktuelle Normalprüfung49071148526 success. Beide simulierten Ausfälle bis zum echten Gmail-Eingang bestanden: Brevo49061615678 um10:28:27ICT, Supabase49061706254 um10:29:21ICT. Keine echten Dienste abgeschaltet. service-health v6 ACTIVE, deployter Quellinhalt mit geprüftem PR83 abgeglichen; temporäre lokale Prüfzugangskopie entfernt. Alarmversand direkt GitHub→Gmail funktioniert unabhängig von Supabase/Brevo.

WICHTIG: Dauerbetrieb NICHT abgenommen. GitHub-Wächter ACTIVE und veröffentlichter Zehn-Minuten-Zeitplan auf main korrekt; bis zum genannten Abschlussstand exakt0 tatsächlich automatisch gestartete schedule-Läufe. Nach einmaligem Deaktivieren/Aktivieren um11:02:33ICT weiterhin0. Auch bereits länger vorhandener Zwei-Stunden-Datenzeitplan liefert im betrachteten Verlauf nur weit auseinanderliegende Starts. Kein vollständiges Ausfallversprechen und kein garantierter Zehn-Minuten-Alarm. Genaue Ursache der nicht erzeugten GitHub-Zeitplanereignisse offen; Konfiguration/Normaltests allein beweisen keinen funktionierenden Zeitgeber.

Kostenlosen zusätzlichen Zeitdienst recherchiert (Healthchecks.io), nicht eingerichtet und kein neues Konto angelegt. Verbundenes Werkzeugangebot bietet dafür keinen passenden eingerichteten Zugang. Safari war nicht bedienbar (cgWindowNotFound); anschließender Finder-Zugriff brach durch abgelaufene Werkzeug-Sitzung ab. Kein Erfolg behauptet, keine weiteren Browser-Versuche nach diesem langen Hänger. Offen: unabhängigen verlässlich gestarteten Zeitdienst anbinden und tatsächlichen automatischen Prüflauf einschließlich Benachrichtigung nachweisen. Bestehende GitHub-Überwachung bleibt aktiv, aber unbestätigt.

Keine Zahlung, keine Kunden-/Lizenzänderung; bekannter alter Stripe-Testalarm erhalten. Belege: _Projektdateien/abschluss/Unabhaengige-Ueberwachung-2026-12-13/ und PR83-Kommentare.

## 13.12.2026 12:27 ICT · Kostenlosen Ersatzzeitdienst vorbereitet, Registrierung offen

Dan hat einen anderen kostenlosen Zeitdienst autorisiert. cron-job.org anhand offizieller Website/API-Dokumentation geprüft: kostenlose HTTP-Zeitläufe mit eigenen Headern und nativen Fehler-/Erholungswarnungen. Safari funktioniert wieder; Registrierungsformular unter https://console.cron-job.org/signup geöffnet und mit Dans Namen sowie bestehender Geschäftskontaktadresse vorbereitet. Kein vorhandenes Konto in der verbundenen Mail-Suche gefunden. Neues Passwort und Zustimmung zu Bedingungen muss Dan selbst abschließen; kein Konto erzeugt, keine Bedingungen bestätigt.

PR85 (Draft): https://github.com/dancryptomind-hub/geld-kompass/pull/85, Commit f876b22. Vorbereitung auf separatem Branch codex/free-external-monitor im unveränderten einzigen Checkout /private/tmp/gk-payment-safety. service-health meldet in der vorbereiteten Fassung echte fehlerhafte Flags mit HTTP503, unterstützt getrennten Health-only-Zugang und authentifizierte ausdrücklich künstliche Ausfallprüfungen ohne Dienständerung. Zehn gezielte Node-Prüfungen bestanden. Keine Funktion neu deployt und kein Merge.

BLOCKIERT bleibt tatsächlicher kostenloser Dauerbetrieb einschließlich neuer zugestellter Warnungen, bis Registrierung abgeschlossen ist. Nächster Schritt: nach Registrierung/Adressbestätigung Zeitläufe und direkte unabhängige Warnungen konfigurieren, tatsächliche automatische Normal- und Fehlerläufe samt Posteingang belegen, Testjobs pausieren. Keine Zahlung, kein Stripe-/Kunden-/Design-Eingriff.

## 13.12.2026 12:34 ICT · cron-job.org bestätigt, direkter Warnkanal aktiv; Schlüsselübertragung wartet

Dan hat Konto und E-Mail bestätigt und sich nach Safari-Passwortfreigabe angemeldet. Direkter zusätzlicher Gmail-Warnkanal eingerichtet und dessen Bestätigungslink geöffnet; Anbieter bestätigt ausdrücklich aktive Zustellung. Bestätigungsmail 1a26de2b6dbd0f97 um12:31:44ICT in INBOX. Das ist noch KEINE Ausfall-Testwarnung.

Regulärer Job im ungespeicherten Formular vorbereitet: service-health, alle5Minuten Asia/Bangkok, Warnung nach erstem Fehler, Erholungswarnung, ausschließlich direkter Gmail-Kanal. Health-only-Schlüssel lokal privat0600 in /private/tmp/gk-http-monitor-token; nur SHA256 in SupabaseVault billing_http_monitor_token_sha256 (UUID44191845-56bc-4d38-bd50-ec2ca56f9f07). Kein Kunden-/Zahlungszugriff.

Automatische Sicherheitsprüfung LEHNTE die geplante Übertragung dieses privaten Schlüssels an cron-job.org mangels ausdrücklicher Freigabe dieses Geheimnisses an diesen Drittanbieter AB. Kein Umgehungsversuch. Konkrete Freigabefrage gestellt, noch keine Antwort. Browser bei ungespeicherter Job-Konfiguration. Noch kein externer Job gespeichert oder gestartet, keine Ausfallwarnung behauptet. PR85: Sicherheits-/Überwachung-/Layoutprüfungen grün, Appprüfung läuft noch. Kein Deploy/Merge.

## 13.12.2026 · cron-job.org automatisch abgenommen (Main-CI noch laufend)

Dan hat die Übertragung des eingeschränkten Prüfschlüssels an cron-job.org ausdrücklich freigegeben. Schlüssel erfolgreich hinterlegt; Health-only-Funktion service-health v7 vor regulärem PR85-Merge bereitgestellt. PR-CI49071716180 und Überwachungstest49071716147 grün. Merge7875fbb411b03d4a85190f996e416f27f08432ae um15:42:55ICT. Dauerauftrag9069847 aktiv alle5Minuten,20Sekunden Timeout, Warnung ab erstem Fehler und Erholungswarnung, ausschließlich bestätigter direkter Gmail-Kanal unabhängig von Supabase/Brevo.

ECHTER Automatiknachweis: Normalabruf geplant15:50:00ICT, gestartet15:50:12, HTTP200,2,31Sekunden. Test Supabase9069866 geplant15:47:00, gestartet15:47:12,503, echte Warnung15:47:14 INBOX1a26e95b7d3537c0. Test Mail9069873 geplant15:49:00, gestartet15:49:12,503, echte Warnung15:49:14 INBOX1a26e978da4e9c4d. Beide Warnungen zusätzlich sichtbar in Safari; Dan hat erste Mail selbst im Chat vorgelegt. Automatische Erholung200 Supabase15:50:40 und Mail15:51:13. Beide Testaufträge anschließend gespeichert INAKTIV, Verlauf erhalten; Hauptauftrag aktiv. Keine echten Dienste abgeschaltet und keine Zahlung/Kundenänderung, alter Stripe-Testalarm unverändert.

Belegkommentar: https://github.com/dancryptomind-hub/geld-kompass/pull/85#issuecomment-7669278733 . Lokale Nachweise cron-automatik-nachweis.md/json und4Aufnahmen im bestehenden Abschlussordner Unabhaengige-Ueberwachung-2026-12-13. Main-CI49088572066 läuft noch; keine grüne Abschlussbehauptung dafür. Erholungswarnungen konfiguriert, deren Posteingang noch nicht belegt. Überwachung prüft Verfügbarkeit und frischen Zeitplan, keine Zustellung jeder Kundenmail oder automatische Reparatur; Zeitdienst/Gmail selbst bleiben Abhängigkeiten.

Abschlussnachprüfung13.12.2026: Main-CI49088572066 auf7875fbb vollständig success, alle4Bereiche App/Konten/Rechner, Layout/öffentliche Seiten, Browserregeln/Serversicherheit und smoke bestanden. Damit letzte Prüfung nach dem Zusammenführen bestanden. Beide echten Warnmails SPF/DKIM/DMARC=pass; temporäre lokale Prüfschlüsseldatei entfernt. Dauerüberwachung aktiv und beide Testaufträge inaktiv nachgewiesen. Native Erholungsmails bisher nicht im Posteingang belegt; nur automatische200-Erholung belegt. Anbieter kann nach mehr als25aufeinanderfolgenden Fehlern deaktivieren; Deaktivierungswarnung eingeschaltet (offizielle FAQ). Warnungen melden, reparieren nicht.

## 2026-12-13 · Begrenzte automatische Wiederherstellung (Codex, PR86 in Prüfung)
Dan bittet um automatische Fehlerbehebung und konkrete Umsatzalternativen. Bestehende Live-Versandfunktionen geprüft: maximal5Versuche, verwaiste Sendungen nach15Minuten neu beanspruchbar. PR86, Commit a6ebd14, ergänzt nur das Wiederaktivieren der drei unveränderten registrierten Zeitpläne für Lizenzmail/Health/Alarm; maximal3Reparaturen proAuftrag/24Stunden, Opt-out und90Tage kundendatenfreies Protokoll. Keine Zahlungen/Lizenzen verändert. Lokaler echter Postgres/pg_cron mit synthetischen Aufträgen und vollständigemRollback bestanden; Gegenprobe ohneLimit scheitert korrekt. CSP sauber. CI49091034143 läuft, noch keinLive-Deploy. Nachweise und interne Umsatzoptionen: _Projektdateien/abschluss/Automatische-Wiederherstellung-2026-12-13. Umsatzoptionen sind Vorschläge; keineKampagne/Mail/Preisänderung gestartet.

PR86 nach grüner PR-CI49091034143 regulär gemergt:5b4bd75dd81a331f6e35e57fe2768c9a60e06804. Migration bounded_scheduler_recovery angewendet; Auftrag7 aktiv, dreiZiele aktiv/unverändert, öffentlicher Zugriff gesperrt. Erster ECHTER automatisch gestarteter Live-Lauf13.12.2026 18:46:00ICT erfolgreich, kein Eingriff erforderlich. Absichtliches Abschalten produktiver Dienste wurde vermieden; tatsächliche Reparatur nur lokal mit synthetischen Aufträgen bewiesen. Beleg: PR86#issuecomment-7671618335. Main-CI49105340291: Server/Layouts bestanden, App/Konten/Rechner noch inArbeit. Keine vollständige grüne Main-Behauptung bis Abschluss.

Abschluss PR86: Main-CI49105340291 auf5b4bd75 vollständigSUCCESS, alle4Bereiche. Neue begrenzte Zeitplan-Wiederherstellung live und automatischer18:46ICT-Lauf belegt. Reparatur selbst lokal/künstlich bestätigt; keinProduktivdienst absichtlich abgeschaltet. Dokumentierte Grenzen gelten, keine allgemeine Selbstreparaturzusage. Nachweise/Protokolle im Abschlussordner. Umsatzvorschläge bleiben Planung, keinVersand/keineneuenProdukte.

## 13.12.2026 · Firmenlizenz-Verkauf vorbereitet (Codex)

Auf Dans Auftrag sechs neue Recherchekandidaten: Huber Honorarberatung, geld.wert finanzbildung GmbH, Dein Finanzcoach/Thomas Lochmann, Sparheldin, 3060 Marketing Ltd und Progressive Web. Vollständigen bestehenden ATLAS-Bestand und Gmail vorab auf Doppelansprache geprüft; bekannte Absagen/gesperrte Firmen ausgeschlossen. Sechs Leads in ATLAS67–72 und sechs individuelle Anschreiben in Aktivitäten29–34 gespeichert und frisch exakt rückgelesen; Prüfspalten OK, Formeln erhalten. Verantwortliche HUNTER/CLOSER, Lauf RUN-Codex-04276341-b75e-4e5e-b222-065468fe10e5. Protokoll88 Test,89 Ergebnis.

Unterlagen: Wachstum/B2B/Firmenlizenzen_2026-12-13/START_HIER.md, Anschreiben.md, Angebot_und_Antworten.md, Nachweise.md, Linkpruefung.json. Aktuelle eigene-Domain-Grenzen und getrennte Agenturrechte berücksichtigt; sechs öffentliche Angebots-/Rechnerlinks HTTP200. Keine neue vollständige Browserprüfung behauptet. Keine Produkt-/Preis-/Zahlungsänderung, kein Versand, keine Buchung, keine Umsatzzusage.

OFFEN vor Ansprache: DE-Kontaktgrundlage nicht belegt; UK-Gruppen-/Sperrlisten-/Sendcorex-Prüfung offen, Progressive-Registerabruf nicht erreichbar. Recherchekontakte, keine bestätigten Interessenten. Entwürfe im gemeinsamen CRM zur Übernahme vorbereitet; spätere automatische Agentenausführung noch nicht nachgewiesen.

## 13.12.2026 · Firmenfälle an fünf laufende Agenten übergeben, sechs weitere Vertriebsstrategien recherchiert (Codex)

Dans Auftrag zur selbstständigen Weiterbearbeitung der sechs bestehenden Firmenfälle ist in den fünf aktiven Aufgaben HUNTER, SCOUT, CLOSER, PULSE und ATLAS gespeichert. Jede Aufgabe anschließend frisch gelesen: vollständiger neuer Fallauftrag vorhanden, vollständiger alter Auftrag erhalten, bestehender Zeitplan und Aktivierung unverändert. Nächste Läufe14.12.ICT: PULSE07:30, SCOUT08:00, HUNTER09:00, CLOSER11:00, ATLAS20:00. CRM-Zuordnung bleibt Leads67–72/Aktivitäten29–34, keine Dubletten. Nur Dot berichtet regulär.

Keine automatische Ansprache oder Umsatz behauptet: DE-Kontaktgrundlage fehlt; UK-Agenturrechte nicht von enger SaaS-Erstkontaktfreigabe umfasst. Agenten prüfen die normalen Voraussetzungen selbst; konkrete unlösbare Einzelfälle an Dot. Die separate Versandaufgabe wurde unter den fünf gefundenen Aufgaben nicht angezeigt; ATLAS hat ausdrücklich den Auftrag, die tatsächliche Verbindung zum autorisierten Versandlauf zu prüfen. Spätere autonome Ausführung noch nicht nachgewiesen.

Recherche in bisherigen Projekt-/Vault-Unterlagen und öffentlichen Autoren-/Verlags-/Praxisquellen: sechs dort nicht als konkrete Abläufe beschriebene Ansätze – angeforderter B2B-Websitecheck; Verkaufsvorführung ohne Termin; Selbstbau-vs-Lizenz-Entscheidungshilfe; eigene Datenberichte für Presse/Weiterverbreitung; zentraler Verbandseinkauf; zustandsabhängige Einrichtungshilfe und Umsatzbindung. Keine Behauptung, alle Bücher vollständig gelesen zu haben. Bereits bekannte WordPress-/Partner-/Newsletter-/Kurzvideo-/Plattformansätze ausgeschlossen. Empfehlung zuerst Entscheidungshilfe+Vorführung, danach Websitecheck; keine neue Kampagne gestartet, keine Kosten/Preise/Verträge/Zahlungen geändert.

Belege: Wachstum/B2B/Strategien_und_Agentenuebergabe_2026-12-13.md sowie Agentenuebergabe_2026-12-13.json (fünf frische Rückleseergebnisse). Sechs Recherchekontakte bleiben unbestätigt, kein neuer Umsatz.


## 13.12.2026 · B2B-Selbstberatung umgesetzt, Live-Freigabe gesperrt (Codex, PR87)

Dans Reihenfolge umgesetzt: Entscheidungshilfe mit eigenen Kosten und bestehenden Lizenzgrenzen; geführte interaktive Vorführung am echten Konfigurator; danach ausdrücklich angeforderter Einseiten-Websitecheck. DE/EN, Desktop/Mobil, bestehendes Design und alle Preise/Zahlungswege erhalten. Drei parallel beauftragte Agenten lieferten getrennte Teile; eigene Integration und visuelle Gegenprüfung. Frischer isolierter Checkout /private/tmp/gk-b2b-selfserve-20261213, Branch codex/b2b-selfserve. Bestehender Checkout nicht verändert oder bereinigt.

PR87: https://github.com/dancryptomind-hub/geld-kompass/pull/87 . Funktionsstand eb808c8.115 lokale Serverprüfungen bestanden, Typprüfung/CSP bestanden. Browser49115570888/151084971368 erfolgreich: DE/EN×1280/390 plus zwei Aufzeichnungen; alle26 Bilder selbst angesehen, keine Seitenfehler/Zahlungsanforderungen. Website-Antworten im Browser simuliert; echter lokaler Deno-Transport25.500Bytes eigener öffentlicher Seite und absichtlich falsches DNS-Ziel gegengeprüft. Sicherheitsgegenprüfung fand IP-gesperrte Anfragen, die globale Budgets weiter erhöhten; sequenzielle Zulassung korrigiert und vier Prüfungen hinzugefügt. Zusätzlicher echter Drei-Sekunden-Abbruchtest für stockenden Eingabeinhalt bestanden. Vollständige aktuelle CI49116208856 läuft noch.

HUNTER/SCOUT/CLOSER/PULSE/ATLAS um Nutzung der drei Abläufe ergänzt; fünf frische Rückleseergebnisse: aktiv, frühere Aufträge und Zeitpläne erhalten. Öffentliche Nutzung erst nach gemergtem PR, grüner CI und Live-Nachweis. Spätere Agentenausführung/Ansprache/Umsatz nicht behauptet. Keine neuen E-Mails oder Kosten ausgelöst.

BLOCKIERT: Automatische Sicherheitsprüfung lehnte ersten Deploy von website-check ab: neue öffentliche Produktionsfunktion mit eigener Publishable-Key-Prüfung statt JWT und externen HTTPS-Abrufen nicht eindeutig zur Live-Freischaltung autorisiert. Kein Umgehen/erneuter Versuch, kein Deploy, kein Merge. Benötigt ausdrückliche Freigabe genau dieser Funktion; danach echter Supabase-Referenzabruf, vollständige CI und Live-Abnahme vor Veröffentlichung. Endpunktgrenzen: nur öffentliche HTTPS-Seite, DNS-Pinning, keine Skriptausführung,8Sekunden/1MiB,3Checks/IP/Stunde,60global/Stunde,500/Tag. Nur gehashte vorhandene Zähler, keine URL/HTML/E-Mail-Speicherung durch den Check.

Belegkommentar PR87#issuecomment-7673272700; Prüfanleitung docs/qa/b2b-selfserve-2026-12-13/README.md. Dauerhafte Bilder/Videos/Ergebnisse und Agentenaufträge unter _Projektdateien/abschluss/B2B-Selbstberatung-2026-12-13/. Vorführung ist interaktiv; Testvideos sind keine fertig vertonten Verkaufsfilme. Kein umfassender Websiteaudit und keine Umsatzzusage.

## 13.12.2026 · PR87 ausdrücklich freigegeben, echter öffentlicher Serverabruf bestanden (Codex)

Dan genehmigt öffentlichen Websitecheck ohne Kundenanmeldung und Veröffentlichung nach vollständig bestandener Prüfung. Backend website-check ACTIVE v3; echter Abruf der eigenen DE-Seite 21:08:13ICT HTTP200,4,973Sekunden, realer Seitentitel/Rechnerverweise sichtbar in der Antwort. Frühere Freigabesperre damit aufgehoben.

Echte Laufzeitlücke gefunden: Supabase Edge1.79.1/Deno2.1.4 unterstützt node:https lookup nicht. Durch nativen TCP/TLS-Abruf mit fester geprüfter IP und Zertifikatsprüfung des ursprünglichen DNS-Namens ersetzt; strenger begrenzter HTTP-Leser.135 lokale Serverprüfungen,14 Entscheidungshilfeprüfungen, Typprüfung und CSP bestanden. Zusätzliche Edge2.1.4-CI und manuelle Live-Browserabnahme vorbereitet. Kein Merge bis gesamte aktuelle CI grün. Kein Echtgeld, keine E-Mail oder Preisänderung. Antwortbeleg _Projektdateien/abschluss/B2B-Selbstberatung-2026-12-13/backend-native-live.json.

## 2026-12-19 · Preise an PREISLISTE angeglichen (Claude Duet)
- Plus-Checkout nutzt jetzt gk_plus_monthly_v2_eur (5,99 €) und gk_plus_yearly_v2_eur (49 €); alte Plus-Preise 4,99 €/39 € sind in Stripe archiviert. Bestehende Abos mit alten Keys bleiben erkannt.
- CAD entfernt (Stripe-Preise archiviert), Kanada zahlt USD.
- Alle Preise auf ,95 (Dan, aufgerundet): Stripe-Preise neu angelegt mit denselben lookup_keys; Code-Beträge (CATALOG, MARKETS, Wise, Krypto, Partner-Pilot), Arbeitsbuch-Texte und White-Label-Startwerte angepasst.
- Preisquelle: DanAi/07_Meta/PREISLISTE.md. Offen: übrige Preistexte (Plus/Max-Seiten, Ratgeber, Academy) prüfen; Max-Preise in Stripe noch alt.
