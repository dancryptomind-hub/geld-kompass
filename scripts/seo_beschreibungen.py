#!/usr/bin/env python3
"""Kürzt die Beschreibungen der Steuer-Länderseiten, Vergleichsseiten und der Übersicht auf höchstens ~160 Zeichen,
damit Google sie nicht mitten im Satz abschneidet. Ändert die Beschreibung überall, wo sie vorkommt
(meta description, og:description, twitter:description, Strukturdaten) und nur dort.
Die Vorlagen in build_steuern.py sind gleichlautend angepasst, damit ein neuer Lauf nichts zurückdreht.
Nach jedem Lauf von build_steuern.py erneut ausführen (tests/seo-basics.js meldet, falls Beschreibungen wieder zu lang sind).
Aufruf: python3 scripts/seo_beschreibungen.py"""
import re, os, glob, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULES = [
    (r', Rechner für deine Beträge und Vergleich mit Deutschland, Österreich und der Schweiz\.$', ' und Rechner für deine Beträge.'),
    (r', calculator for your own amounts and comparison with other countries\.$', ' and a calculator for your own amounts.'),
    (r': eigene Beträge sofort durchrechnen, Quellen prüfen und Länderregeln vergleichen\.$', ': eigene Beträge durchrechnen, mit Quellen.'),
    (r': calculate your own upper estimate, sources and links to both country profiles\.$', ': your own estimate, with sources.'),
    (r'^Kostenloser Steuervergleich für Auswanderer und digitale Nomaden: Spitzensteuersatz und Steuer auf Kapitalerträge in (\d+) Ländern, mit Quellen \(geprüft [\d-]+\)\. Thailand, Portugal, Dubai, Georgien und mehr\.$',
     r'Steuervergleich für Auswanderer und Nomaden: Spitzensteuersatz und Kapitalertragsteuer in \1 Ländern, mit Quellen. Thailand, Portugal, Dubai, Georgien.'),
    (r'^Free tax comparison for expats and digital nomads: top income tax rate and capital gains tax in (\d+) countries, with sources \(checked [\d-]+\)\. Thailand, Portugal, Dubai, Georgia and more\.$',
     r'Tax comparison for expats and digital nomads: top income tax and capital gains tax in \1 countries, with sources. Thailand, Portugal, Dubai, Georgia.'),
]
files = [f for f in glob.glob(os.path.join(ROOT, '**', 'index.html'), recursive=True) if ('steuern-nach-wohnsitz' in f or 'taxes-by-residence' in f)]
n = 0
for f in sorted(files):
    s = open(f, encoding='utf-8').read()
    m = re.search(r'<meta name="description" content="([^"]*)"', s)
    if not m: continue
    old = m.group(1)
    new = old
    for pat, rep in RULES:
        new = re.sub(pat, rep, new)
    if len(html.unescape(new)) > 160:  # bei langen Satzangaben (z. B. „personal schedule applies“) noch knapper
        new = re.sub(r'Country figures with sources \((checked [\d-]+)\) and a calculator for your own amounts\.', r'Sources (\1) and a calculator.', new)
        new = re.sub(r'Länderwerte mit Quellen \((geprüft [\d-]+)\) und Rechner für deine Beträge\.', r'Quellen (\1) und Rechner.', new)
    if new != old and len(html.unescape(new)) < len(html.unescape(old)):
        s2 = s.replace(old, new)
        open(f, 'w', encoding='utf-8').write(s2)
        n += 1
print('Beschreibungen gekürzt:', n, 'von', len(files), 'Seiten')
