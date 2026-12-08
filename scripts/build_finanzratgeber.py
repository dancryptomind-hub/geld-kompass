#!/usr/bin/env python3
"""Erzeugt die drei deutschsprachigen Finanzgrundlagen-Ratgeber:
  - ratgeber/notgroschen-berechnen/index.html
  - ratgeber/schulden-abbauen-schneeball-lawine/index.html
  - ratgeber/inflation-und-kaufkraft/index.html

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
]


def render_article(a):
    url = BASE + 'ratgeber/' + a['slug'] + '/'
    art_ld = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        'headline': a['h1'],
        'description': a['desc'],
        'inLanguage': 'de',
        'datePublished': STAND_ISO,
        'dateModified': STAND_ISO,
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
<link rel="canonical" href="{url}"><meta name="theme-color" content="#0E1730">
<meta property="og:type" content="article"><meta property="og:title" content="{esc(a['title'])}"><meta property="og:description" content="{esc(a['desc'])}"><meta property="og:url" content="{url}"><meta property="og:locale" content="de_DE"><meta property="og:image" content="{BASE}screens/desktop-de.webp">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(a['title'])}"><meta name="twitter:description" content="{esc(a['desc'])}"><meta name="twitter:image" content="{BASE}screens/desktop-de.webp">
<link rel="stylesheet" href="/rechner/rechner.css"><link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png?v=3"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3">
<style>{ARTICLE_CSS}</style>
<script type="application/ld+json">{json.dumps(art_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(bc_ld, ensure_ascii=False)}</script>
{VIS}<link rel="stylesheet" href="/ui.css?v=1"></head><body>
{HEADER}
<main class="wrap">
<nav class="rg-bc" aria-label="Brotkrumen"><a href="/">Startseite</a><span aria-hidden="true">›</span><a href="/ratgeber/">Ratgeber</a><span aria-hidden="true">›</span><span>{esc(a['short'])}</span></nav>
<div class="eyebrow">Ratgeber · Finanzgrundlagen</div>
<h1>{esc(a['h1'])}</h1>
<div class="rg-meta"><span><strong>Redaktion Geld-Kompass</strong> (<a href="/impressum/">FreedomByDan LLC</a>)</span><span>Stand: <time datetime="{STAND_ISO}">{STAND_DE}</time></span><span>Lesezeit: ca. {esc(a['reading_time'])}</span><span>Allgemeine Finanzbildung, keine Beratung</span></div>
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
<h2>Geprüfte Primärquellen (Stand: {STAND_DE})</h2>
<ul>{sources_html}</ul>
</section>
<h2>Passende Rechner und weitere Ratgeber</h2>
<div class="more">{more_html}</div>
<div class="rg-editorial">
<p><strong>Redaktion und Verantwortung:</strong> Redaktion Geld-Kompass, verantwortlich gemäß <a href="/impressum/">Impressum</a>: FreedomByDan LLC. Zuletzt inhaltlich geprüft und aktualisiert am {STAND_DE}. Alle Inhalte dienen der allgemeinen Finanzbildung und ersetzen keine individuelle Finanz-, Anlage-, Steuer-, Rechts- oder Schuldnerberatung. Rechenbeispiele beruhen auf den genannten Modellannahmen ohne Gewähr.</p>
<p><strong>Trennung von Redaktion und Werbung:</strong> Dieser Beitrag enthält keine bezahlten Empfehlungen oder Werbeeinblendungen. Wie sich das Angebot finanziert und wie Partner-Links auf anderen Seiten gekennzeichnet sind, steht unter <a href="/werbung/">Werbung und Partner-Links</a>.</p>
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
