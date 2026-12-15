#!/usr/bin/env python3
"""Erzeugt die fünf deutschsprachigen Finanzgrundlagen-Ratgeber:
  - ratgeber/notgroschen-berechnen/index.html
  - ratgeber/schulden-abbauen-schneeball-lawine/index.html
  - ratgeber/inflation-und-kaufkraft/index.html
  - ratgeber/etf-sparplan-verstehen/index.html
  - ratgeber/vier-prozent-regel-entnahmeplan/index.html

Alle Rechenbeispiele werden beim Erzeugen automatisiert gegengerechnet (assert).
Amtliche Inflationsdaten stammen aus data/hicp_annual.json (Eurostat HVPI DE).
Danach ausführen:
  python3 scripts/build_llms.py
  python3 scripts/csp.py
"""
import html
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://geld-kompass.com/'
STAND_ISO = '2026-12-07'
STAND_DE = '7. Dezember 2026'
LOGO = '<img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="34" height="34">'
VIS = '<link rel=stylesheet href=/visuals.css?v20261104a><script src=/visuals.js?v20261104a></script>'
HEADER = (
    '<header class="top gk-chrome"><div class="wrap">'
    '<a class="logo" href="/">' + LOGO + '<b>Geld-<span>Kompass</span> <span class="pro">Pro</span></b></a>'
    '<nav><a href="/rechner/">Rechner</a><a href="/ratgeber/">Ratgeber</a>'
    '<a class="navapp" href="/app/"><span class="l">App öffnen</span><span class="s">App</span></a></nav>'
    '</div></header>'
)
FOOTER = (
    '<footer class="gk-foot"><div class="wrap"><nav>'
    '<a href="/rechner/">Rechner</a><a href="/ratgeber/">Ratgeber</a>'
    '<a href="/einbinden/">Einbinden</a><a href="/auswandern-finanzen/">Auswandern</a>'
    '<a href="/arbeitsbuch/">Arbeitsbuch</a><a href="/impressum/">Impressum</a>'
    '<a href="/datenschutz/">Datenschutz</a><a href="/agb/">AGB</a>'
    '<a href="/werbung/">Werbung</a>'
    '<a href="https://geld-kompass.com/go/whatsapp/" target="_blank" rel="noopener">WhatsApp</a>'
    '</nav><p>Geld-Kompass Pro · © FreedomByDan · Begleiter zum Buch „Der einfache Weg zur Finanziellen Freiheit“ '
    '· Allgemeine Finanzbildung, keine Anlage-, Steuer- oder Rechtsberatung. Alle Berechnungen sind Modellrechnungen.</p>'
    '</div></footer>'
)
CF = (
    '<!-- Cloudflare Web Analytics (ohne Cookies, keine personenbezogenen Daten) -->'
    '<script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
    'data-cf-beacon=\'{"token": "d5b51a031e8c4e26b08ad199a6bfd2da"}\'></script>'
)

esc = html.escape


def verify_calculations():
    """Prüft alle Rechenbeispiele gegen die exakten Formeln der Website-Rechner."""
    # 1) Notgroschen
    budget_items = [750, 320, 90, 110, 60, 70]
    assert sum(budget_items) == 1400
    assert 1400 * 3 == 4200
    assert 1400 * 6 == 8400
    assert 2200 - 1400 - 450 == 350
    assert 1000 / 200 == 5
    assert 1400 / 200 == 7
    assert 4200 / 200 == 21
    assert (4200 - 1000) / 200 == 16
    assert (4200 - 1000) == 3200
    assert 21 * 150 + 50 == 3200  # 22 Monate bei 150 €/Monat

    # 2) Schuldenabbau: exakt dieselbe Simulationslogik wie rechner/schneeball-lawine-rechner/index.html
    def sim(ds, budget, key_fn):
        d = [dict(x, done=0, paid_int=0.0) for x in ds]
        mo = 0
        total_int = 0.0
        order = []
        while any(x['b'] > 0.005 for x in d) and mo < 1200:
            mo += 1
            av = float(budget)
            for x in d:
                if x['b'] > 0:
                    z = x['b'] * x['r'] / 1200.0
                    x['b'] += z
                    x['paid_int'] += z
                    total_int += z
            for x in d:
                if x['b'] > 0:
                    p = min(x['m'], x['b'])
                    x['b'] -= p
                    av -= p
            assert av >= -1e-9
            for x in sorted([x for x in d if x['b'] > 0.005], key=key_fn):
                if av <= 0:
                    break
                p = min(av, x['b'])
                x['b'] -= p
                av -= p
            for x in d:
                if x['b'] <= 0.005 and not x['done']:
                    x['done'] = mo
                    order.append((x['n'], mo, round(x['paid_int'], 2)))
        return mo, round(total_int, 2), order

    debts = [
        {'n': 'Kreditkarte', 'b': 3000.0, 'r': 19.9, 'm': 90.0},
        {'n': 'Dispo/Kleinkredit', 'b': 1200.0, 'r': 12.9, 'm': 50.0},
        {'n': 'Ratenkredit', 'b': 8000.0, 'r': 6.2, 'm': 160.0},
    ]
    av_m, av_int, av_ord = sim(debts, 450, lambda x: -x['r'])
    sb_m, sb_int, sb_ord = sim(debts, 450, lambda x: x['b'])
    min_m, min_int, _ = sim(debts, 300, lambda x: -x['r'])

    assert av_m == 31 and av_int == 1373.26
    assert av_ord == [('Kreditkarte', 15, 389.94), ('Dispo/Kleinkredit', 17, 154.91), ('Ratenkredit', 31, 828.41)]
    assert sb_m == 31 and sb_int == 1444.30
    assert sb_ord == [('Dispo/Kleinkredit', 7, 47.30), ('Kreditkarte', 17, 563.64), ('Ratenkredit', 31, 833.35)]
    assert round(sb_int - av_int, 2) == 71.04
    assert min_m == 50 and min_int == 2699.14
    assert round(min_int - av_int, 2) == 1325.88

    # 3) Inflation: 100 € bei hypothetischen 3 % p. a.
    assert round(100 * (1.03 ** 1), 2) == 103.00 and round(100 / (1.03 ** 1), 2) == 97.09
    assert round(100 * (1.03 ** 5), 2) == 115.93 and round(100 / (1.03 ** 5), 2) == 86.26
    assert round(100 * (1.03 ** 10), 2) == 134.39 and round(100 / (1.03 ** 10), 2) == 74.41
    assert round(100 * (1.03 ** 20), 2) == 180.61 and round(100 / (1.03 ** 20), 2) == 55.37

    # 4) Amtliche Eurostat-HVPI-Daten (DE) aus data/hicp_annual.json verifizieren
    hicp = json.load(open(os.path.join(ROOT, 'data/hicp_annual.json'), encoding='utf-8'))['DE']['index']
    assert hicp['2015'] == 100.0
    assert hicp['2020'] == 105.8
    assert hicp['2021'] == 109.2
    assert hicp['2022'] == 118.7
    assert hicp['2023'] == 125.9
    assert hicp['2024'] == 129.0
    assert hicp['2025'] == 131.9
    assert round((hicp['2025'] / hicp['2015'] - 1) * 100, 1) == 31.9
    assert round(100 / (hicp['2025'] / hicp['2015']), 2) == 75.82
    assert round((hicp['2025'] / hicp['2020'] - 1) * 100, 1) == 24.7
    assert round(100 / (hicp['2025'] / hicp['2020']), 2) == 80.21

    # 5) ETF-Sparplan: exakt dieselbe Monatszins-Formel wie rechner/sparplan-rechner/index.html
    def sparplan(m, years, r, s0=0.0):
        rm = (1.0 + r) ** (1.0 / 12.0) - 1.0
        v = float(s0)
        for _ in range(years * 12):
            v = v * (1.0 + rm) + m
        paid = s0 + m * years * 12
        return round(paid, 2), round(v, 2), round(v - paid, 2), round((v - paid) / v * 100, 1)

    assert sparplan(200, 5, 0.05) == (12000.0, 13562.75, 1562.75, 11.5)
    assert sparplan(200, 10, 0.05) == (24000.0, 30872.63, 6872.63, 22.3)
    assert sparplan(200, 15, 0.05) == (36000.0, 52964.92, 16964.92, 32.0)
    assert sparplan(200, 20, 0.05) == (48000.0, 81160.90, 33160.90, 40.9)
    assert sparplan(200, 30, 0.05) == (72000.0, 163075.18, 91075.18, 55.8)
    assert sparplan(200, 20, 0.03)[1] == 65370.89
    assert sparplan(200, 20, 0.07)[1] == 101507.28
    low_fee = sparplan(200, 20, 0.058)
    high_fee = sparplan(200, 20, 0.045)
    assert low_fee[1] == 88684.31 and high_fee[1] == 76831.96
    assert round(low_fee[1] - high_fee[1], 2) == 11852.35

    # 6) 4-%-Regel & Entnahmeplan: exakt wie rechner/vier-prozent-regel-rechner/index.html
    need_m = 2500 - 1000
    need_y = need_m * 12
    assert need_m == 1500 and need_y == 18000
    assert round(need_y / 0.04, 2) == 450000.00
    assert round(need_y / 0.035, 2) == 514285.71
    assert round(need_y / 0.03, 2) == 600000.00
    assert round((100 * 12) / 0.04, 2) == 30000.00
    assert round((100 * 12) / 0.03, 2) == 40000.00
    assert round(25 * 1.055, 3) == 26.375
    assert round(25 * 1.055 * 0.70, 2) == 18.46

    def seq_sim(start, withdraw, returns):
        v = float(start)
        hist = []
        for r in returns:
            v = v * (1.0 + r) - withdraw
            hist.append(round(v, 2))
        return hist

    seq_good = seq_sim(450000, 18000, [0.15, 0.10, -0.20])
    seq_bad = seq_sim(450000, 18000, [-0.20, 0.10, 0.15])
    assert seq_good == [499500.0, 531450.0, 407160.0]
    assert seq_bad == [342000.0, 358200.0, 393930.0]
    assert round(seq_good[-1] - seq_bad[-1], 2) == 13230.00


ARTICLE_CSS = """
.rg-bc{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:22px 0 0;font-size:13px;color:var(--muted)}
.rg-bc a{color:var(--muted);text-decoration:none}
.rg-bc a:hover{color:var(--gold);text-decoration:underline}
.rg-meta{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0 20px;font-size:13.5px;color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:14px}
.rg-meta strong{color:var(--ink);font-weight:600}
.rg-tldr{background:linear-gradient(155deg,rgba(227,181,90,.14),rgba(227,181,90,.04)),var(--card);border:1px solid var(--gold);border-radius:18px;padding:18px 20px;margin:0 0 22px}
.rg-tldr-k{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);margin:0 0 8px}
.rg-tldr p{margin:0 0 10px;color:var(--ink)}
.rg-tldr p:last-child{margin-bottom:0}
.rg-toc{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 20px;margin:0 0 26px}
.rg-toc b{display:block;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--gold);margin-bottom:8px}
.rg-toc ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:15px}
.rg-toc a{color:var(--ink);text-decoration:none}
.rg-toc a:hover{color:var(--gold);text-decoration:underline}
.rg-article h2{margin-top:36px;margin-bottom:12px}
.rg-article h3{margin-top:24px;margin-bottom:8px;color:var(--ink)}
.rg-article p{line-height:1.68;margin:0 0 14px;color:var(--ink)}
.rg-article ul,.rg-article ol{margin:0 0 16px;padding-left:22px;line-height:1.65;color:var(--ink)}
.rg-article li{margin-bottom:7px}
.rg-article li strong{color:var(--ink)}
.rg-box{background:linear-gradient(160deg,var(--card2),var(--card));border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin:20px 0}
.rg-box h3{margin-top:0;color:var(--gold)}
.rg-box p:last-child,.rg-box ul:last-child,.rg-box ol:last-child{margin-bottom:0}
.rg-tag{display:inline-block;font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:3px 9px;border-radius:999px;border:1px solid var(--line);color:var(--gold);background:rgba(227,181,90,.1);margin-bottom:10px}
.rg-tag.official{color:var(--good);border-color:rgba(91,199,160,.45);background:rgba(91,199,160,.1)}
.rg-warn{background:linear-gradient(160deg,rgba(240,138,126,.12),rgba(240,138,126,.04)),var(--card);border:1px solid rgba(240,138,126,.55);border-radius:18px;padding:18px 20px;margin:22px 0}
.rg-warn h3{margin-top:0;color:var(--bad)}
.rg-warn p:last-child,.rg-warn ul:last-child{margin-bottom:0}
.rg-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:16px 0 18px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.rg-tbl{width:100%;border-collapse:collapse;margin:0;font-size:15px;font-variant-numeric:tabular-nums}
.rg-tbl th,.rg-tbl td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.rg-tbl th.num,.rg-tbl td.num{text-align:right;white-space:nowrap}
.rg-tbl thead th{font-size:12.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--gold);background:rgba(227,181,90,.07)}
.rg-tbl tbody tr:last-child th,.rg-tbl tbody tr:last-child td{border-bottom:0}
.rg-tbl tr.sum th,.rg-tbl tr.sum td{font-weight:700;border-top:1px solid var(--gold);color:var(--ink)}
.rg-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:12px;margin:16px 0}
.rg-kpis>div{background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:14px}
.rg-kpis span{display:block;font-size:12.5px;color:var(--muted);margin-bottom:4px}
.rg-kpis b{display:block;font-size:21px;font-variant-numeric:tabular-nums;color:var(--gold)}
.rg-kpis b.pos{color:var(--good)}
.rg-kpis b.neg{color:var(--bad)}
.rg-kpis small{display:block;font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.4}
.rg-tool{background:linear-gradient(160deg,var(--card2),var(--card));border:1px solid var(--gold);border-radius:18px;padding:20px;margin:26px 0}
.rg-tool h3{margin:0 0 8px;font-family:Playfair,Georgia,serif;font-size:21px;color:var(--ink)}
.rg-tool p{margin:0 0 14px;color:var(--muted);font-size:15.5px}
.rg-tool-actions{display:flex;flex-wrap:wrap;gap:10px}
.rg-sources{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:28px 0 18px}
.rg-sources h2{margin:0 0 10px;font-size:20px}
.rg-sources ul{margin:0;padding-left:20px;font-size:14.5px;line-height:1.6;color:var(--muted)}
.rg-sources li{margin-bottom:6px;overflow-wrap:anywhere}
.rg-sources a{color:var(--gold)}
.rg-editorial{border-top:1px solid var(--line);margin-top:24px;padding-top:16px;font-size:13.5px;color:var(--muted);line-height:1.6}
.rg-editorial strong{color:var(--ink)}
@media(max-width:560px){
  html{scroll-padding-top:118px}
  .rg-article [id]{scroll-margin-top:118px}
  .rg-tldr,.rg-toc,.rg-box,.rg-warn,.rg-tool,.rg-sources{padding:15px 14px}
  .rg-tbl{font-size:14px}
  .rg-tbl th,.rg-tbl td{padding:8px 8px}
}
[data-theme=light] .rg-tldr{background:linear-gradient(155deg,rgba(184,134,47,.12),rgba(184,134,47,.03)),#fff;border-color:#9a6b16}
[data-theme=light] .rg-toc,[data-theme=light] .rg-sources,[data-theme=light] .rg-tbl-wrap{background:#fff;border-color:rgba(20,32,58,.18)}
[data-theme=light] .rg-box,[data-theme=light] .rg-tool{background:#f9f6ef;border-color:rgba(154,107,22,.4)}
[data-theme=light] .rg-kpis>div{background:#fff;border-color:rgba(20,32,58,.16)}
[data-theme=light] .rg-warn{background:#fdf2f0;border-color:#c2493c}
[data-theme=light] .rg-article p,[data-theme=light] .rg-article ul,[data-theme=light] .rg-article ol,[data-theme=light] .rg-article li,[data-theme=light] .rg-tldr p,[data-theme=light] .rg-toc a,[data-theme=light] .rg-meta strong,[data-theme=light] .rg-editorial strong{color:#14203a}
[data-theme=light] .rg-meta,[data-theme=light] .rg-bc,[data-theme=light] .rg-bc a,[data-theme=light] .rg-kpis span,[data-theme=light] .rg-kpis small,[data-theme=light] .rg-sources ul,[data-theme=light] .rg-editorial,[data-theme=light] .rg-tool p{color:#4a5670}
[data-theme=light] .rg-tldr-k,[data-theme=light] .rg-toc b,[data-theme=light] .rg-box h3,[data-theme=light] .rg-tbl thead th,[data-theme=light] .rg-kpis b,[data-theme=light] .rg-sources a,[data-theme=light] .rg-tag,[data-theme=light] main a,[data-theme=light] .eyebrow{color:#8c5d0b}
[data-theme=light] .rg-tag.official,[data-theme=light] .rg-kpis b.pos{color:#146c4e}
[data-theme=light] .rg-warn h3,[data-theme=light] .rg-kpis b.neg{color:#a83226}
[data-theme=light] .btn{color:#14203a;border-color:rgba(140,93,11,.55)}
[data-theme=light] .btn.pri{background:#8c5d0b;color:#fff;border-color:#8c5d0b}
[data-theme=light] details,[data-theme=light] .more a{background:#fff;color:#14203a;border-color:rgba(20,32,58,.18)}
[data-theme=light] details p,[data-theme=light] .more a small{color:#4a5670}
""".strip()


