#!/usr/bin/env python3
"""Einmalige Korrektur von sieben Länderwerten (Stand 06.12.2026, an Quellen geprüft) in data/tax-residence.json
und gezielt in den betroffenen Seiten (DE und EN, Übersichtszeilen). build_steuern.py wird bewusst NICHT ausgeführt,
weil es handgepflegte Änderungen auf den erzeugten Seiten überschreiben würde.
Quellen: skatturinn.is (Island), PwC Tax Summaries (Litauen, Brasilien, Slowakei, Griechenland, Italien), EY Global Tax News (Zypern)."""
import json, re, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NB = ' '
D = json.load(open(os.path.join(ROOT, 'data/tax-residence.json'), encoding='utf-8'))
C = D['countries']
CHECKED = '2026-12-06'

NEW = {
 'IS': dict(inc=('bis 46,29' + NB + '%', 'up to 46.29%'),
   note=('Satz 2026 einschließlich durchschnittlicher Gemeindesteuer: Stufen 31,49 / 37,99 / 46,29 %. Kapitalertragsteuer 22 % auf Dividenden und Aktiengewinne, 12 % auf Zinsen (300.000 ISK frei).',
         '2026 rate including average municipal tax: brackets 31.49 / 37.99 / 46.29%. Capital income tax 22% on dividends and share gains, 12% on interest (first ISK 300,000 exempt).'),
   src=('Skatturinn · Steuerstufen 2026', 'Skatturinn · Tax brackets 2026', 'https://www.skatturinn.is/english/individuals/tax-brackets/2026/tax-brackets-2026')),
 'LT': dict(cap=('15–32' + NB + '%', '15–32%'),
   note=('Seit 1. Januar 2026 gilt für Einkommen 20 % bis 83.237 €, 25 % bis 138.729 € und 32 % darüber. Dividenden und Gewinne aus Aktien mit mindestens 5 Jahren Haltedauer: 15 %; andere Kapitalgewinne fallen in die progressive Einkommensteuer.',
         'Since 1 January 2026 income is taxed at 20% up to €83,237, 25% up to €138,729 and 32% above. Dividends and gains on shares held at least 5 years: 15%; other capital gains fall under the progressive income tax.'),
   src=('PwC · Steuersätze 2026', 'PwC · Rates 2026', 'https://taxsummaries.pwc.com/lithuania/individual/taxes-on-personal-income')),
 'BR': dict(cap=('10–22,5' + NB + '%', '10–22.5%'),
   note=('Seit 1. Januar 2026: Dividenden werden besteuert (10 % Quellensteuer ab hohen Beträgen), Einkommensteuer-Freibetrag bis 5.000 R$ im Monat und Mindeststeuer für Jahreseinkommen über 600.000 R$ (bis 10 %). Gewinne aus Wertpapieren 15–22,5 %.',
         'Since 1 January 2026: dividends are taxed (10% withholding on higher amounts), income tax exemption up to BRL 5,000 a month and a minimum tax on annual income above BRL 600,000 (up to 10%). Securities gains 15–22.5%.'),
   src=('PwC · Wichtige Änderungen', 'PwC · Significant developments', 'https://taxsummaries.pwc.com/Brazil/Individual/Significant-developments')),
 'SK': dict(cap=('7–19' + NB + '%', '7–19%'),
   note=('Einkommensteuer seit 2026: 19 / 25 / 30 / 35 %. Gewinne aus Wertpapieren 19 %; Dividenden aus Gewinnen ab 2025: 7 % Quellensteuer.',
         'Income tax since 2026: 19 / 25 / 30 / 35%. Securities gains 19%; dividends from profits after 2025: 7% withholding tax.'),
   src=('PwC · Steuersätze 2026', 'PwC · Rates 2026', 'https://taxsummaries.pwc.com/slovak-republic/individual/taxes-on-personal-income')),
 'GR': dict(cap=('0–15' + NB + '%', '0–15%'),
   note=('Gewinne aus börsennotierten Aktien (unter 0,5 % Beteiligung) und aus EU-Investmentfonds sind steuerfrei, Dividenden 5 %, Zinsen meist 15 % (börsennotierte Unternehmensanleihen 5 %).',
         'Gains on listed shares (under 0.5% holding) and EU investment funds are exempt, dividends 5%, interest mostly 15% (listed corporate bonds 5%).'),
   src=('PwC · Einkünfte', 'PwC · Income determination', 'https://taxsummaries.pwc.com/greece/individual/income-determination')),
 'CY': dict(
   note=('Seit 2026: Dividenden 5 % (vorher 17 %), Krypto-Gewinne pauschal 8 %, Einkommensteuer 35 % ab 72.001 €. Die 20 % betreffen insbesondere Immobilienfälle; viele Wertpapierveräußerungen sind ausgenommen.',
         'Since 2026: dividends 5% (previously 17%), crypto gains a flat 8%, income tax 35% above €72,001. The 20% notably concerns property cases; many securities disposals are exempt.'),
   src=('EY · Steuerreform 2026', 'EY · 2026 tax reform', 'https://globaltaxnews.ey.com/news/2026-0140-cyprus-enacts-major-tax-reform-legislation')),
 'IT': dict(cap=('26–33' + NB + '%', '26–33%'),
   note=('Einkommensteuer seit 2026: 23 % bis 28.000 €, 33 % bis 50.000 €, 43 % darüber. Wertpapiergewinne und Dividenden 26 %; Krypto-Gewinne 33 % (Euro-Stablecoins 26 %).',
         'Income tax since 2026: 23% up to €28,000, 33% up to €50,000, 43% above. Securities gains and dividends 26%; crypto gains 33% (euro stablecoins 26%).'),
   src=('PwC · Steuersätze 2026', 'PwC · Rates 2026', 'https://taxsummaries.pwc.com/italy/individual')),
}

