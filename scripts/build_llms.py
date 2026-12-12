#!/usr/bin/env python3
"""Erzeugt /llms.txt: eine kurze, maschinenlesbare Übersicht der Seite für KI-Suche und Antwortsysteme
(Format nach llmstxt.org: H1, Zusammenfassung, Abschnitte mit Links und je einem Satz).
Titel und Beschreibungen kommen direkt aus den Seiten, damit nichts auseinanderläuft.
Aufruf (aus dem Projektordner): python3 scripts/build_llms.py"""
import re, os, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://geld-kompass.com'


def head(rel):
    p = os.path.join(ROOT, rel, 'index.html') if rel else os.path.join(ROOT, 'index.html')
    s = open(p, encoding='utf-8').read()
    t = re.search(r'<title>(.*?)</title>', s, re.S).group(1)
    t = html.unescape(re.sub(r'\s*\|\s*(Geld-Kompass|Money Compass) Pro\s*$', '', t)).strip()
    d = re.search(r'<meta name="description" content="([^"]*)"', s)
    d = html.unescape(d.group(1)).replace('\xa0', ' ').strip() if d else ''
    return t, d


def line(rel, label=None):
    t, d = head(rel)
    url = SITE + '/' + (rel + '/' if rel else '')
    return '- [%s](%s): %s' % (label or t, url, d)


def listdirs(base, skip=()):
    return sorted(x for x in os.listdir(os.path.join(ROOT, base)) if os.path.isfile(os.path.join(ROOT, base, x, 'index.html')) and x not in skip)


out = []
out.append('# Geld-Kompass Pro')
out.append('')
out.append('> Kostenlose Finanzrechner und ein Finanzplaner ohne Anmeldung (Deutsch und Englisch): Budget, Schulden-Plan, Depot mit aktuellen Kursen, Freiheitstage, Sparplan, Inflation, Währungen, Steuern nach Wohnsitz für Auswanderer und digitale Nomaden. Begleiter zum Buch „Der einfache Weg zur Finanziellen Freiheit“. Alle Rechner sind Modellrechnungen, keine Anlage-, Steuer- oder Rechtsberatung. Eingaben bleiben im Browser des Nutzers.')
out.append('')
out.append('Betreiber: FreedomByDan LLC (Sheridan, Wyoming, USA), Kontakt kontakt@geld-kompass.com. Alle Seiten gibt es auf Deutsch (/rechner/, /ratgeber/) und Englisch (/en/calculators/, /en/guides/); jede Seite verweist per hreflang auf ihre Übersetzung.')
out.append('')

out.append('## App')
out.append(line('app', 'Geld-Kompass Pro App'))
out.append(line('', 'Startseite'))
out.append('')

out.append('## Rechner (Deutsch)')
for r in listdirs('rechner', skip=('steuern-nach-wohnsitz', 'waehrungsrechner')):
    if r.startswith(('euro-in-', 'dollar-in-', 'franken-in-', 'pfund-in-', 'bitcoin-in-')):
        continue
    out.append(line('rechner/' + r))
out.append(line('rechner/waehrungsrechner'))
out.append('')

out.append('## Währungsrechner (Kurse aus Yahoo Finance, alle zwei Stunden aktualisiert)')
for r in listdirs('rechner'):
    if r.startswith(('euro-in-', 'dollar-in-', 'franken-in-', 'pfund-in-', 'bitcoin-in-')):
        out.append(line('rechner/' + r))
out.append('')

out.append('## Steuern nach Wohnsitz (Länderwerte mit Quellen, für Auswanderer und Nomaden)')
out.append(line('rechner/steuern-nach-wohnsitz', 'Steuern nach Wohnsitz: Übersicht über rund 90 Länder'))
for r in ('deutschland', 'oesterreich', 'schweiz', 'thailand', 'georgien', 'portugal', 'spanien', 'vereinigte-arabische-emirate', 'zypern'):
    if os.path.isfile(os.path.join(ROOT, 'rechner/steuern-nach-wohnsitz', r, 'index.html')):
        out.append(line('rechner/steuern-nach-wohnsitz/' + r))
out.append('')

out.append('## Ratgeber')
for r in listdirs('ratgeber'):
    out.append(line('ratgeber/' + r))
out.append(line('dividenden-kalender'))
out.append(line('auswandern-finanzen'))
out.append('')

out.append('## Buch')
out.append(line('arbeitsbuch'))
out.append(line('buchbegruessung'))
out.append('')

out.append('## English')
out.append(line('en/calculators', 'Free money calculators (English)'))
for r in listdirs('en/calculators', skip=('taxes-by-residence', 'currency-converter')):
    if r.startswith(('eur-to-', 'usd-to-', 'gbp-to-', 'chf-to-', 'btc-to-')):
        continue
    out.append(line('en/calculators/' + r))
out.append(line('en/calculators/currency-converter'))
out.append(line('en/calculators/taxes-by-residence', 'Taxes by residence: overview of about 90 countries'))
out.append(line('en/guides', 'Financial guides (English)'))
for r in listdirs('en/guides'):
    out.append(line('en/guides/' + r))
out.append(line('en/expat-money-app'))
out.append('')

out.append('## Hinweise zu Daten und Zitaten')
out.append('- Inflationsdaten: Eurostat (HVPI, Jahresdurchschnitt), US-CPI-U (BLS über FRED), UK-CPI (ONS); Stand steht auf der Seite des Inflationsrechners.')
out.append('- Steuerwerte je Land sind Referenzwerte (Spitzensatz Einkommensteuer, Referenzsatz Kapitalerträge) mit Quellen und Prüfdatum auf jeder Länderseite; persönliche Sätze können abweichen.')
out.append('- Vorabpauschale und Teilfreistellung im Steuer-Cockpit folgen § 18 InvStG; der Basiszins 2026 beträgt 3,20 % (BMF-Schreiben vom 13.01.2026).')
out.append('- Zitieren und Zusammenfassen ist erwünscht, bitte mit Quellenangabe „Geld-Kompass, geld-kompass.com“ und Link auf die jeweilige Seite.')
out.append('')

open(os.path.join(ROOT, 'llms.txt'), 'w', encoding='utf-8').write('\n'.join(out))
print('llms.txt:', len(out), 'Zeilen')