ARTICLES = [
    dict(
        slug='notgroschen-berechnen',
        title='Notgroschen berechnen: Wie hoch die Rücklage wirklich sein sollte',
        h1='Notgroschen berechnen: Wie viel Rücklage du brauchst und wie du sie aufbaust',
        desc='Notgroschen richtig berechnen: Welche Ausgaben dazuzählen, Rechenbeispiel mit 1.400 € Monatskosten (= 4.200 € für 3 Monate), Sparrate ableiten und Grenzen.',
        short='Notgroschen berechnen',
        teaser='Welche Ausgaben zählen, Beispiel mit 1.400 € (= 4.200 €) und realistische Sparrate',
        reading_time='6 Min.',
        tldr=(
            '<p><strong>Kurzantwort:</strong> Ein Notgroschen ist eine schnell verfügbare Geldreserve für unerwartete '
            'Notfälle – etwa eine kaputte Waschmaschine, eine größere Nachzahlung oder eine Einkommenslücke. Als '
            'Orientierung gelten meist <strong>drei bis sechs notwendige Monatsausgaben</strong>, abhängig von '
            'Einkommenssicherheit, Fixkosten und Verpflichtungen.</p>'
            '<p><strong>Rechenbeispiel auf einen Blick:</strong> Bei <strong>1.400&nbsp;€ notwendigen Monatsausgaben</strong> '
            'ergibt eine 3-Monats-Reserve genau <strong>4.200&nbsp;€</strong> (bei 6 Monaten <strong>8.400&nbsp;€</strong>). '
            'Mit einer realistischen Sparrate von <strong>200&nbsp;€ pro Monat</strong> sind die ersten 1.000&nbsp;€ nach '
            '5&nbsp;Monaten und volle 4.200&nbsp;€ nach 21&nbsp;Monaten erreicht.</p>'
        ),
        toc=[
            ('ausgaben', 'Welche Ausgaben gehören in den Notgroschen – und welche nicht?'),
            ('beispiel', 'Rechenbeispiel: 1.400 € notwendige Ausgaben ergeben 4.200 € für drei Monate'),
            ('hoehe', 'Warum die passende Höhe von Einkommen, Fixkosten und Verpflichtungen abhängt'),
            ('sparrate', 'Realistische Sparrate ableiten statt zu hoch anzusetzen'),
            ('aufbewahrung', 'Wo der Notgroschen hingehört – und wo nicht'),
            ('grenzen', 'Grenzen des Notgroschens und häufige Denkfehler'),
            ('schritt', 'Dein konkreter nächster Schritt'),
            ('faq', 'Häufige Fragen zum Notgroschen'),
        ],
        body="""
<h2 id="ausgaben">Welche Ausgaben gehören in den Notgroschen – und welche nicht?</h2>
<p>Viele Faustregeln sprechen pauschal von „drei Nettomonatsgehältern“. Für die eigene Planung sind die <strong>notwendigen monatlichen Lebenshaltungskosten</strong> jedoch oft genauer: Wer 3.200&nbsp;€ netto verdient, aber nur 1.600&nbsp;€ zwingend im Monat ausgibt, braucht eine andere Grundsicherung als jemand mit 2.700&nbsp;€ laufenden Verpflichtungen. Entscheidend ist die Frage: <em>Welche Rechnungen laufen weiter, wenn mein Einkommen plötzlich ausbleibt oder eine große Reparatur ansteht?</em></p>

<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Gehört in die Rechnung (notwendig)</th><th>Gehört nicht in die Rechnung (pausierbar)</th></tr></thead>
<tbody>
<tr><td>Warmmiete oder Kreditrate fürs Wohnen, Strom, Gas/Heizung, Wasser, Internet</td><td>Urlaubsbudget, Restaurantbesuche, Freizeit- und Hobbyausgaben</td></tr>
<tr><td>Grundbedarf für Lebensmittel, Getränke und Drogerie</td><td>Freiwillige Sparpläne (z.&nbsp;B. ETF-, Aktien- oder Rücklagensparpläne)</td></tr>
<tr><td>Notwendige Mobilität (ÖPNV-Ticket oder Arbeitsweg per Auto inkl. Treibstoff)</td><td>Geplante größere Anschaffungen (neue Möbel, Technik, Geschenke)</td></tr>
<tr><td>Pflicht- und Basisversicherungen (z.&nbsp;B. Haftpflicht, Kfz, Krankenversicherung), Rundfunkbeitrag</td><td>Kündbare Unterhaltungs-Abos (Streaming, Zeitschriften, Mitgliedschaften)</td></tr>
<tr><td>Laufende Mindestraten für bestehende Kredite sowie Unterhaltsverpflichtungen</td><td>Unregelmäßige Luxus- oder Konsumkäufe</td></tr>
<tr><td><strong>Anteilige Jahresrechnungen (durch 12 geteilt):</strong> Kfz-Steuer, jährliche Versicherungen, erwartbare Nebenkostennachzahlungen</td><td>Einmalige Sonderausgaben, für die separate Spartöpfe sinnvoll sind</td></tr>
</tbody>
</table></div>

<p><strong>Typische Stolperfalle:</strong> Wer nur den letzten ruhigen Monat auf dem Girokonto betrachtet, übersieht jährliche oder quartalsweise Abbuchungen. Eine jährliche Versicherungs- und Steuerrechnung von zusammen 720&nbsp;€ entspricht real <strong>60&nbsp;€ pro Monat</strong>, die im Ernstfall trotzdem fällig werden.</p>

<h2 id="beispiel">Rechenbeispiel: 1.400&nbsp;€ notwendige Ausgaben ergeben 4.200&nbsp;€ für drei Monate</h2>
<p>Das folgende Musterbeispiel zeigt, wie ein Einpersonenhaushalt seinen notwendigen Monatsbedarf nachvollziehbar aus den eigenen Kontoauszügen ableitet. Alle Zahlen sind ein illustratives Beispiel und keine Vorgabe für deinen Haushalt.</p>

<div class="rg-box">
<span class="rg-tag">Rechenbeispiel (Modellrechnung)</span>
<h3>Monatlicher Grundbedarf und Ziel-Rücklage</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Ausgabenposten (notwendig)</th><th class="num">Betrag / Monat</th></tr></thead>
<tbody>
<tr><td>Warmmiete inkl. Strom, Heizung und Internet</td><td class="num">750&nbsp;€</td></tr>
<tr><td>Lebensmittel und Drogerie (Basisbedarf)</td><td class="num">320&nbsp;€</td></tr>
<tr><td>Mobilität (z.&nbsp;B. ÖPNV-Ticket oder Arbeitsweg)</td><td class="num">90&nbsp;€</td></tr>
<tr><td>Pflicht- und Basisversicherungen, Rundfunkbeitrag</td><td class="num">110&nbsp;€</td></tr>
<tr><td>Anteilige Jahresrechnungen (720&nbsp;€ ÷ 12 Monate)</td><td class="num">60&nbsp;€</td></tr>
<tr><td>Laufende Mindestrate bzw. Basis-Ersatzrücklage</td><td class="num">70&nbsp;€</td></tr>
<tr class="sum"><th>Summe notwendige Monatsausgaben</th><td class="num">1.400&nbsp;€</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>Basispuffer (3 Monate)</span><b>4.200&nbsp;€</b><small>3 × 1.400&nbsp;€</small></div>
<div><span>Erweiterter Puffer (6 Monate)</span><b>8.400&nbsp;€</b><small>6 × 1.400&nbsp;€</small></div>
<div><span>Erster Start-Meilenstein</span><b class="pos">1.000&nbsp;€</b><small>Fängt viele typische Alltagsreparaturen ab</small></div>
</div>
</div>

<p>In der Einkommens- und Verbrauchsstichprobe des Statistischen Bundesamts (Destatis) macht der Bereich Wohnen, Energie und Wohnungsinstandhaltung regelmäßig den größten Einzelposten der privaten Konsumausgaben in Deutschland aus. Genau deshalb verändert ein Umzug oder eine Mieterhöhung den benötigten Notgroschen spürbar.</p>

<h2 id="hoehe">Warum die passende Höhe von Einkommen, Fixkosten und Verpflichtungen abhängt</h2>
<p>Die Verbraucherzentrale nennt als allgemeine Faustregel häufig <strong>zwei bis drei Monatsgehälter</strong> und weist ausdrücklich darauf hin, dass der tatsächliche Bedarf von der persönlichen Lebenslage abhängt. Zwei Haushalte mit identischem Einkommen können sehr unterschiedliche Risiken tragen:</p>

<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Situation im Haushalt</th><th>Typischer Richtwert</th><th>Begründung</th></tr></thead>
<tbody>
<tr><td>Unbefristete Festanstellung, zwei Einkommen im Haushalt, niedrige Fixkosten, kein eigenes Auto</td><td><strong>3 Monate</strong> notwendige Ausgaben</td><td>Einkommensausfall eines Partners ist teilweise abfederbar; geringeres Reparaturrisiko.</td></tr>
<tr><td>Alleinlebend in Festanstellung oder Haushalt mit Auto, das für den Arbeitsweg nötig ist</td><td><strong>3 bis 4 Monate</strong> notwendige Ausgaben</td><td>Kein zweites Einkommen im Haushalt; Werkstatt- oder Ersatzkosten treffen sofort.</td></tr>
<tr><td>Alleinverdiener mit Kindern, Probezeit, befristeter Vertrag, hohe Fixkosten oder Immobilieneigentum</td><td><strong>5 bis 6 Monate</strong> notwendige Ausgaben</td><td>Höhere laufende Verantwortung, längere Suchzeiten im Notfall oder größere Instandhaltungsrisiken.</td></tr>
<tr><td>Selbstständige, Freiberufler oder stark schwankende Provisionseinkommen</td><td><strong>6 Monate oder mehr</strong> (zzgl. separater Steuerrücklage)</td><td>Auftragslücken treten unregelmäßig auf; Anspruch auf Arbeitslosengeld besteht oft nicht oder nur eingeschränkt.</td></tr>
</tbody>
</table></div>

<p>Wichtig: Steuervorauszahlungen oder Nachzahlungen bei Selbstständigen sind <strong>keine</strong> Notfälle, sondern absehbare Verpflichtungen – sie gehören auf ein eigenes Rücklagenkonto, nicht in den privaten Notgroschen.</p>

<h2 id="sparrate">Realistische Sparrate ableiten statt zu hoch anzusetzen</h2>
<p>Ein häufiger Grund, warum der Aufbau nach zwei Monaten wieder abgebrochen wird: Die Sparrate wird auf den letzten verfügbaren Euro kalkuliert. Sobald ein Geburtstag, eine Arztrechnung oder ein kleiner Engpass kommt, muss das Tagesgeldkonto wieder geplündert werden.</p>

<div class="rg-box">
<span class="rg-tag">Rechenbeispiel: Sparrate &amp; Zeitplan</span>
<h3>Vom monatlichen Überschuss zur durchhaltbaren Rate</h3>
<ul>
<li><strong>Nettoeinkommen:</strong> 2.200&nbsp;€ pro Monat</li>
<li><strong>Abzüglich notwendiger Ausgaben:</strong> −&nbsp;1.400&nbsp;€</li>
<li><strong>Abzüglich sonstiger laufender Alltagsausgaben</strong> (Freizeit, Kleidung, kleine Abos): −&nbsp;450&nbsp;€</li>
<li><strong>Rechnerischer Überschuss:</strong> 350&nbsp;€ pro Monat</li>
<li><strong>Realistische Sparrate für den Notgroschen:</strong> <strong>200&nbsp;€ pro Monat</strong> per Dauerauftrag direkt nach Gehaltseingang (150&nbsp;€ bleiben als Puffer für normale Alltagsschwankungen auf dem Girokonto).</li>
</ul>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Szenario (Ziel: 4.200&nbsp;€)</th><th class="num">Offener Betrag</th><th class="num">Sparrate / Monat</th><th class="num">Dauer (ohne Zinsen)</th></tr></thead>
<tbody>
<tr><td>Start bei 0&nbsp;€ → Meilenstein 1.000&nbsp;€</td><td class="num">1.000&nbsp;€</td><td class="num">200&nbsp;€</td><td class="num">5 Monate</td></tr>
<tr><td>Start bei 0&nbsp;€ → 1 Monatsbedarf (1.400&nbsp;€)</td><td class="num">1.400&nbsp;€</td><td class="num">200&nbsp;€</td><td class="num">7 Monate</td></tr>
<tr><td>Start bei 0&nbsp;€ → volles 3-Monats-Ziel</td><td class="num">4.200&nbsp;€</td><td class="num">200&nbsp;€</td><td class="num">21 Monate</td></tr>
<tr><td>Mit 1.000&nbsp;€ Startguthaben → Ziel 4.200&nbsp;€</td><td class="num">3.200&nbsp;€</td><td class="num">200&nbsp;€</td><td class="num">16 Monate</td></tr>
<tr><td>Mit 1.000&nbsp;€ Startguthaben → kleinere Rate</td><td class="num">3.200&nbsp;€</td><td class="num">150&nbsp;€</td><td class="num">22 Monate*</td></tr>
</tbody>
</table></div>
<p class="note" style="margin:8px 0 0">*Rechnung ohne Zinsen (konservative Annahme): 21 × 150&nbsp;€ = 3.150&nbsp;€, im 22.&nbsp;Monat verbleiben 50&nbsp;€. Etwaige Tagesgeldzinsen verkürzen die Dauer leicht, sind aber variabel und werden nicht als feste Zusage angesetzt.</p>
</div>

<p>Wenn am Monatsende kaum Spielraum bleibt, starte bewusst klein – etwa mit 50&nbsp;€ oder 100&nbsp;€ im Monat – und leite einen Teil von Sonderzahlungen (Steuererstattung, Nebenkostenguthaben, Verkäufe) auf das Rücklagenkonto um. Entscheidend ist die Regelmäßigkeit, nicht Perfektion im ersten Monat.</p>

<h2 id="aufbewahrung">Wo der Notgroschen hingehört – und wo nicht</h2>
<p>Für den Notgroschen gelten drei klare Kriterien: <strong>täglich verfügbar</strong>, <strong>getrennt vom Alltags-Girokonto</strong> und <strong>ohne Kursrisiko</strong>.</p>
<ul>
<li><strong>Geeignet:</strong> Ein separates Tagesgeldkonto bei einer regulierten Bank innerhalb der EU/des EWR. Dort gilt nach dem Einlagensicherungsgesetz (§&nbsp;8&nbsp;EinSiG) die gesetzliche Einlagensicherung bis <strong>100.000&nbsp;€ je Einleger und Bank</strong> (bei Gemeinschaftskonten pro Person).</li>
<li><strong>Ungeeignet:</strong> Aktien, Aktien-ETFs, Kryptowährungen oder langfristiges Festgeld. Wertpapiere können genau dann stark im Minus stehen, wenn ein Notfall eintritt; Festgeld ist bis zum Laufzeitende gebunden.</li>
<li><strong>Praktischer Nutzen der Trennung:</strong> Liegt die Reserve auf dem normalen Girokonto, vermischt sie sich leicht mit laufenden Ausgaben. Ein eigenes Tagesgeldkonto macht sofort sichtbar, wie hoch der Puffer tatsächlich ist.</li>
</ul>

<aside class="rg-box" id="tagesgeld-vergleich" aria-labelledby="tagesgeld-vergleich-titel">
<span class="rg-tag">Anzeige</span>
<h3 id="tagesgeld-vergleich-titel">Tagesgeld für deinen Notgroschen vergleichen</h3>
<p>Wenn du deine Rücklage separat halten möchtest, achte beim Vergleich auf Verfügbarkeit, Einlagensicherung und darauf, welcher Zinssatz nach einer möglichen Aktionsphase gilt.</p>
<p>Partnerlink zu Tarifcheck: Bei einem bestätigten Abschluss über diesen Link erhalten wir eine Provision.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="https://a.partner-versicherung.de/click.php?partner_id=207896&amp;ad_id=15&amp;deep=tagesgeld&amp;tracking=gkp_notgroschen_web" rel="sponsored noopener">Tagesgeld bei Tarifcheck vergleichen</a>
</div>
</aside>

<h2 id="grenzen">Grenzen des Notgroschens und häufige Denkfehler</h2>
<ul>
<li><strong>Keine Renditeanlage:</strong> Ein Notgroschen soll nicht maximal wachsen, sondern teure Notkredite verhindern. Wenn die Tagesgeldzinsen unter der Inflationsrate liegen, verliert die Reserve real etwas an Kaufkraft – dieser kleine Preis erkauft Sicherheit und sofortige Liquidität.</li>
<li><strong>Zu großer Notgroschen bremst langfristig:</strong> Wer dauerhaft weit mehr als seinen sinnvollen Sicherheitsbedarf unverzinst parkt, verliert über viele Jahre spürbar an Kaufkraft (siehe <a href="/ratgeber/inflation-und-kaufkraft/">Ratgeber Inflation und Kaufkraft</a>).</li>
<li><strong>Notgroschen vs. teure Schulden:</strong> Wer gleichzeitig Dispo- oder Kreditkartenschulden mit zweistelligen Zinsen zahlt, baut meist zuerst einen überschaubaren <strong>Start-Notgroschen</strong> (z.&nbsp;B. 1.000&nbsp;€) auf, tilgt dann die hochverzinsten Schulden und füllt danach die volle 3- bis 6-Monats-Reserve auf.</li>
<li><strong>Kein Konsumtopf:</strong> Urlaub, Geschenke oder ein geplanter Laptop-Kauf sind keine Notfälle. Sobald der Notgroschen für einen echten Notfall genutzt wurde, sollte der Dauerauftrag ihn wieder auf das Zielniveau auffüllen.</li>
</ul>

<h2 id="schritt">Dein konkreter nächster Schritt</h2>
<ol>
<li>Öffne deine Kontoauszüge der letzten drei Monate und notiere alle Ausgaben, die bei einem Einkommensausfall zwingend weiterlaufen (inklusive jährlicher Rechnungen geteilt durch 12).</li>
<li>Multipliziere deine Monatssumme mit 3 (bei hoher Einkommenssicherheit) oder 4 bis 6 (bei höherem Risiko oder Alleinverantwortung).</li>
<li>Lege ein separates Tagesgeldkonto an – falls noch nicht vorhanden – und richte einen realistischen monatlichen Dauerauftrag direkt für den Tag nach deinem Gehaltseingang ein.</li>
</ol>

<div class="rg-tool">
<h3>Mit deinen eigenen Zahlen nachrechnen (optional)</h3>
<p>Der Text oben funktioniert auch komplett mit Zettel und Stift. Wenn du deine persönliche Zielsumme, deinen aktuellen Stand und das voraussichtliche Zieldatum mit verschiedenen Sparraten direkt durchspielen möchtest, nutze den kostenlosen Notgroschen-Rechner ohne Anmeldung.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/rechner/notgroschen-rechner/">Zum Notgroschen-Rechner</a>
<a class="btn" href="/rechner/freiheitstage-rechner/">Freiheitstage berechnen</a>
</div>
</div>
""",
        faq=[
            ('Zählen bestehende Kreditraten zu den notwendigen Monatsausgaben?', 'Ja. Alle vertraglich fälligen Mindestraten laufen auch bei einem Einkommensausfall weiter und gehören deshalb in die Berechnung der monatlichen Grundkosten.'),
            ('Sind 3 oder 6 Monate besser?', 'Das hängt von deiner Situation ab: Bei sicherer Festanstellung, zwei Einkommen und niedrigen Fixkosten reichen oft 3 Monate. Bei schwankendem Einkommen, Selbstständigkeit, Kindern oder hohen Verpflichtungen bieten 5 bis 6 Monate mehr Spielraum.'),
            ('Soll ich zuerst den vollen Notgroschen aufbauen oder teure Schulden abbauen?', 'Bei hochverzinsten Schulden wie Dispo oder Kreditkarte ist oft ein zweistufiger Weg sinnvoll: zuerst einen kleineren Startpuffer aufbauen, damit neue Engpässe nicht sofort wieder auf die Karte laufen, danach die teuren Schulden tilgen und anschließend den Notgroschen voll auffüllen.'),
            ('Ist mein Notgroschen auf einem Tagesgeldkonto geschützt?', 'Bei regulierten Banken in Deutschland und der EU gilt die gesetzliche Einlagensicherung bis 100.000 € pro Person und Kreditinstitut (§ 8 EinSiG). Prüfe vor Kontoeröffnung immer, ob die Bank der gesetzlichen Einlagensicherung unterliegt.'),
        ],
        sources=[
            ('Verbraucherzentrale', 'Sparen und Anlegen – Grundlagen zu Rücklagen und Tagesgeld', 'https://www.verbraucherzentrale.de/wissen/geld-versicherungen/sparen-und-anlegen'),
            ('BaFin (Bundesanstalt für Finanzdienstleistungsaufsicht)', 'Einlagensicherung und Anlegerentschädigung', 'https://www.bafin.de/DE/verbraucherinnen-verbraucher/themen-finanzprodukte/geldanlage/einlagensicherung-anlegerentschaedigung/einlagensicherung-anlegerentschaedigung_node'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 8 EinSiG – Höhe des Entschädigungsanspruchs (100.000 €)', 'https://www.gesetze-im-internet.de/einsig/__8.html'),
            ('Statistisches Bundesamt (Destatis)', 'Lebenshaltungskosten und private Konsumausgaben in Deutschland', 'https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Einkommen-Konsum-Lebensbedingungen/Konsumausgaben-Lebenshaltungskosten/_inhalt.html'),
        ],
        related=[
            ('/rechner/notgroschen-rechner/', 'Notgroschen-Rechner', 'Ziel-Rücklage und Zieldatum direkt berechnen'),
            ('/ratgeber/schulden-abbauen-schneeball-lawine/', 'Schulden abbauen: Schneeball vs. Lawine', 'Zwei Tilgungsstrategien im direkten Zahlenvergleich'),
            ('/ratgeber/inflation-und-kaufkraft/', 'Inflation und Kaufkraft verstehen', 'Warum ruhendes Geld über die Jahre an Wert verliert'),
            ('/ratgeber/', 'Alle Finanz-Ratgeber', 'Finanzgrundlagen, Fixkosten und Vergleiche'),
        ],
    ),
    dict(
        slug='schulden-abbauen-schneeball-lawine',
        title='Schulden abbauen: Schneeball- und Lawinen-Methode im Rechenvergleich',
        h1='Schulden abbauen: Schneeball oder Lawine – ein direkter Zahlenvergleich',
        desc='Schneeball vs. Lawine mit denselben Beispielschulden durchgerechnet: Zinsen, Mindestraten, Sondertilgung, Unterschiede und kostenlose Schuldnerberatung.',
        short='Schulden abbauen: Schneeball vs. Lawine',
        teaser='Beide Methoden mit denselben Beispielschulden verglichen – inkl. Hilfe bei Engpässen',
        reading_time='7 Min.',
        tldr=(
            '<p><strong>Kurzantwort:</strong> Bei beiden Methoden zahlst du auf <em>alle</em> Schulden immer zuerst die '
            'vertragliche Mindestrate. Der Unterschied liegt ausschließlich darin, wohin dein zusätzliches Geld '
            '(Sondertilgung) fließt: Die <strong>Lawinen-Methode</strong> greift zuerst die Schuld mit dem '
            '<strong>höchsten Zinssatz</strong> an und spart mathematisch die meisten Zinsen. Die '
            '<strong>Schneeball-Methode</strong> tilgt zuerst die <strong>kleinste Restschuld</strong> und liefert '
            'schneller das erste sichtbare Erfolgserlebnis.</p>'
            '<p><strong>Ergebnis am Beispiel (12.200&nbsp;€ Schulden, 450&nbsp;€ Monatsbudget):</strong> Beide Methoden '
            'machen in <strong>31&nbsp;Monaten</strong> schuldenfrei. Die Lawine spart genau <strong>71,04&nbsp;€ Zinsen</strong> '
            '(1.373,26&nbsp;€ statt 1.444,30&nbsp;€), der Schneeball streicht die erste Schuld dafür bereits nach '
            '<strong>7 statt 15&nbsp;Monaten</strong>. Noch größer als der Methodenunterschied ist der Effekt der '
            '150&nbsp;€ Sondertilgung: Sie spart rund <strong>1.326&nbsp;€ Zinsen</strong> und <strong>19&nbsp;Monate</strong>.</p>'
        ),
        toc=[
            ('prinzip', 'Wie Schneeball und Lawine funktionieren'),
            ('ausgangslage', 'Die Beispielschulden: alle Annahmen offengelegt'),
            ('vergleich', 'Direkter Rechenvergleich: Zinsen, Reihenfolge und Dauer'),
            ('warum', 'Warum die Methoden zu unterschiedlichen Ergebnissen führen'),
            ('grenzen', 'Vertragliche Regeln und Grenzen der Modellrechnung'),
            ('schuldnerberatung', 'Wenn das Geld nicht für alle Raten reicht: anerkannte Schuldnerberatung'),
            ('schritt', 'Dein konkreter nächster Schritt'),
            ('faq', 'Häufige Fragen zum Schuldenabbau'),
        ],
        body="""
<h2 id="prinzip">Wie Schneeball und Lawine funktionieren</h2>
<p>Wer mehrere laufende Verbindlichkeiten gleichzeitig bedient – etwa eine Kreditkarte mit Teilzahlung, einen überzogenen Dispo und einen Ratenkredit –, verliert schnell den Überblick. Beide Tilgungsstrategien bringen eine feste Reihenfolge in die Rückzahlung und folgen denselben drei Grundregeln:</p>
<ol>
<li>Du zahlst jeden Monat bei <strong>jeder</strong> Schuld mindestens die vertragliche Mindestrate, damit kein Zahlungsverzug entsteht.</li>
<li>Jeden zusätzlichen Euro über den Mindestraten (deine monatliche Sondertilgung) steckst du gezielt in <strong>eine einzige</strong> Fokusschuld.</li>
<li>Sobald eine Schuld auf 0&nbsp;€ ist, bleibt dein gesamtes monatliches Schuldenbudget gleich: Die frei gewordene Mindestrate wandert zusätzlich auf die nächste Schuld.</li>
</ol>
<ul>
<li><strong>Lawinen-Methode (nach Zinssatz):</strong> Fokusschuld ist immer der Vertrag mit dem <em>höchsten Jahreszins</em>.</li>
<li><strong>Schneeball-Methode (nach Restschuld):</strong> Fokusschuld ist immer der Vertrag mit der <em>kleinsten offenen Restsumme</em>.</li>
</ul>

<h2 id="ausgangslage">Die Beispielschulden: alle Annahmen offengelegt</h2>
<p>Für einen fairen Vergleich rechnen wir beide Methoden mit <strong>exakt denselben drei Beispielschulden</strong> und demselben monatlichen Gesamtbudget durch. Dieselben Werte sind im <a href="/rechner/schneeball-lawine-rechner/">Schneeball-oder-Lawine-Rechner</a> vorbelegt, sodass du jede Zahl selbst nachprüfen kannst.</p>

<div class="rg-box">
<span class="rg-tag">Ausgangsdaten der Beispielrechnung</span>
<h3>Drei Schulden, 450&nbsp;€ Gesamtbudget pro Monat</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Schuld (Beispiel)</th><th class="num">Restschuld</th><th class="num">Zins p.&nbsp;a.</th><th class="num">Mindestrate</th></tr></thead>
<tbody>
<tr><td>Schuld 1: Kreditkarte (Teilzahlung)</td><td class="num">3.000,00&nbsp;€</td><td class="num">19,9&nbsp;%</td><td class="num">90,00&nbsp;€</td></tr>
<tr><td>Schuld 2: Dispo / Kleinkredit</td><td class="num">1.200,00&nbsp;€</td><td class="num">12,9&nbsp;%</td><td class="num">50,00&nbsp;€</td></tr>
<tr><td>Schuld 3: Ratenkredit</td><td class="num">8.000,00&nbsp;€</td><td class="num">6,2&nbsp;%</td><td class="num">160,00&nbsp;€</td></tr>
<tr class="sum"><th>Summe</th><td class="num">12.200,00&nbsp;€</td><td class="num">–</td><td class="num">300,00&nbsp;€</td></tr>
</tbody>
</table></div>
<ul>
<li><strong>Monatliches Gesamtbudget:</strong> 450,00&nbsp;€ → davon <strong>300,00&nbsp;€ Mindestraten</strong> und <strong>150,00&nbsp;€ anfängliche Sondertilgung</strong>.</li>
<li><strong>Rechenmethode (offengelegte Vereinfachung):</strong> Monatliche Zinsbelastung mit <code>Restschuld × Jahreszins ÷ 12</code>, gleichbleibende feste Zinssätze, keine Kontoführungs- oder Sondertilgungsgebühren, keine neuen Schulden.</li>
</ul>
</div>

<h2 id="vergleich">Direkter Rechenvergleich: Zinsen, Reihenfolge und Dauer</h2>
<p>Rechnet man Monat für Monat durch, bis alle drei Restschulden auf null stehen, ergibt sich folgender Vergleich (inklusive Referenzwert ohne zusätzliche 150&nbsp;€ Sondertilgung):</p>

<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Kennzahl</th><th class="num">Lawine (450&nbsp;€/Mo.)</th><th class="num">Schneeball (450&nbsp;€/Mo.)</th><th class="num">Nur 300&nbsp;€/Mo.*</th></tr></thead>
<tbody>
<tr><td>1. Schuld erledigt nach</td><td class="num">15 Monaten (3.000&nbsp;€)</td><td class="num"><strong>7 Monaten</strong> (1.200&nbsp;€)</td><td class="num">32 Monaten</td></tr>
<tr><td>2. Schuld erledigt nach</td><td class="num">17 Monaten (1.200&nbsp;€)</td><td class="num">17 Monaten (3.000&nbsp;€)</td><td class="num">35 Monaten</td></tr>
<tr><td>Komplett schuldenfrei nach</td><td class="num"><strong>31 Monaten</strong></td><td class="num"><strong>31 Monaten</strong></td><td class="num">50 Monaten</td></tr>
<tr><td>Zinsen Schuld 1 (19,9&nbsp;%)</td><td class="num">389,94&nbsp;€</td><td class="num">563,64&nbsp;€</td><td class="num">1.351,03&nbsp;€</td></tr>
<tr><td>Zinsen Schuld 2 (12,9&nbsp;%)</td><td class="num">154,91&nbsp;€</td><td class="num">47,30&nbsp;€</td><td class="num">235,08&nbsp;€</td></tr>
<tr><td>Zinsen Schuld 3 (6,2&nbsp;%)</td><td class="num">828,41&nbsp;€</td><td class="num">833,35&nbsp;€</td><td class="num">1.113,03&nbsp;€</td></tr>
<tr class="sum"><th>Gesamtzinsen bis 0&nbsp;€</th><td class="num">1.373,26&nbsp;€</td><td class="num">1.444,30&nbsp;€</td><td class="num">2.699,14&nbsp;€</td></tr>
<tr class="sum"><th>Gesamtzahlung (Schuld + Zinsen)</th><td class="num">13.573,26&nbsp;€</td><td class="num">13.644,30&nbsp;€</td><td class="num">14.899,14&nbsp;€</td></tr>
</tbody>
</table></div>
<p class="note" style="margin-top:-6px">*Vergleichswert „Nur 300&nbsp;€/Mo.“: gleiches Modell ohne die 150&nbsp;€ Extra-Budget, aber mit Weitergabe frei werdender Mindestraten innerhalb der 300&nbsp;€. Im Online-Rechner werden Beträge über 1.000&nbsp;€ auf ganze Euro gerundet (1.373&nbsp;€ vs. 1.444&nbsp;€, Differenz 71&nbsp;€).</p>

<div class="rg-kpis">
<div><span>Zinsvorteil Lawine vs. Schneeball</span><b class="pos">71,04&nbsp;€</b><small>Lawine zahlt weniger Zinsen bei gleicher Gesamtlaufzeit</small></div>
<div><span>Erstes Erfolgserlebnis Schneeball</span><b>Monat 7</b><small>8 Monate früher eine Schuld weniger (statt Monat 15)</small></div>
<div><span>Effekt der 150&nbsp;€ Sondertilgung</span><b class="pos">1.325,88&nbsp;€</b><small>Ersparnis gegenüber 300&nbsp;€ Budget (und 19 Monate schneller)</small></div>
</div>

<h2 id="warum">Warum die Methoden zu unterschiedlichen Ergebnissen führen</h2>
<p>Jeder zusätzlich getilgte Euro spart ab diesem Zeitpunkt künftige Zinsen in Höhe des jeweiligen Vertragszinssatzes. Ein Euro, der auf die Kreditkarte mit <strong>19,9&nbsp;%</strong> fließt, verhindert knapp 20&nbsp;Cent Jahreszinsen. Derselbe Euro auf dem Kleinkredit mit <strong>12,9&nbsp;%</strong> verhindert knapp 13&nbsp;Cent Jahreszinsen – also <strong>7&nbsp;Cent pro Jahr weniger</strong>.</p>
<ul>
<li><strong>Warum der Unterschied hier 71,04&nbsp;€ beträgt:</strong> Beim Schneeball bleiben die 3.000&nbsp;€ zu 19,9&nbsp;% in den ersten sieben Monaten nur bei ihrer Mindestrate von 90&nbsp;€, wovon anfangs knapp 50&nbsp;€ allein für Zinsen draufgehen. Deshalb kostet die Kreditkarte beim Schneeball <strong>563,64&nbsp;€</strong> statt <strong>389,94&nbsp;€</strong> Zinsen (+173,70&nbsp;€). Gleichzeitig sinken beim Schneeball die Zinsen auf Schuld&nbsp;2 um 107,61&nbsp;€ – unterm Strich bleiben 71,04&nbsp;€ Zinsnachteil (inkl. kleiner Nachwirkung auf Schuld&nbsp;3).</li>
<li><strong>Wann der Zinsunterschied deutlich größer wird:</strong> Liegen die Zinssätze weit auseinander – zum Beispiel eine kleine, günstige Schuld mit 4&nbsp;% neben einer großen Kreditkartenschuld mit 20&nbsp;% – oder dauert die Tilgung viele Jahre, spart die Lawine oft mehrere Hundert Euro.</li>
<li><strong>Warum manche trotzdem mit dem Schneeball besser fahren:</strong> Nach 7&nbsp;Monaten verschwindet ein ganzer Vertrag samt monatlicher Abbuchung. Wer sonst aus Frust aufgibt oder wieder neue Ratenkäufe abschließt, fährt mit einem durchgehaltenen Schneeball-Plan in der Praxis besser als mit einer abgebrochenen Lawine.</li>
</ul>

<h2 id="grenzen">Vertragliche Regeln und Grenzen der Modellrechnung</h2>
<p>Bevor du Sondertilgungen überweist, prüfe immer die tatsächlichen Vertragsbedingungen:</p>
<ul>
<li><strong>Vorzeitige Rückzahlung bei Verbraucherkrediten:</strong> In Deutschland darfst du ein Allgemein-Verbraucherdarlehen nach <strong>§&nbsp;500&nbsp;Abs.&nbsp;2&nbsp;BGB</strong> grundsätzlich jederzeit ganz oder teilweise vorzeitig zurückzahlen.</li>
<li><strong>Vorfälligkeitsentschädigung beachten:</strong> Nach <strong>§&nbsp;502&nbsp;BGB</strong> darf die Bank bei festverzinslichen Verbraucherdarlehen dafür höchstens <strong>1&nbsp;%</strong> des vorzeitig zurückgezahlten Betrags verlangen – und höchstens <strong>0,5&nbsp;%</strong>, wenn die Restlaufzeit höchstens ein Jahr beträgt. Bei Dispokrediten, variabel verzinsten Krediten und vielen Kreditkarten fällt in der Regel keine Vorfälligkeitsentschädigung an.</li>
<li><strong>Modellgrenzen:</strong> Unsere Beispielrechnung nutzt feste Nominalzinssätze auf Monatsbasis und berücksichtigt keine Bearbeitungs-, Mahn- oder Restschuldversicherungsgebühren und keine Zinsänderungen.</li>
<li><strong>Parallel weiter sparen?</strong> Ohne kleinen Start-Notgroschen (z.&nbsp;B. 500 bis 1.000&nbsp;€) führt die nächste unerwartete Rechnung leicht direkt zurück in den Dispo. Mehr dazu im <a href="/ratgeber/notgroschen-berechnen/">Ratgeber zum Notgroschen</a>.</li>
</ul>

<div class="rg-warn" id="schuldnerberatung">
<h3>Wichtig: Wenn das Geld nicht für alle Mindestraten reicht</h3>
<p>Wenn dein verfügbares Einkommen nach Miete, Energie und Lebensmitteln <strong>nicht einmal die Summe der Mindestraten deckt</strong>, oder wenn bereits Mahnungen, Kontopfändungen, Miet- oder Stromschulden drohen, helfen weder Schneeball noch Lawine allein. Das ist kein Grund zum Abwarten – je früher du handelst, desto mehr Spielraum bleibt.</p>
<ul>
<li><strong>Vorrang für Existenzsicherung:</strong> Miete, Strom/Heizung und Grundbedarf haben im akuten Engpass oberste Priorität, um Wohnungsverlust oder Energiesperren zu verhindern.</li>
<li><strong>Kostenlose, anerkannte Schuldnerberatung nutzen:</strong> Seriöse und kostenfreie Hilfe bieten kommunale Stellen, Wohlfahrtsverbände (z.&nbsp;B. Caritas, Diakonie, AWO, DRK) sowie viele Verbraucherzentralen. Staatlich anerkannte Stellen nach <strong>§&nbsp;305&nbsp;InsO</strong> dürfen auch außergerichtliche Einigungsversuche mit Gläubigern begleiten.</li>
<li><strong>Offizielle Beratungsstellensuche:</strong> Über <a href="https://www.meine-schulden.de/" target="_blank" rel="noopener noreferrer">meine-schulden.de</a> (Arbeitsgemeinschaft Schuldnerberatung der Verbände), die <a href="https://www.bag-sb.de/" target="_blank" rel="noopener noreferrer">Bundesarbeitsgemeinschaft Schuldnerberatung (BAG-SB)</a> oder deine lokale <a href="https://www.verbraucherzentrale.de/wissen/geld-versicherungen/kredit-schulden-insolvenz" target="_blank" rel="noopener noreferrer">Verbraucherzentrale</a> findest du anerkannte Stellen in deiner Nähe.</li>
<li><strong>Vorsicht bei kostenpflichtigen „Soforthilfe“-Angeboten:</strong> Kommerzielle Vermittler werben oft mit schnellen Terminen, verlangen aber hohe Gebühren und verschärfen die Lage häufig.</li>
</ul>
</div>

<h2 id="schritt">Dein konkreter nächster Schritt</h2>
<ol>
<li>Schreibe alle offenen Schulden auf ein Blatt: Gläubiger, aktuelle Restschuld, effektiver Jahreszins, monatliche Mindestrate und ob Sondertilgungen kostenfrei möglich sind.</li>
<li>Prüfe dein realistisches monatliches Gesamtbudget nach notwendigen Lebenshaltungskosten. Reicht es nicht für alle Mindestraten, kontaktiere direkt eine anerkannte kostenlose Schuldnerberatung.</li>
<li>Reicht das Budget mit Überschuss: Wähle bewusst Lawine (maximal zinsgünstig) oder Schneeball (schneller erster Abschluss), richte Daueraufträge für alle Mindestraten ein und überweise die Sondertilgung konsequent an deine gewählte Fokusschuld.</li>
</ol>

<div class="rg-tool">
<h3>Deine eigenen Schulden vergleichen (optional)</h3>
<p>Im kostenlosen Rechner sind genau die drei Beispielschulden von oben voreingestellt. Du kannst sie direkt durch deine eigenen Zahlen ersetzen – ohne Anmeldung, alle Berechnungen bleiben in deinem Browser.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/rechner/schneeball-lawine-rechner/">Zum Schneeball- &amp; Lawine-Rechner</a>
<a class="btn" href="/rechner/schuldenfrei-rechner/">Einzelnen Kredit berechnen</a>
</div>
</div>
""",
        faq=[
            ('Welche Methode ist objektiv besser – Schneeball oder Lawine?', 'Rechnerisch spart die Lawine fast immer am meisten Zinsen, weil sie zuerst den höchsten Zinssatz reduziert. Wenn die Zinsdifferenz klein ist und ein früher Meilenstein dir hilft durchzuhalten, kann der Schneeball praktisch sinnvoller sein. Der größte Hebel bleibt die Höhe der monatlichen Sondertilgung.'),
            ('Was passiert, wenn die kleinste Schuld gleichzeitig den höchsten Zins hat?', 'Dann führen Schneeball und Lawine in derselben Reihenfolge zum exakt selben Ergebnis – du bekommst den schnellen Erfolg und die maximale Zinsersparnis gleichzeitig.'),
            ('Darf ich einen Ratenkredit einfach schneller abbezahlen?', 'Bei Verbraucherdarlehen in Deutschland erlaubt § 500 Abs. 2 BGB grundsätzlich eine vorzeitige Rückzahlung. Je nach Vertrag darf die Bank nach § 502 BGB eine begrenzte Vorfälligkeitsentschädigung von höchstens 1 % (bei unter einem Jahr Restlaufzeit höchstens 0,5 %) verlangen. Prüfe vorab deine Vertragsunterlagen.'),
            ('Wann sollte ich eine Schuldnerberatung kontaktieren?', 'Sobald du Mindestraten nicht mehr zuverlässig zahlen kannst, neue Kredite für alte Raten nutzt, dauerhaft im Dispo feststeckst oder Miet- und Energieschulden drohen. Nutze zuerst kostenfreie, staatlich anerkannte Beratungsstellen.'),
        ],
        sources=[
            ('Verbraucherzentrale', 'Kredit, Schulden und Insolvenz – Informationen und Beratungshinweise', 'https://www.verbraucherzentrale.de/wissen/geld-versicherungen/kredit-schulden-insolvenz'),
            ('Arbeitsgemeinschaft Schuldnerberatung der Verbände', 'meine-schulden.de – Informationsportal und Suche gemeinnütziger Schuldnerberatungen', 'https://www.meine-schulden.de/'),
            ('Bundesarbeitsgemeinschaft Schuldnerberatung (BAG-SB)', 'Fachverband der sozialen Schuldnerberatung in Deutschland', 'https://www.bag-sb.de/'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 500 BGB (Vorzeitige Rückzahlung) & § 502 BGB (Vorfälligkeitsentschädigung)', 'https://www.gesetze-im-internet.de/bgb/__502.html'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 305 InsO – Geeignete Stellen für Schuldner- und Verbraucherinsolvenzberatung', 'https://www.gesetze-im-internet.de/inso/__305.html'),
            ('Statistisches Bundesamt (Destatis)', 'Vermögen, Schulden und Überschuldungsstatistik', 'https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Einkommen-Konsum-Lebensbedingungen/Vermoegen-Schulden/_inhalt.html'),
        ],
        related=[
            ('/rechner/schneeball-lawine-rechner/', 'Schneeball- oder Lawine-Rechner', 'Bis zu vier Schulden direkt vergleichen'),
            ('/rechner/schuldenfrei-rechner/', 'Schuldenfrei-Rechner', 'Laufzeit und Zinsersparnis für einen einzelnen Kredit'),
            ('/ratgeber/notgroschen-berechnen/', 'Notgroschen berechnen', 'Warum ein kleiner Startpuffer neue Schulden verhindert'),
            ('/ratgeber/', 'Alle Finanz-Ratgeber', 'Finanzgrundlagen, Fixkosten und Vergleiche'),
        ],
    ),
    dict(
        slug='inflation-und-kaufkraft',
        title='Inflation und Kaufkraft: Preisniveau, Inflationsrate und Warenkorb erklärt',
        h1='Inflation und Kaufkraft: Was Preisniveau, Inflationsrate und dein Warenkorb bedeuten',
        desc='Unterschied zwischen Preisniveau, Inflationsrate und persönlichem Warenkorb. Beispiel mit 100 € bei 3 % Inflation, amtliche Eurostat-Daten und Grenzen.',
        short='Inflation und Kaufkraft verstehen',
        teaser='Preisniveau vs. Inflationsrate, 100-€-Rechenbeispiel bei 3 % und amtliche Daten',
        reading_time='7 Min.',
        tldr=(
            '<p><strong>Kurzantwort:</strong> <strong>Inflation</strong> bezeichnet einen anhaltenden Anstieg des '
            'allgemeinen <strong>Preisniveaus</strong>. Die <strong>Inflationsrate</strong> misst, um wie viel Prozent '
            'dieses Preisniveau im Vergleich zum Vorjahr gestiegen ist. Steigen die Preise, sinkt die '
            '<strong>Kaufkraft</strong> jedes Euros: Für denselben Geldbetrag bekommst du weniger Waren und '
            'Dienstleistungen – auch wenn der Kontostand auf dem Papier unverändert bleibt.</p>'
            '<p><strong>Rechenbeispiel (hypothetische Annahme, keine Prognose):</strong> Bei konstanten '
            '<strong>3&nbsp;% Inflation pro Jahr</strong> entspricht ein Einkauf von <strong>100&nbsp;€</strong> nach '
            'einem Jahr <strong>103,00&nbsp;€</strong> und nach zehn Jahren <strong>134,39&nbsp;€</strong>. Umgekehrt '
            'haben 100&nbsp;€ ohne Zinsen nach einem Jahr noch eine Kaufkraft von <strong>97,09&nbsp;€</strong> und '
            'nach zehn Jahren von <strong>74,41&nbsp;€</strong>.</p>'
        ),
        toc=[
            ('begriffe', 'Preisniveau, Inflationsrate und persönlicher Warenkorb – der Unterschied'),
            ('beispiel', 'Hypothetisches Rechenbeispiel: 100 € bei 3 % Inflation pro Jahr'),
            ('amtlich', 'Amtliche Daten im Vergleich: Entwicklung in Deutschland 2015–2025'),
            ('grenzen', 'Grenzen der Inflationsmessung und was das für deinen Alltag bedeutet'),
            ('schritt', 'Dein konkreter nächster Schritt'),
            ('faq', 'Häufige Fragen zu Inflation und Kaufkraft'),
        ],
        body="""
<h2 id="begriffe">Preisniveau, Inflationsrate und persönlicher Warenkorb – der Unterschied</h2>
<p>Im Alltag werden diese drei Begriffe oft vermischt. Wer sie sauber trennt, versteht sofort, warum sich der Wocheneinkauf teurer anfühlen kann, obwohl die gemeldete Inflationsrate wieder gesunken ist.</p>

<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Begriff</th><th>Was er misst</th><th>Beispiel zur Einordnung</th></tr></thead>
<tbody>
<tr><td><strong>Preisniveau (Preisindex)</strong></td><td>Den durchschnittlichen Stand der Verbraucherpreise im Vergleich zu einem festgelegten Basisjahr (Index = 100).</td><td>Steht ein Index bei <strong>131,9</strong> (Basis 2015 = 100), liegt das allgemeine Preisniveau 31,9&nbsp;% über dem Stand von 2015.</td></tr>
<tr><td><strong>Inflationsrate</strong></td><td>Die prozentuale <em>Veränderung</em> des Preisniveaus gegenüber dem Vorjahr bzw. Vorjahresmonat.</td><td>Sinkt die Inflationsrate von 8,7&nbsp;% auf 2,2&nbsp;%, fallen die Preise <strong>nicht</strong> – sie steigen nur langsamer auf dem bereits höheren Niveau weiter.</td></tr>
<tr><td><strong>Persönlicher Warenkorb</strong></td><td>Deine individuelle Aufteilung der Ausgaben auf Wohnen, Lebensmittel, Energie, Mobilität und Freizeit.</td><td>Der amtliche Warenkorb von Destatis umfasst rund 700 Güterarten im Bundesdurchschnitt. Wer überdurchschnittlich viel für Miete oder Lebensmittel ausgibt, spürt eine andere persönliche Teuerung.</td></tr>
</tbody>
</table></div>

<p>Die Europäische Zentralbank (EZB) und die Deutsche Bundesbank streben im Euroraum mittelfristig eine Inflationsrate von <strong>2&nbsp;% pro Jahr</strong> als Ziel für Preisstabilität an. Selbst bei erreichter Preisstabilität verliert unverzinstes Bargeld oder Girokontogeld über lange Zeiträume langsam an Kaufkraft.</p>

<h2 id="beispiel">Hypothetisches Rechenbeispiel: 100&nbsp;€ bei 3&nbsp;% Inflation pro Jahr</h2>
<p>Um die Mechanik hinter Kaufkraftverlusten nachvollziehbar zu machen, rechnen wir mit einer <strong>rein hypothetischen Beispielannahme</strong>: <strong>100&nbsp;€</strong> Ausgangsbetrag und konstante <strong>3&nbsp;% Inflation pro Jahr</strong> (ohne Zinsen auf dem Konto). Diese Annahme ist <strong>keine Prognose</strong> für die künftige Preisentwicklung.</p>

<div class="rg-box">
<span class="rg-tag">Beispielannahme (Modellrechnung · keine Prognose)</span>
<h3>100&nbsp;€ bei hypothetisch konstanten 3&nbsp;% Inflation pro Jahr</h3>
<p>Die beiden Formeln lauten für <em>n</em> Jahre bei 3&nbsp;% (Faktor 1,03 pro Jahr):</p>
<ul>
<li><strong>Benötigter Betrag für denselben Warenkorb:</strong> <code>100&nbsp;€ × 1,03<sup>n</sup></code></li>
<li><strong>Verbleibende Kaufkraft von 100&nbsp;€:</strong> <code>100&nbsp;€ ÷ 1,03<sup>n</sup></code></li>
</ul>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Zeitraum</th><th class="num">Preisfaktor (1,03<sup>n</sup>)</th><th class="num">Gleicher Einkauf kostet</th><th class="num">Kaufkraft von 100&nbsp;€</th><th class="num">Kaufkraftverlust</th></tr></thead>
<tbody>
<tr><td>Heute (Jahr 0)</td><td class="num">1,0000</td><td class="num">100,00&nbsp;€</td><td class="num">100,00&nbsp;€</td><td class="num">0,00&nbsp;%</td></tr>
<tr><td>Nach 1 Jahr</td><td class="num">1,0300</td><td class="num">103,00&nbsp;€</td><td class="num">97,09&nbsp;€</td><td class="num">−2,91&nbsp;%</td></tr>
<tr><td>Nach 5 Jahren</td><td class="num">1,1593</td><td class="num">115,93&nbsp;€</td><td class="num">86,26&nbsp;€</td><td class="num">−13,74&nbsp;%</td></tr>
<tr><td>Nach 10 Jahren</td><td class="num">1,3439</td><td class="num">134,39&nbsp;€</td><td class="num">74,41&nbsp;€</td><td class="num">−25,59&nbsp;%</td></tr>
<tr><td>Nach 20 Jahren</td><td class="num">1,8061</td><td class="num">180,61&nbsp;€</td><td class="num">55,37&nbsp;€</td><td class="num">−44,63&nbsp;%</td></tr>
</tbody>
</table></div>
</div>

<p><strong>Zwei häufige Rechenfehler vermeiden:</strong></p>
<ol>
<li><strong>Nach 1 Jahr sind 100&nbsp;€ nicht 97,00&nbsp;€ wert, sondern 97,09&nbsp;€:</strong> Weil die Preise um 3&nbsp;% auf 103&nbsp;€ steigen, kauft man mit 100&nbsp;€ genau den Anteil <code>100 ÷ 103 ≈ 97,09&nbsp;%</code> des ursprünglichen Warenkorbs.</li>
<li><strong>Über 10 Jahre addieren sich 3&nbsp;% nicht einfach auf 30&nbsp;%:</strong> Da jede neue Preissteigerung auf dem bereits erhöhten Vorjahresniveau aufsetzt (Zinseszinseffekt), steigt das Preisniveau auf <code>1,03<sup>10</sup> ≈ 1,3439</code> (+34,39&nbsp;%). Die Kaufkraft von 100&nbsp;€ sinkt entsprechend auf 74,41&nbsp;€ (und bei 20&nbsp;Jahren fast auf die Hälfte: 55,37&nbsp;€).</li>
</ol>

<h2 id="amtlich">Amtliche Daten im Vergleich: Entwicklung in Deutschland 2015–2025</h2>
<p>In der Realität verläuft Inflation nie gleichmäßig mit festen 3&nbsp;% pro Jahr, sondern schwankt stark je nach Energiepreisen, Lieferketten, Lohnentwicklung und Konjunktur. Die folgende Tabelle trennt die <strong>amtlichen Vergangenheitsdaten</strong> sauber von der Modellrechnung oben.</p>

<div class="rg-box">
<span class="rg-tag official">Amtliche Statistik (Vergangenheitsdaten)</span>
<h3>Eurostat HVPI für Deutschland (Jahresdurchschnitt, Basis 2015 = 100)</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Jahr</th><th class="num">Preisindex (HVPI)</th><th class="num">Veränderung zum Vorjahr</th><th>Einordnung</th></tr></thead>
<tbody>
<tr><td>2015</td><td class="num">100,0</td><td class="num">–</td><td>Basisjahr des Eurostat-HVPI</td></tr>
<tr><td>2020</td><td class="num">105,8</td><td class="num">+0,3&nbsp;%</td><td>Sehr geringe Teuerung (u.&nbsp;a. temporäre MwSt.-Senkung)</td></tr>
<tr><td>2021</td><td class="num">109,2</td><td class="num">+3,2&nbsp;%</td><td>Anziehende Preise nach Corona-Jahr</td></tr>
<tr><td>2022</td><td class="num">118,7</td><td class="num">+8,7&nbsp;%</td><td>Starker Preissprung bei Energie und Lebensmitteln</td></tr>
<tr><td>2023</td><td class="num">125,9</td><td class="num">+6,1&nbsp;%</td><td>Weiter deutlicher Anstieg des Preisniveaus</td></tr>
<tr><td>2024</td><td class="num">129,0</td><td class="num">+2,5&nbsp;%</td><td>Inflationsrate flacht ab, Preisniveau steigt weiter</td></tr>
<tr><td>2025</td><td class="num">131,9</td><td class="num">+2,2&nbsp;%</td><td>Nahe am EZB-Ziel, aber auf hohem Ausgangsniveau</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>2015 → 2025 (10 Jahre)</span><b>+31,9&nbsp;%</b><small>Ø 2,8&nbsp;% pro Jahr · 100&nbsp;€ von 2015 ≈ 75,82&nbsp;€ Kaufkraft 2025</small></div>
<div><span>2020 → 2025 (5 Jahre)</span><b class="neg">+24,7&nbsp;%</b><small>Ø 4,5&nbsp;% pro Jahr · 100&nbsp;€ von 2020 ≈ 80,21&nbsp;€ Kaufkraft 2025</small></div>
</div>
<p class="note" style="margin:8px 0 0">Quelle: Eurostat, Harmonisierter Verbraucherpreisindex (<code>prc_hicp_aind</code>, Jahresdurchschnitt, Deutschland, Basis 2015 = 100), Datenstand im Repo: 07.12.2026. Der nationale Verbraucherpreisindex (VPI) des Statistischen Bundesamts (Destatis, Basis 2020 = 100) nutzt ein leicht abweichendes Wägungsschema; Richtung und Größenordnung stimmen überein.</p>
</div>

<p>Die Tabelle macht den Unterschied zwischen <strong>Inflationsrate</strong> und <strong>Preisniveau</strong> greifbar: 2024 und 2025 lagen die Jahresraten mit +2,5&nbsp;% und +2,2&nbsp;% deutlich unter dem Spitzenjahr 2022 (+8,7&nbsp;%). Trotzdem kostete ein durchschnittlicher Warenkorb 2025 rund <strong>24,7&nbsp;% mehr</strong> als 2020, weil die Preissprünge der Vorjahre im Preisniveau erhalten blieben.</p>

<h2 id="grenzen">Grenzen der Inflationsmessung und was das für deinen Alltag bedeutet</h2>
<ul>
<li><strong>Durchschnitt statt Einzelfall:</strong> Ein amtlicher Index bildet den statistischen Durchschnitt aller privaten Haushalte ab. Ein Mieter mit neuem Mietvertrag und hohem Lebensmittelanteil hat eine andere persönliche Teuerung als ein Haushalt im abbezahlten Eigenheim.</li>
<li><strong>Gefühlte Inflation:</strong> Preissteigerungen bei häufig gekauften Gütern (Supermarkt, Tankstelle, Café) fallen im Alltag stärker auf als stabile oder fallende Preise bei selten gekauften Geräten (z.&nbsp;B. Elektronik).</li>
<li><strong>Qualitätsbereinigung und Wägungsschema:</strong> Statistische Ämter passen den Warenkorb regelmäßig an veränderte Konsumgewohnheiten an und rechnen technische Verbesserungen (etwa bei Computern oder Fahrzeugen) anteilig heraus. Das ist methodisch sinnvoll, erklärt aber zusätzliche Abweichungen vom persönlichen Bauchgefühl.</li>
<li><strong>Realzins statt nur Nominalzins betrachten:</strong> Bekommst du auf ein Sparkonto 2&nbsp;% Zinsen bei 3&nbsp;% Inflation, wächst der Euro-Betrag nominal, während die reale Kaufkraft leicht sinkt (vor Steuern). Umgekehrt rechtfertigt Inflation keine riskanten Geldanlagen für Geld, das du kurzfristig brauchst: Der <a href="/ratgeber/notgroschen-berechnen/">Notgroschen</a> braucht Sicherheit und Verfügbarkeit, nicht maximale Rendite.</li>
<li><strong>Vergangenheit ist keine Garantie für die Zukunft:</strong> Weder die 3-%-Modellrechnung noch die historischen Eurostat-Werte sagen voraus, wie hoch die Inflation in den kommenden Jahren tatsächlich ausfällt.</li>
</ul>

<h2 id="schritt">Dein konkreter nächster Schritt</h2>
<ol>
<li>Vergleiche deine drei größten monatlichen Ausgabenblöcke (meist Wohnen/Energie, Lebensmittel, Mobilität) mit dem Vorjahr, um deine eigene Preisentwicklung realistisch einzuschätzen – ergänzend hilft der kostenlose Persönliche Inflationsrechner von Destatis.</li>
<li>Trenne dein Geld sauber nach Zeithorizont: Kurzfristige Rücklagen (Notgroschen, geplante Ausgaben) bleiben sicher und täglich verfügbar; nur Geld, auf das du viele Jahre nicht angewiesen bist, sollte überhaupt gegen langfristigen Kaufkraftverlust geplant werden.</li>
<li>Prüfe regelmäßig fixe Verträge (Strom, Gas, Internet, Versicherungen), denn steigende Preise lassen sich oft teilweise durch einen Tarifcheck abfedern.</li>
</ol>

<div class="rg-tool">
<h3>Historische Kaufkraft selbst nachrechnen (optional)</h3>
<p>Im kostenlosen Inflations- und Kaufkraftrechner kannst du beliebige Beträge und Zeiträume für Deutschland, Österreich, den Euroraum, die USA und Großbritannien mit amtlichen Jahresdurchschnitten vergleichen – ohne Anmeldung.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/rechner/inflationsrechner/">Zum Inflations- &amp; Kaufkraftrechner</a>
<a class="btn" href="/ratgeber/notgroschen-berechnen/">Notgroschen richtig bemessen</a>
</div>
</div>
""",
        faq=[
            ('Warum sinken die Preise nicht wieder, wenn die Inflationsrate fällt?', 'Die Inflationsrate misst nur das Tempo des Preisanstiegs gegenüber dem Vorjahr. Eine Rate von +2 % bedeutet weiterhin steigende Preise – nur langsamer als bei +8 %. Sinkende Durchschnittspreise gibt es erst bei einer negativen Inflationsrate (Deflation).'),
            ('Was ist der Unterschied zwischen VPI (Destatis) und HVPI (Eurostat)?', 'Der Verbraucherpreisindex (VPI) von Destatis misst die Preisentwicklung nach deutschem Wägungsschema (Basis 2020 = 100). Der Harmonisierte Verbraucherpreisindex (HVPI) von Eurostat nutzt eine EU-weit einheitliche Methodik (Basis 2015 = 100), damit Länder direkt vergleichbar sind. Beide zeigen sehr ähnliche Verläufe.'),
            ('Warum fühlt sich meine persönliche Inflation höher an als die offizielle Rate?', 'Weil der amtliche Warenkorb ein Durchschnitt aller Haushalte ist. Wenn Wohnen, Energie oder Lebensmittel einen großen Anteil deines Budgets ausmachen und genau diese Gruppen überdurchschnittlich steigen, liegt deine persönliche Teuerung über dem Bundesdurchschnitt.'),
            ('Sollte ich wegen der Inflation keinen Notgroschen mehr auf dem Tagesgeld halten?', 'Nein. Der Notgroschen schützt dich vor teuren Dispo- oder Kreditkartenzinsen bei unerwarteten Ausgaben. Ein moderater Kaufkraftverlust auf dem Tagesgeldkonto ist dafür in der Regel das deutlich kleinere Risiko als Wertverluste bei risikoreichen Anlagen im falschen Moment.'),
        ],
        sources=[
            ('Statistisches Bundesamt (Destatis)', 'Verbraucherpreisindex und Inflationsrate in Deutschland', 'https://www.destatis.de/DE/Themen/Wirtschaft/Preise/Verbraucherpreisindex/_inhalt.html'),
            ('Statistisches Bundesamt (Destatis)', 'Persönlicher Inflationsrechner – eigener Warenkorb vs. Durchschnitt', 'https://www.destatis.de/DE/Service/Statistik-Visualisiert/persoenlicher-inflationsrechner-uebersicht.html'),
            ('Deutsche Bundesbank', 'Geldpolitik und Preisstabilität', 'https://www.bundesbank.de/de/aufgaben/geldpolitik'),
            ('Europäische Zentralbank (EZB)', 'Das Zwei-Prozent-Inflationsziel im Euroraum', 'https://www.ecb.europa.eu/mopo/strategy/pricestab/html/index.de.html'),
            ('Eurostat', 'Harmonisierter Verbraucherpreisindex (HVPI / HICP), Datensatz prc_hicp_aind', 'https://ec.europa.eu/eurostat/web/hicp'),
        ],
        related=[
            ('/rechner/inflationsrechner/', 'Inflations- &amp; Kaufkraftrechner', 'Amtliche Daten für DE, AT, Euroraum, US und UK'),
            ('/ratgeber/notgroschen-berechnen/', 'Notgroschen berechnen', 'Wie viel Reserve flüssig bleiben sollte'),
            ('/ratgeber/schulden-abbauen-schneeball-lawine/', 'Schulden abbauen: Schneeball vs. Lawine', 'Zwei Tilgungsstrategien im Zahlenvergleich'),
            ('/ratgeber/', 'Alle Finanz-Ratgeber', 'Finanzgrundlagen, Fixkosten und Vergleiche'),
        ],
    ),
    dict(
        slug='etf-sparplan-verstehen',
        stand_iso='2026-12-11',
        stand_de='11. Dezember 2026',
        title='ETF-Sparplan verstehen: Wie Sparplan, Kosten und Zinseszins wirken',
        h1='ETF-Sparplan verstehen: So funktionieren Kosten, Zinseszins und Risiken',
        desc='ETF-Sparplan einfach erklärt: Unterschied zwischen Index, ETF und Sparplan, Rechenbeispiel mit 200 € pro Monat, Kostenvergleich (0,20 % vs. 1,50 %), Steuern und Risiken.',
        short='ETF-Sparplan verstehen',
        teaser='Wie Sparplan, laufende Kosten (TER) und Zinseszins wirken – inkl. 200-€-Beispiel und Risiken',
        reading_time='7 Min.',
        tldr=(
            '<p><strong>Kurzantwort:</strong> Ein <strong>ETF-Sparplan</strong> kauft regelmäßig – meist monatlich – '
            'automatisch Anteile an einem börsengehandelten Indexfonds (<em>Exchange Traded Fund</em>). Statt auf '
            'einzelne Aktien zu wetten, bildet ein breit gestreuter ETF einen ganzen Marktindex nach. Entscheidend '
            'für den langfristigen Vermögensaufbau sind <strong>Zeit, breite Streuung, niedrige laufende Kosten</strong> '
            'und die Bereitschaft, Kursschwankungen über viele Jahre auszuhalten.</p>'
            '<p><strong>Rechenbeispiel (hypothetische Modellrechnung, keine Renditezusage):</strong> Wer '
            '<strong>200&nbsp;€ pro Monat</strong> über <strong>20&nbsp;Jahre</strong> spart, zahlt insgesamt '
            '<strong>48.000&nbsp;€</strong> selbst ein. Bei hypothetisch <strong>5&nbsp;% Jahresrendite</strong> '
            'nach Kosten (vor Steuern) ergibt sich rechnerisch ein Endwert von <strong>81.160,90&nbsp;€</strong> '
            '(33.160,90&nbsp;€ Zinseszins-Anteil). Allein 1,30&nbsp;Prozentpunkte höhere laufende Kosten '
            '(1,50&nbsp;% statt 0,20&nbsp;%) kosten im 20-Jahres-Beispiel <strong>11.852,35&nbsp;€</strong> Endvermögen.</p>'
        ),
        toc=[
            ('begriffe', 'Index, ETF und Sparplan – sauber getrennt'),
            ('beispiel', 'Rechenbeispiel: 200 € im Monat über 5 bis 30 Jahre'),
            ('kosten', 'Warum niedrige Kosten (TER) über Jahrzehnte tausende Euro ausmachen'),
            ('steuern', 'Steuern in Deutschland: Teilfreistellung, Freibetrag und Vorabpauschale'),
            ('risiken', 'Risiken und klare Grenzen eines ETF-Sparplans'),
            ('schritt', 'Dein konkreter nächster Schritt'),
            ('faq', 'Häufige Fragen zum ETF-Sparplan'),
        ],
        body="""
<h2 id="begriffe">Index, ETF und Sparplan – sauber getrennt</h2>
<p>In Gesprächen über Geldanlage werden oft drei verschiedene Bausteine in einen Topf geworfen. Wer sie unterscheidet, versteht sofort, was beim eigenen Depot passiert:</p>

<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Begriff</th><th>Bedeutung</th><th>Praxis-Hinweis</th></tr></thead>
<tbody>
<tr><td><strong>Index</strong></td><td>Ein Regelwerk bzw. Messwert, der die Wertentwicklung einer bestimmten Gruppe von Wertpapieren abbildet (z.&nbsp;B. weltweite große und mittlere Unternehmen).</td><td>Einen Index selbst kann man nicht direkt kaufen – man braucht ein Finanzprodukt, das ihn nachbildet.</td></tr>
<tr><td><strong>ETF (Exchange Traded Fund)</strong></td><td>Ein börsengehandelter Fonds, der in der Regel passiv einen Index nachbildet. In Deutschland gelten regulierte Fondsanteile als <strong>Sondervermögen</strong>.</td><td>Sondervermögen ist im Insolvenzfall der Fondsgesellschaft oder Depotbank rechtlich getrennt – schützt aber <em>nicht</em> vor Kursverlusten an der Börse.</td></tr>
<tr><td><strong>Sparplan</strong></td><td>Ein automatischer Kaufauftrag bei deiner Depotbank (z.&nbsp;B. jeden Monat 100&nbsp;€ oder 200&nbsp;€), oft auch für Bruchstücke eines ETF-Anteils.</td><td>Erleichtert regelmäßiges Investieren unabhängig von kurzfristigen Nachrichten und lässt sich jederzeit pausieren oder anpassen.</td></tr>
</tbody>
</table></div>

<p><strong>Wichtiger Unterschied zur Ausschüttung:</strong> <em>Thesaurierende</em> ETFs legen Dividenden und Zinsen automatisch im Fonds wieder an; <em>ausschüttende</em> ETFs zahlen sie regelmäßig auf das Verrechnungskonto aus. Für den reinen Zinseszinseffekt zählt, ob Erträge investiert bleiben.</p>

<h2 id="beispiel">Rechenbeispiel: 200&nbsp;€ im Monat über 5 bis 30&nbsp;Jahre</h2>
<p>Die folgende Modellrechnung nutzt exakt dieselbe monatliche Verzinsungsformel wie der <a href="/rechner/sparplan-rechner/">Sparplan-Rechner</a> (<code>Monatsfaktor = (1 + Jahresrendite)<sup>1/12</sup> − 1</code>) bei <strong>200&nbsp;€ Monatsrate</strong>, <strong>0&nbsp;€ Startbetrag</strong> und einer <strong>rein hypothetischen Jahresrendite von 5&nbsp;%</strong> nach Kosten, vor Steuern und ohne Inflation.</p>

<div class="rg-box">
<span class="rg-tag">Modellrechnung (hypothetisch · keine Prognose)</span>
<h3>200&nbsp;€ pro Monat bei konstant 5&nbsp;% p.&nbsp;a. (vor Steuern)</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Laufzeit</th><th class="num">Selbst eingezahlt</th><th class="num">Rechnerischer Endwert</th><th class="num">Zinseszins-Anteil</th><th class="num">Anteil am Endwert</th></tr></thead>
<tbody>
<tr><td>5 Jahre</td><td class="num">12.000,00&nbsp;€</td><td class="num">13.562,75&nbsp;€</td><td class="num">1.562,75&nbsp;€</td><td class="num">11,5&nbsp;%</td></tr>
<tr><td>10 Jahre</td><td class="num">24.000,00&nbsp;€</td><td class="num">30.872,63&nbsp;€</td><td class="num">6.872,63&nbsp;€</td><td class="num">22,3&nbsp;%</td></tr>
<tr><td>15 Jahre</td><td class="num">36.000,00&nbsp;€</td><td class="num">52.964,92&nbsp;€</td><td class="num">16.964,92&nbsp;€</td><td class="num">32,0&nbsp;%</td></tr>
<tr><td>20 Jahre</td><td class="num">48.000,00&nbsp;€</td><td class="num">81.160,90&nbsp;€</td><td class="num">33.160,90&nbsp;€</td><td class="num">40,9&nbsp;%</td></tr>
<tr><td>30 Jahre</td><td class="num">72.000,00&nbsp;€</td><td class="num">163.075,18&nbsp;€</td><td class="num">91.075,18&nbsp;€</td><td class="num">55,8&nbsp;%</td></tr>
</tbody>
</table></div>
<p class="note" style="margin:8px 0 0">Zum Vergleich bei 20&nbsp;Jahren und 48.000&nbsp;€ eigener Einzahlung: Bei <strong>3&nbsp;% p.&nbsp;a.</strong> beträgt der rechnerische Endwert <strong>65.370,89&nbsp;€</strong>, bei <strong>5&nbsp;% p.&nbsp;a.</strong> genau <strong>81.160,90&nbsp;€</strong> und bei <strong>7&nbsp;% p.&nbsp;a.</strong> genau <strong>101.507,28&nbsp;€</strong>. Echte Börsenrenditen schwanken Jahr für Jahr stark, inklusive möglicher mehrjähriger Verlustphasen.</p>
</div>

<p><strong>Was die Tabelle zeigt:</strong> In den ersten fünf Jahren stammt fast das gesamte Vermögen aus deinen eigenen Einzahlungen (über 88&nbsp;%). Erst ab 15 bis 30&nbsp;Jahren übernimmt der Zinseszinseffekt einen großen Teil des Wachstums – vorausgesetzt, das Kapital bleibt langfristig investiert.</p>

<h2 id="kosten">Warum niedrige Kosten (TER) über Jahrzehnte tausende Euro ausmachen</h2>
<p>Die künftige Börsenrendite kennt niemand. Die laufenden Produktkosten stehen dagegen vorher fest – etwa als laufende Gesamtkostenquote (<em>TER</em>, Total Expense Ratio) sowie mögliche Kauf- und Depotgebühren. Jeder Prozentpunkt an Kosten geht direkt von deiner Nettorendite ab und schmälert damit auch den künftigen Zinseszins.</p>

<div class="rg-box">
<span class="rg-tag">Rechenbeispiel: Kostenwirkung über 20 Jahre</span>
<h3>200&nbsp;€ im Monat bei hypothetisch 6,0&nbsp;% Bruttorendite pro Jahr</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Kosten-Szenario</th><th class="num">Nettorendite p.&nbsp;a.</th><th class="num">Eingezahlt</th><th class="num">Endwert nach 20 J.</th></tr></thead>
<tbody>
<tr><td>Günstiger Index-ETF (0,20&nbsp;% p.&nbsp;a. laufende Kosten)</td><td class="num">5,80&nbsp;%</td><td class="num">48.000,00&nbsp;€</td><td class="num"><strong>88.684,31&nbsp;€</strong></td></tr>
<tr><td>Teurer Fonds / Tarif (1,50&nbsp;% p.&nbsp;a. laufende Kosten)</td><td class="num">4,50&nbsp;%</td><td class="num">48.000,00&nbsp;€</td><td class="num">76.831,96&nbsp;€</td></tr>
<tr class="sum"><th>Differenz allein durch laufende Kosten</th><td class="num">−1,30&nbsp;%-Punkte</td><td class="num">identisch</td><td class="num">−11.852,35&nbsp;€</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>Selbst eingezahlt (20 J.)</span><b>48.000&nbsp;€</b><small>240 Monate × 200&nbsp;€</small></div>
<div><span>Kosten-Differenz nach 20 J.</span><b class="neg">11.852,35&nbsp;€</b><small>bei identischer Bruttorendite</small></div>
<div><span>Entspricht Sparraten</span><b>~59 Monate</b><small>fast fünf Jahre eigener Sparleistung</small></div>
</div>
</div>

<p>Zusätzlich zur TER zählen auch Ordergebühren (Ausführungskosten je Sparrate), mögliche Depotführungsgebühren und die Handelskosten im Fonds (abzulesen an der tatsächlichen Abweichung zum Index, der <em>Tracking Difference</em>). Die BaFin und Verbraucherzentralen empfehlen deshalb, vor dem Kauf das gesetzliche Basisinformationsblatt (PRIIP-KID) sorgfältig zu prüfen.</p>

<h2 id="steuern">Steuern in Deutschland: Teilfreistellung, Freibetrag und Vorabpauschale</h2>
<p>Rechner zeigen meist Brutto-Modellwerte ohne Steuern. Für Privatanleger mit Wohnsitz in Deutschland greifen bei Aktien-ETFs im Wesentlichen drei gesetzliche Regeln:</p>
<ul>
<li><strong>Sparer-Pauschbetrag (§&nbsp;20&nbsp;Abs.&nbsp;9&nbsp;EStG):</strong> Kapitalerträge bleiben bis <strong>1.000&nbsp;€ pro Jahr</strong> (Alleinstehende) bzw. <strong>2.000&nbsp;€</strong> (zusammen veranlagte Ehe-/Lebenspartner) steuerfrei, sofern ein Freistellungsauftrag bei der Bank eingerichtet ist.</li>
<li><strong>Teilfreistellung für Aktienfonds (§&nbsp;20&nbsp;InvStG):</strong> Bei Fonds mit mindestens 51&nbsp;% Aktienquote bleiben <strong>30&nbsp;%</strong> der Erträge (Ausschüttungen, Veräußerungsgewinne und Vorabpauschale) steuerfrei. Auf die übrigen 70&nbsp;% fallen 25&nbsp;% Abgeltungsteuer zuzüglich 5,5&nbsp;% Solidaritätszuschlag (und ggf. Kirchensteuer) an – ohne Kirchensteuer also effektiv rund <strong>18,46&nbsp;%</strong> auf den Gewinn.</li>
<li><strong>Vorabpauschale (§&nbsp;18&nbsp;InvStG):</strong> Auch bei thesaurierenden ETFs kann am Jahresanfang für das Vorjahr eine kleine Steuer-Vorauszahlung anfallen, sofern der Fonds im Wert gestiegen ist und der amtliche Basiszins positiv war. Sie wird beim späteren Verkauf angerechnet, sodass Gewinne nicht doppelt besteuert werden.</li>
</ul>

<h2 id="risiken">Risiken und klare Grenzen eines ETF-Sparplans</h2>
<ul>
<li><strong>Kursschwankungen und Verlustjahre:</strong> Breite Aktienmärkte können zeitweise um 30&nbsp;% bis über 50&nbsp;% fallen und mehrere Jahre brauchen, um alte Höchststände wieder zu erreichen. Ein ETF-Sparplan eignet sich deshalb in der Regel nur für Geld mit langem Anlagehorizont (oft 10 bis 15&nbsp;Jahre oder mehr).</li>
<li><strong>Kein Ersatz für den Notgroschen:</strong> Geld, das du kurzfristig brauchst, gehört auf ein sicheres Tagesgeldkonto – sonst droht der Verkauf genau im Börsentief (siehe <a href="/ratgeber/notgroschen-berechnen/">Ratgeber Notgroschen berechnen</a>).</li>
<li><strong>Klumpen- und Themenrisiken:</strong> Nicht jeder ETF ist automatisch breit gestreut. Branchen-, Länder- oder Themen-ETFs schwanken deutlich stärker als weltweit breit aufgestellte Indizes; selbst Weltindizes enthalten oft ein hohes Gewicht einzelner großer Märkte (z.&nbsp;B. USA) oder Sektoren.</li>
<li><strong>Wechselkurs- und Inflationsrisiko:</strong> Internationale Aktien enthalten Währungsrisiken, und nominale Buchgewinne müssen langfristig erst die <a href="/ratgeber/inflation-und-kaufkraft/">Inflation</a> ausgleichen, um reale Kaufkraft zu steigern.</li>
<li><strong>Keine Garantie aus historischen Daten:</strong> Vergangene Marktrenditen lassen sich nicht sicher in die Zukunft fortschreiben.</li>
</ul>

<h2 id="schritt">Dein konkreter nächster Schritt</h2>
<ol>
<li>Sichere zuerst deine kurzfristige Liquidität (Notgroschen) und tilge hochverzinste Konsumschulden, bevor du regelmäßig an der Börse investierst.</li>
<li>Lege deinen Zeithorizont und eine durchhaltbare monatliche Rate fest – also Geld, das du auch in einem Börsenabschwung nicht abziehen musst.</li>
<li>Lies vor jeder Kaufentscheidung das Basisinformationsblatt (KID), prüfe Index-Abdeckung, laufende Kosten und Depotgebühren und richte den Freistellungsauftrag ein.</li>
</ol>

<div class="rg-tool">
<h3>Deine eigene Sparrate und Laufzeit durchrechnen (optional)</h3>
<p>Im kostenlosen Sparplan-Rechner kannst du beliebige Monatsraten, Startbeträge, Laufzeiten und Rendite-Varianten (z.&nbsp;B. 3&nbsp;%, 5&nbsp;% und 7&nbsp;%) direkt vergleichen – ohne Anmeldung, alle Zahlen bleiben in deinem Browser.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/rechner/sparplan-rechner/">Zum Sparplan-Rechner</a>
<a class="btn" href="/ratgeber/vier-prozent-regel-entnahmeplan/">Weiter: 4-%-Regel &amp; Entnahmeplan</a>
</div>
</div>
""",
        faq=[
            ('Ab welchem Betrag lohnt sich ein ETF-Sparplan?', 'Viele Direktbanken ermöglichen Sparpläne schon ab 1 € bis 25 € pro Monat. Wichtiger als ein hoher Startbetrag ist, dass die Rate dauerhaft zu deinem Budget passt und keine hohen prozentualen Ausführungsgebühren die kleine Rate auffressen.'),
            ('Sind meine ETF-Anteile bei einer Bankpleite geschützt?', 'Wertpapiere im Depot gehören dir als Eigentum bzw. gelten bei regulierten Investmentfonds als Sondervermögen. Bei einer Insolvenz der Depotbank fallen sie nicht in deren Insolvenzmasse und können auf ein anderes Depot übertragen werden. Vor Kursverlusten am Aktienmarkt schützt das aber nicht.'),
            ('Ist ein thesaurierender oder ausschüttender ETF besser?', 'Beide Varianten bilden denselben Index ab. Ein thesaurierender ETF legt Erträge automatisch wieder an und vereinfacht so den langfristigen Vermögensaufbau. Ein ausschüttender ETF zahlt regelmäßig Geld aufs Verrechnungskonto aus, was manche für den Überblick oder zum Ausnutzen des Sparer-Pauschbetrags bevorzugen.'),
            ('Welche Rendite darf ich realistisch annehmen?', 'Es gibt keine garantierte Rendite. Für Modellrechnungen empfiehlt sich immer eine Bandbreite – etwa ein vorsichtiges Szenario (3–4 % p. a.) neben einem mittleren (5–6 %) und einem optimistischeren Wert –, stets unter Berücksichtigung von Inflation, Kosten und Steuern.'),
        ],
        sources=[
            ('BaFin (Bundesanstalt für Finanzdienstleistungsaufsicht)', 'Wertpapiere – Grundlagen, Chancen und Risiken für Verbraucher', 'https://www.bafin.de/DE/verbraucherinnen-verbraucher/themen-finanzprodukte/geldanlage/wertpapiere/wertpapiere_node.html'),
            ('BaFin (Bundesanstalt für Finanzdienstleistungsaufsicht)', 'Geldanlage – Basisinformationen und Anlegerschutz', 'https://www.bafin.de/DE/verbraucherinnen-verbraucher/themen-finanzprodukte/geldanlage/geldanlage_node.html'),
            ('Verbraucherzentrale', 'Sparen und Anlegen – unabhängige Informationen zu ETFs und Geldanlage', 'https://www.verbraucherzentrale.de/wissen/geld-versicherungen/sparen-und-anlegen'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 18 InvStG – Vorabpauschale bei Investmentfonds', 'https://www.gesetze-im-internet.de/invstg_2018/__18.html'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 20 InvStG – Teilfreistellung für Aktienfonds (30 %)', 'https://www.gesetze-im-internet.de/invstg_2018/__20.html'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 20 EStG – Einkünfte aus Kapitalvermögen und Sparer-Pauschbetrag', 'https://www.gesetze-im-internet.de/estg/__20.html'),
        ],
        related=[
            ('/rechner/sparplan-rechner/', 'Sparplan-Rechner', 'Monatsrate, Laufzeit und Zinseszins direkt durchrechnen'),
            ('/ratgeber/vier-prozent-regel-entnahmeplan/', '4-%-Regel &amp; Entnahmeplan', 'Wie viel Vermögen für laufende Entnahmen nötig ist'),
            ('/ratgeber/notgroschen-berechnen/', 'Notgroschen berechnen', 'Warum die Rücklage vor dem ersten Sparplan kommt'),
            ('/ratgeber/inflation-und-kaufkraft/', 'Inflation und Kaufkraft verstehen', 'Warum Nominal- und Realrendite getrennt werden müssen'),
        ],
    ),
    dict(
        slug='vier-prozent-regel-entnahmeplan',
        stand_iso='2026-12-11',
        stand_de='11. Dezember 2026',
        title='4-Prozent-Regel & Entnahmeplan: Wie viel Vermögen reicht für die Entnahmephase?',
        h1='4-Prozent-Regel & Entnahmeplan: Was Faktor 25 wirklich leistet – und wo er endet',
        desc='4-Prozent-Regel nachgerechnet: Beispiel mit 1.500 € Monatslücke (= 450.000 € bei 4 % vs. 600.000 € bei 3 %), Renditereihenfolge-Risiko, Steuern in Deutschland und Grenzen.',
        short='4-%-Regel & Entnahmeplan',
        teaser='Faktor 25 vs. 3-%-Regel, 1.500-€-Rechenbeispiel, Renditereihenfolge-Risiko und Grenzen',
        reading_time='7 Min.',
        tldr=(
            '<p><strong>Kurzantwort:</strong> Die <strong>4-%-Regel</strong> ist eine historische Faustregel für die '
            'Entnahmephase: Du entnimmst im ersten Jahr <strong>4&nbsp;%</strong> deines Ausgangsdepots und passt den '
            'Euro-Betrag jedes weitere Jahr an die Inflation an. Umgekehrt entspricht das dem <strong>25-Fachen '
            'deiner jährlichen Finanzierungslücke</strong> (Ausgaben minus andere sichere Einnahmen wie Rente). '
            'Die Regel stammt aus US-Daten für 30&nbsp;Jahre – sie ist eine grobe Orientierung, <strong>keine Garantie</strong>.</p>'
            '<p><strong>Rechenbeispiel auf einen Blick:</strong> Bei <strong>2.500&nbsp;€ Monatsausgaben</strong> und '
            '<strong>1.000&nbsp;€ anderer Einnahmen</strong> (z.&nbsp;B. gesetzliche Rente) bleibt eine Lücke von '
            '<strong>1.500&nbsp;€ pro Monat</strong> (= <strong>18.000&nbsp;€ pro Jahr</strong>). Das ergibt '
            'rechnerisch <strong>450.000&nbsp;€</strong> bei 4&nbsp;%, <strong>514.286&nbsp;€</strong> bei 3,5&nbsp;% '
            'und <strong>600.000&nbsp;€</strong> bei vorsichtigen 3&nbsp;% (vor Steuern und Kosten).</p>'
        ),
        toc=[
            ('herkunft', 'Woher die 4-%-Regel kommt – und was sie genau aussagt'),
            ('beispiel', 'Rechenbeispiel: 1.500 € Monatslücke bei 4 %, 3,5 % und 3 %'),
            ('reihenfolge', 'Das Renditereihenfolge-Risiko (Sequence-of-Returns Risk) nachgerechnet'),
            ('deutschland', 'Grenzen in Deutschland: Steuern, Laufzeit, Inflation und Krankenversicherung'),
            ('flexibel', 'Praxis-Puffer: Wie sich Entnahmepläne robuster gestalten lassen'),
            ('schritt', 'Dein konkreter nächster Schritt'),
            ('faq', 'Häufige Fragen zur 4-%-Regel und zum Entnahmeplan'),
        ],
        body="""
<h2 id="herkunft">Woher die 4-%-Regel kommt – und was sie genau aussagt</h2>
<p>Die Regel geht auf historische Rückrechnungen aus den USA zurück (insbesondere William Bengen 1994 und die sogenannte Trinity-Studie 1998). Untersucht wurde, welche anfängliche Entnahmerate ein breit gemischtes Depot aus US-Aktien und US-Anleihen über einen Zeitraum von <strong>30&nbsp;Jahren</strong> in historischen Marktphasen durchgehalten hätte, ohne vorzeitig auf null zu fallen.</p>
<ul>
<li><strong>Entscheidendes Missverständnis vermeiden:</strong> Die Regel bedeutet <em>nicht</em>, jedes Jahr 4&nbsp;% vom aktuellen Depotwert zu entnehmen. Gemeint sind <strong>4&nbsp;% vom Startdepot im ersten Jahr</strong>, danach wird dieser Euro-Betrag jährlich um die Inflation erhöht – unabhängig davon, ob die Börse gerade gestiegen oder gefallen ist.</li>
<li><strong>Formel für die Zielgröße:</strong> <code>Zielvermögen = Jährliche Finanzierungslücke ÷ Entnahmerate</code>. Bei 4&nbsp;% teilst du durch <code>0,04</code> – das entspricht genau dem <strong>Faktor&nbsp;25</strong>.</li>
</ul>

<h2 id="beispiel">Rechenbeispiel: 1.500&nbsp;€ Monatslücke bei 4&nbsp;%, 3,5&nbsp;% und 3&nbsp;%</h2>
<p>Wichtig für eine realistische Planung: Dein Depot muss fast nie deine gesamten Lebenshaltungskosten allein tragen, sondern nur die <strong>Lücke nach sicheren laufenden Einnahmen</strong> (z.&nbsp;B. gesetzliche Rente, betriebliche Rente oder Mieteinnahmen). Alle Werte im Beispiel sind eine Modellrechnung vor Steuern und Kosten.</p>

<div class="rg-box">
<span class="rg-tag">Rechenbeispiel (Modellrechnung · vor Steuern &amp; Kosten)</span>
<h3>2.500&nbsp;€ Monatsausgaben minus 1.000&nbsp;€ Rente = 1.500&nbsp;€ Lücke / Monat (18.000&nbsp;€ / Jahr)</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Entnahmerate</th><th class="num">Faktor</th><th class="num">Benötigtes Startvermögen</th><th>Typische Einordnung</th></tr></thead>
<tbody>
<tr><td><strong>4,0&nbsp;%</strong> (klassische Faustregel)</td><td class="num">25,0 ×</td><td class="num"><strong>450.000&nbsp;€</strong></td><td>Historischer US-Richtwert für ca. 30&nbsp;Jahre (vor Steuern/Kosten)</td></tr>
<tr><td><strong>3,5&nbsp;%</strong> (mittlerer Puffer)</td><td class="num">28,6 ×</td><td class="num"><strong>514.286&nbsp;€</strong></td><td>Mehr Sicherheit bei Steuern, Kosten oder 35–40&nbsp;Jahren Laufzeit</td></tr>
<tr><td><strong>3,0&nbsp;%</strong> (vorsichtig)</td><td class="num">33,3 ×</td><td class="num"><strong>600.000&nbsp;€</strong></td><td>Deutlicher Sicherheitspuffer für sehr lange Entnahmephasen</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>Jährliche Entnahmelücke</span><b>18.000&nbsp;€</b><small>12 × 1.500&nbsp;€</small></div>
<div><span>Ausgabenhebel (bei 4&nbsp;%)</span><b class="pos">30.000&nbsp;€</b><small>je 100&nbsp;€ weniger Monatskosten</small></div>
<div><span>Ausgabenhebel (bei 3&nbsp;%)</span><b class="pos">40.000&nbsp;€</b><small>je 100&nbsp;€ weniger Monatskosten</small></div>
</div>
<p class="note" style="margin:8px 0 0">Exakte Zwischenwerte: 18.000&nbsp;€ ÷ 0,035 = 514.285,71&nbsp;€ (gerundet 514.286&nbsp;€). Du kannst genau diese Zahlen im <a href="/rechner/vier-prozent-regel-rechner/">4-Prozent-Regel-Rechner</a> mit deinem aktuellen Depot und deiner Sparrate kombinieren.</p>
</div>

<p><strong>Der oft unterschätzte Hebel:</strong> Dauerhaft <strong>100&nbsp;€ weniger Fixkosten im Monat</strong> (1.200&nbsp;€ pro Jahr) senken das nötige Zielvermögen bei 4&nbsp;% um genau <strong>30.000&nbsp;€</strong> – und bei 3&nbsp;% sogar um <strong>40.000&nbsp;€</strong>. Genauso stark wirkt jede dauerhafte zusätzliche Rente oder Nebeneinnahme.</p>

<h2 id="reihenfolge">Das Renditereihenfolge-Risiko (Sequence-of-Returns Risk) nachgerechnet</h2>
<p>In der Ansparphase stören fallende Kurse wenig, weil monatliche Sparraten günstiger einkaufen. In der <strong>Entnahmephase</strong> dreht sich das um: Musst du direkt zu Beginn in einem Börsenabschwung Anteile verkaufen, fehlen diese Anteile später in der Erholung. Selbst bei identischen Jahresrenditen entsteht ein völlig anderes Ergebnis.</p>

<div class="rg-box">
<span class="rg-tag">Rechenbeispiel: Renditereihenfolge-Risiko</span>
<h3>450.000&nbsp;€ Startdepot, 18.000&nbsp;€ Entnahme am Jahresende (vereinfacht ohne Inflation/Steuern)</h3>
<p>Beide Depots erleben exakt dieselben drei Jahresrenditen (<strong>+15&nbsp;%</strong>, <strong>+10&nbsp;%</strong> und <strong>−20&nbsp;%</strong>) – nur in umgekehrter Reihenfolge:</p>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Jahr</th><th class="num">Szenario A: Gute Jahre zuerst</th><th class="num">Szenario B: Abschwung zuerst</th></tr></thead>
<tbody>
<tr><td>Start</td><td class="num">450.000&nbsp;€</td><td class="num">450.000&nbsp;€</td></tr>
<tr><td>Nach Jahr 1</td><td class="num">499.500&nbsp;€ (+15&nbsp;%, −18.000&nbsp;€)</td><td class="num">342.000&nbsp;€ (−20&nbsp;%, −18.000&nbsp;€)</td></tr>
<tr><td>Nach Jahr 2</td><td class="num">531.450&nbsp;€ (+10&nbsp;%, −18.000&nbsp;€)</td><td class="num">358.200&nbsp;€ (+10&nbsp;%, −18.000&nbsp;€)</td></tr>
<tr><td>Nach Jahr 3</td><td class="num"><strong>407.160&nbsp;€</strong> (−20&nbsp;%, −18.000&nbsp;€)</td><td class="num"><strong>393.930&nbsp;€</strong> (+15&nbsp;%, −18.000&nbsp;€)</td></tr>
<tr class="sum"><th>Differenz nach nur 3 Jahren</th><td class="num" colspan="2"><strong>13.230&nbsp;€</strong> Nachteil bei frühem Börseneinbruch</td></tr>
</tbody>
</table></div>
</div>

<p>Über ein Jahrzehnt mit schwachem Start kann dieser Effekt über Erfolg oder vorzeitiges Aufbrauchen eines Entnahmeplans entscheiden. Deshalb sind die ersten fünf bis zehn Jahre der Entnahmephase die empfindlichste Zeit.</p>

<h2 id="deutschland">Grenzen in Deutschland: Steuern, Laufzeit, Inflation und Krankenversicherung</h2>
<ul>
<li><strong>Steuern auf Gewinne beim Verkauf:</strong> In Deutschland unterliegen realisierte Kapitalerträge grundsätzlich der Abgeltungsteuer von 25&nbsp;% zuzüglich 5,5&nbsp;% Solidaritätszuschlag (= <strong>26,375&nbsp;%</strong> ohne Kirchensteuer, §&nbsp;32d&nbsp;EStG). Bei Aktienfonds greift die 30-%-Teilfreistellung (§&nbsp;20&nbsp;InvStG), sodass auf den <em>Gewinnanteil</em> effektiv rund <strong>18,46&nbsp;%</strong> anfallen (ohne KiSt.; eigene Einzahlungen bleiben steuerfrei). Wer 1.500&nbsp;€ <em>netto</em> braucht, muss deshalb brutto etwas mehr entnehmen.</li>
<li><strong>Längere Entnahmedauer als 30&nbsp;Jahre:</strong> Laut Sterbetafeln des Statistischen Bundesamts (Destatis) erreichen viele Menschen heute ein hohes Alter – und wer bereits mit 50 oder 55&nbsp;Jahren in Teilzeit oder Ruhestand geht, plant schnell für 40&nbsp;Jahre und mehr. Je länger die Laufzeit, desto vorsichtiger muss die Start-Entnahmerate sein.</li>
<li><strong>Inflation bleibt unsichtbar gefährlich:</strong> Hohe Preissteigerungen zu Beginn der Entnahmephase erhöhen die nötigen Euro-Entnahmen dauerhaft (siehe <a href="/ratgeber/inflation-und-kaufkraft/">Ratgeber Inflation und Kaufkraft</a>).</li>
<li><strong>Kranken- und Pflegeversicherung nicht vergessen:</strong> Wer vor der regulären Rente privat lebt, muss Beiträge zur freiwilligen gesetzlichen oder privaten Krankenversicherung in voller Höhe in die monatlichen Ausgaben einrechnen.</li>
<li><strong>Historische US-Daten sind kein weltweiter Automatismus:</strong> Die ursprünglichen Studien betrachteten US-Märkte im 20.&nbsp;Jahrhundert, die historisch überdurchschnittlich gut liefen.</li>
</ul>

<h2 id="flexibel">Praxis-Puffer: Wie sich Entnahmepläne robuster gestalten lassen</h2>
<p>Starre Entnahmepläne scheitern meist nicht an der Theorie, sondern an mangelnder Anpassung. Drei einfache Schutzmechanismen reduzieren das Risiko spürbar:</p>
<ol>
<li><strong>Liquiditätspuffer („Cash-Puffer“):</strong> Ein bis drei Jahre an geplanten Netto-Entnahmen sicher auf Tagesgeld oder kurzfristigem Festgeld parken, um bei einem Börseneinbruch nicht sofort Aktienanteile verkaufen zu müssen.</li>
<li><strong>Flexible Entnahmeregeln:</strong> In schwachen Börsenjahren den Inflationsausgleich vorübergehend aussetzen oder freiwillige Ausgaben (Reisen, größere Anschaffungen) leicht reduzieren.</li>
<li><strong>Einnahmebausteine kombinieren:</strong> Gesetzliche Rente (über die jährliche Renteninformation der Deutschen Rentenversicherung prüfen), mögliche Teilzeiteinkünfte und Depotentnahmen gemeinsam planen statt alles allein auf eine Zahl zu stützen.</li>
</ol>

<h2 id="schritt">Dein konkreter nächster Schritt</h2>
<ol>
<li>Prüfe deine jährliche Renteninformation (Deutsche Rentenversicherung) und addiere alle realistischen monatlichen Ausgaben inklusive Krankenversicherung und Rücklagen.</li>
<li>Ermittle deine echte monatliche Lücke und rechne sie konservativ mit <strong>3&nbsp;% bis 3,5&nbsp;%</strong> statt nur mit 4&nbsp;% durch.</li>
<li>Plane parallel einen sicheren Liquiditätspuffer und berücksichtige beim Zielbetrag einen Aufschlag für Steuern und laufende Produktkosten.</li>
</ol>

<div class="rg-tool">
<h3>Deine eigene Freiheitszahl durchrechnen (optional)</h3>
<p>Im kostenlosen 4-Prozent-Regel-Rechner kannst du deine Monatsausgaben, erwartete Rente und Entnahmeraten (3&nbsp;%, 3,5&nbsp;% oder 4&nbsp;%) direkt testen und sehen, wie lange der Aufbau mit deiner Sparrate rechnerisch dauert.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/rechner/vier-prozent-regel-rechner/">Zum 4-Prozent-Regel-Rechner</a>
<a class="btn" href="/ratgeber/etf-sparplan-verstehen/">Vorher: ETF-Sparplan verstehen</a>
</div>
</div>
""",
        faq=[
            ('Bedeutet die 4-%-Regel, dass mein Depot für immer reicht?', 'Nein. Die ursprünglichen US-Studien untersuchten eine Laufzeit von 30 Jahren, wobei am Ende ein Restvermögen nahe null zulässig war. Wer länger als 30 Jahre entnehmen oder Kapital vererben möchte, rechnet meist mit 3 % bis 3,5 %.'),
            ('Muss ich auf die gesamte Entnahme Abgeltungsteuer zahlen?', 'Nein. Steuerpflichtig ist beim Verkauf von Fondsanteilen grundsätzlich nur der enthaltene Gewinnanteil (nicht dein ursprünglich eingezahltes Kapital), abzüglich Sparer-Pauschbetrag und bei Aktienfonds nach 30 % Teilfreistellung (§ 20 InvStG). Bereits versteuerte Vorabpauschalen werden angerechnet.'),
            ('Wie rechne ich die gesetzliche Rente richtig ein?', 'Ziehe deine erwartete Netto-Rente (nach Steuern und Kranken-/Pflegeversicherung) von deinen geplanten Monatsausgaben ab. Nur die verbleibende Lücke muss dein Depot abdecken. Beachte aber, ab welchem Alter die Rente tatsächlich startet.'),
            ('Ist 3 % oder 4 % besser für meine Planung?', 'Für eine erste grobe Orientierung ist 4 % (Faktor 25) nützlich. Für eine konkrete Ruhestands- oder Frühruhestandsplanung in Deutschland bieten 3 % bis 3,5 % deutlich mehr Puffer gegen Steuern, Kosten, Inflation und lange Laufzeiten.'),
        ],
        sources=[
            ('Verbraucherzentrale', 'Altersvorsorge – unabhängige Informationen zu Ruhestandsplanung und Entnahme', 'https://www.verbraucherzentrale.de/wissen/geld-versicherungen/altersvorsorge'),
            ('Deutsche Rentenversicherung', 'Informationen zur gesetzlichen Rente und Renteninformation', 'https://www.deutsche-rentenversicherung.de/DRV/DE/Home/home_node.html'),
            ('Statistisches Bundesamt (Destatis)', 'Sterbefälle und Lebenserwartung in Deutschland', 'https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Sterbefaelle-Lebenserwartung/_inhalt.html'),
            ('Statistisches Bundesamt (Destatis)', 'Verbraucherpreisindex und Inflationsrate in Deutschland', 'https://www.destatis.de/DE/Themen/Wirtschaft/Preise/Verbraucherpreisindex/_inhalt.html'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 32d EStG – Gesonderter Steuertarif für Einkünfte aus Kapitalvermögen', 'https://www.gesetze-im-internet.de/estg/__32d.html'),
            ('Bundesministerium der Justiz (gesetze-im-internet.de)', '§ 20 InvStG – Teilfreistellung bei Aktienfonds', 'https://www.gesetze-im-internet.de/invstg_2018/__20.html'),
        ],
        related=[
            ('/rechner/vier-prozent-regel-rechner/', '4-Prozent-Regel-Rechner', 'Freiheitszahl für 3 %, 3,5 % und 4 % direkt berechnen'),
            ('/ratgeber/etf-sparplan-verstehen/', 'ETF-Sparplan verstehen', 'Wie Kapital über Kosten und Zinseszins aufgebaut wird'),
            ('/ratgeber/inflation-und-kaufkraft/', 'Inflation und Kaufkraft verstehen', 'Warum künftige Entnahmen mit den Preisen steigen'),
            ('/ratgeber/notgroschen-berechnen/', 'Notgroschen berechnen', 'Wie viel sicherer Puffer vor der Börse nötig ist'),
        ],
    ),
]


EN_SLUGS = {
    'notgroschen-berechnen': 'emergency-fund',
    'schulden-abbauen-schneeball-lawine': 'debt-snowball-vs-avalanche',
    'inflation-und-kaufkraft': 'inflation-and-purchasing-power',
    'etf-sparplan-verstehen': 'etf-savings-plan',
    'vier-prozent-regel-entnahmeplan': 'four-percent-rule-withdrawal-plan',
}


def render_article(a):
    url = BASE + 'ratgeber/' + a['slug'] + '/'
    en_slug = EN_SLUGS.get(a['slug'])
    en_url = BASE + 'en/guides/' + en_slug + '/' if en_slug else ''
    hreflang = (
        f'<link rel="alternate" hreflang="de" href="{url}">'
        f'<link rel="alternate" hreflang="en" href="{en_url}">'
        f'<link rel="alternate" hreflang="x-default" href="{url}">'
    ) if en_url else ''
    header_html = (
        '<header class="top gk-chrome"><div class="wrap">'
        '<a class="logo" href="/">' + LOGO + '<b>Geld-<span>Kompass</span> <span class="pro">Pro</span></b></a>'
        '<nav><a href="/rechner/">Rechner</a><a href="/ratgeber/">Ratgeber</a>'
        + (f'<a class="langsw" href="/en/guides/{en_slug}/?lang=en" hreflang="en">English</a>' if en_slug else '')
        + '<a class="navapp" href="/app/"><span class="l">App öffnen</span><span class="s">App</span></a></nav>'
        '</div></header>'
    )
    advertising_note = (
        'Der als Anzeige gekennzeichnete Tagesgeldvergleich enthält einen Partnerlink. Wie sich das Angebot finanziert,'
        if a['slug'] == 'notgroschen-berechnen'
        else 'Dieser Beitrag enthält keine bezahlten Empfehlungen oder Werbeeinblendungen. Wie sich das Angebot finanziert und wie Partner-Links auf anderen Seiten gekennzeichnet sind,'
    )
    stand_iso = a.get('stand_iso', STAND_ISO)
    stand_de = a.get('stand_de', STAND_DE)
    art_ld = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        'headline': a['h1'],
        'description': a['desc'],
        'inLanguage': 'de',
        'datePublished': stand_iso,
        'dateModified': stand_iso,
        'mainEntityOfPage': url,
        'author': {'@type': 'Organization', 'name': 'FreedomByDan LLC', 'url': BASE + 'impressum/'},
        'publisher': {'@type': 'Organization', 'name': 'Geld-Kompass Pro', 'url': BASE},
    }
    faq_ld = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}}
            for q, ans in a['faq']
        ],
    }
    bc_ld = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Geld-Kompass Pro', 'item': BASE},
            {'@type': 'ListItem', 'position': 2, 'name': 'Ratgeber', 'item': BASE + 'ratgeber/'},
            {'@type': 'ListItem', 'position': 3, 'name': a['short'], 'item': url},
        ],
    }
    toc_html = ''.join(f'<li><a href="#{anchor}">{esc(label)}</a></li>' for anchor, label in a['toc'])
    faq_html = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(ans)}</p></details>' for q, ans in a['faq'])
    sources_html = ''.join(
        f'<li><strong>{esc(org)}:</strong> {esc(label)} – <a href="{esc(href)}" target="_blank" rel="noopener noreferrer">{esc(href.replace("https://", "").rstrip("/"))}</a></li>'
        for org, label, href in a['sources']
    )
    more_html = ''.join(
        f'<a href="{href}">{label}<small>{esc(sub)}</small></a>'
        for href, label, sub in a['related']
    )
    return f"""<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(a['title'])} | Geld-Kompass Pro</title><meta name="description" content="{esc(a['desc'])}">
<link rel="canonical" href="{url}">{hreflang}<meta name="theme-color" content="#0E1730">
<meta property="og:type" content="article"><meta property="og:title" content="{esc(a['title'])}"><meta property="og:description" content="{esc(a['desc'])}"><meta property="og:url" content="{url}"><meta property="og:locale" content="de_DE"><meta property="og:image" content="{BASE}screens/desktop-de.webp">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(a['title'])}"><meta name="twitter:description" content="{esc(a['desc'])}"><meta name="twitter:image" content="{BASE}screens/desktop-de.webp">
<link rel="stylesheet" href="/rechner/rechner.css"><link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png?v=3"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3">
<style>{ARTICLE_CSS}</style>
<script type="application/ld+json">{json.dumps(art_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(bc_ld, ensure_ascii=False)}</script>
{VIS}<link rel="stylesheet" href="/ui.css?v=1"></head><body>
{header_html}
<main class="wrap">
<nav class="rg-bc" aria-label="Brotkrumen"><a href="/">Startseite</a><span aria-hidden="true">›</span><a href="/ratgeber/">Ratgeber</a><span aria-hidden="true">›</span><span>{esc(a['short'])}</span></nav>
<div class="eyebrow">Ratgeber · Finanzgrundlagen</div>
<h1>{esc(a['h1'])}</h1>
<div class="rg-meta"><span><strong>Redaktion Geld-Kompass</strong> (<a href="/impressum/">FreedomByDan LLC</a>)</span><span>Stand: <time datetime="{stand_iso}">{stand_de}</time></span><span>Lesezeit: ca. {esc(a['reading_time'])}</span><span>Allgemeine Finanzbildung, keine Beratung</span></div>
<section class="rg-tldr" aria-label="Kurzantwort">
<div class="rg-tldr-k">Auf einen Blick</div>
{a['tldr']}
</section>
<nav class="rg-toc" aria-label="Inhaltsverzeichnis">
<b>Inhalt dieses Ratgebers</b>
<ol>{toc_html}</ol>
</nav>
<article class="rg-article">
{a['body'].strip()}
<h2 id="faq">Häufige Fragen</h2>
{faq_html}
</article>
<section class="rg-sources" aria-label="Geprüfte Primärquellen">
<h2>Geprüfte Primärquellen (Stand: {stand_de})</h2>
<ul>{sources_html}</ul>
</section>
<h2>Passende Rechner und weitere Ratgeber</h2>
<div class="more">{more_html}</div>
<div class="rg-editorial">
<p><strong>Redaktion und Verantwortung:</strong> Redaktion Geld-Kompass, verantwortlich gemäß <a href="/impressum/">Impressum</a>: FreedomByDan LLC. Zuletzt inhaltlich geprüft und aktualisiert am {stand_de}. Alle Inhalte dienen der allgemeinen Finanzbildung und ersetzen keine individuelle Finanz-, Anlage-, Steuer-, Rechts- oder Schuldnerberatung. Rechenbeispiele beruhen auf den genannten Modellannahmen ohne Gewähr.</p>
<p><strong>Trennung von Redaktion und Werbung:</strong> {advertising_note} steht unter <a href="/werbung/">Werbung und Partner-Links</a>.</p>
</div>
</main>
{FOOTER}
{CF}
</body></html>
"""


def main():
    verify_calculations()
    for a in ARTICLES:
        out_dir = os.path.join(ROOT, 'ratgeber', a['slug'])
        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, 'index.html')
        with open(out_path, 'w', encoding='utf-8') as f:
            f.write(render_article(a))
        print('erzeugt:', os.path.relpath(out_path, ROOT))


if __name__ == '__main__':
    main()