def rw(path, fn):
    p = os.path.join(ROOT, path)
    s = open(p, encoding='utf-8').read()
    t = fn(s)
    if t != s:
        open(p, 'w', encoding='utf-8').write(t)
    return t != s

changed = 0
for code, n in NEW.items():
    v = C[code]
    slug_de, slug_en = D['slugs'][code], D['slugs_en'][code]
    old = {'inc': v['incomeDisplay'], 'cap': v['capitalDisplay'], 'note': v['note'], 'chk': v.get('checked', '')}
    if 'inc' in n: v['incomeDisplay'] = list(n['inc'])
    if 'cap' in n: v['capitalDisplay'] = list(n['cap'])
    v['note'] = list(n['note'])
    if 'src' in n: v['sources'].append({'label': n['src'][0], 'url': n['src'][2]})
    v['checked'] = CHECKED

    def page(lang):
        i = 0 if lang == 'de' else 1
        def fn(s):
            if 'inc' in n: s = s.replace(old['inc'][i], n['inc'][i])
            if 'cap' in n:
                # nur eigenständige Werte ersetzen, nicht „bis 32 %“ innerhalb des Spitzensatzes oder Teile anderer Zahlen
                pat = r'(?<!bis )(?<!up to )(?<![\d,.–])' + re.escape(old['cap'][i]) + r'(?![\d–,]|\.\d)'
                s = re.sub(pat, lambda m: n['cap'][i], s)
            s = s.replace(old['note'][i], n['note'][i]).replace(old['chk'], CHECKED)
            h = 'Quellen</h3><ul>' if lang == 'de' else 'Sources</h3><ul>'
            if 'src' in n and h in s:
                a = s.index(h); b = s.index('</ul>', a)
                s = s[:b] + '<li><a href="%s" target="_blank" rel="noopener nofollow">%s</a></li>' % (n['src'][2], n['src'][i]) + s[b:]
            return s
        return fn
    changed += rw('rechner/steuern-nach-wohnsitz/%s/index.html' % slug_de, page('de'))
    changed += rw('en/calculators/taxes-by-residence/%s/index.html' % slug_en, page('en'))
    # Übersichtszeilen
    name_de, name_en = v['name']
    def row(i, base, name):
        def fn(s):
            a = old['inc'][i]; b = old['cap'][i]
            na = n['inc'][i] if 'inc' in n else a; nb = n['cap'][i] if 'cap' in n else b
            return s.replace('%s/">%s</a></td><td class="n">%s</td><td class="n">%s</td>' % (base, name, a, b), '%s/">%s</a></td><td class="n">%s</td><td class="n">%s</td>' % (base, name, na, nb))
        return fn
    changed += rw('rechner/steuern-nach-wohnsitz/index.html', row(0, 'steuern-nach-wohnsitz/' + slug_de, name_de))
    changed += rw('en/calculators/taxes-by-residence/index.html', row(1, 'taxes-by-residence/' + slug_en, name_en))

out = os.path.join(ROOT, 'data/tax-residence.json')
raw = open(out, encoding='utf-8').read()
open(out, 'w', encoding='utf-8').write(json.dumps(D, ensure_ascii=False, separators=(',', ':')) + ('\n' if raw.endswith('\n') else ''))
print('Seiten geändert:', changed)
