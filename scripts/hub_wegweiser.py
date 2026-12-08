#!/usr/bin/env python3
"""Übersichtsseiten /ratgeber/ (Wegweiser in Schritten) und /rechner/ + /en/calculators/ (Symbol je Punkt).

Arbeitet auf den fertigen Seiten und ist wiederholbar: Texte und Ziele der Kacheln werden aus der Seite gelesen,
Symbole kommen aus scripts/hub_icons.py. Reihenfolge nach build_rechner.py / build_ratgeber.py / unify_chrome.py:
  python3 scripts/hub_wegweiser.py && python3 scripts/csp.py
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hub_icons as H

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARD = re.compile(r'<a href="([^"]+)"([^>]*)>(?:<span class="ico[^"]*">.*?</span><span class="tx">)?(.*?)<small>(.*?)</small>(?:</span>)?</a>', re.S)
TEASER = {'kfz-versicherung-wechseln': 'Beiträge im Vergleich: so viel kostet dich dein Auto an Lebenszeit'}   # „Stichtag 30. November“ ist für dieses Jahr vorbei

KEYS = [('sparplan|savings-plan', 'sparplan'), ('inflation', 'inflation'), ('abo-als-aktie|subscription', 'abo'), ('schuldenfrei|debt-free', 'schuldenfrei'),
        ('notgroschen|emergency', 'notgroschen'), ('freiheitstage|freedom-days', 'freiheitstage'), ('schneeball|snowball|schulden-abbauen', 'schneeball'),
        ('vier-prozent|4-percent', 'prozent'), ('kreditkarten|credit-card', 'kreditkarte'), ('waehrungsrechner|currency-converter', 'waehrung'),
        ('dividend', 'dividende'), ('steuern|taxes', 'steuern'), ('handy', 'handy'), ('strom', 'strom'), ('versicherungen-pruefen', 'versicherung'),
        ('internet', 'internet'), ('kfz', 'kfz'), ('girokonto', 'konto'), ('wallet', 'wallet'), ('einbinden|embed', 'einbinden'), ('arbeitsbuch|workbook', 'buch')]
CUR = {'euro': '€', 'dollar': '$', 'pfund': '£', 'franken': 'Fr.', 'tuerkische-lira': '₺', 'lari': '₾', 'ringgit': 'RM', 'dong': '₫', 'rubel': '₽', 'zloty': 'zł', 'bitcoin': '₿', 'baht': '฿',
       'eur': '€', 'usd': '$', 'gbp': '£', 'chf': 'Fr.', 'try': '₺', 'gel': '₾', 'myr': 'RM', 'vnd': '₫', 'rub': '₽', 'pln': 'zł', 'btc': '₿', 'thb': '฿'}


def icon_for(href):
    slug = href.split('?')[0].strip('/').split('/')[-1]
    m = re.fullmatch(r'(euro|dollar|pfund|franken|tuerkische-lira|lari|ringgit|dong|rubel|zloty|bitcoin|baht)-in-(euro|dollar|pfund|franken|tuerkische-lira|lari|ringgit|dong|rubel|zloty|bitcoin|baht)', slug) \
        or re.fullmatch(r'(eur|usd|gbp|chf|try|gel|myr|vnd|rub|pln|btc|thb)-to-(eur|usd|gbp|chf|try|gel|myr|vnd|rub|pln|btc|thb)', slug)
    if m:
        return H.sym('%s→%s' % (CUR[m.group(1)], CUR[m.group(2)]))
    for pat, name in KEYS:
        if re.search(pat, slug):
            return H.ico(name)
    raise SystemExit('Kein Symbol für ' + href)


def cards(html):
    return [(m.group(1), re.sub(r'<em class="badge">.*?</em>', '', m.group(3)).strip(), m.group(4).strip()) for m in CARD.finditer(html)]


def card_html(href, title, small, start=None):
    slug = href.strip('/').split('/')[-1]
    small = TEASER.get(slug, small)
    badge = '<em class="badge">%s</em>' % start if start else ''
    return H.card(href, icon_for(href), title + badge, small)


def more(items, start_slug=None, start_text=''):
    return '<div class="more ic">%s</div>' % ''.join(card_html(h, t, s, start_text if start_slug and start_slug in h else None) for h, t, s in items)


def read(rel):
    return open(os.path.join(ROOT, rel), encoding='utf-8').read()


def write(rel, s):
    open(os.path.join(ROOT, rel), 'w', encoding='utf-8').write(s)


# ---------- Ratgeber: Wegweiser in Schritten ----------
STEPS = [
    ('Sicherer Boden', 'Bevor du etwas vergleichst oder anlegst: Wie lange reicht dein Geld, wenn etwas Unerwartetes passiert? Und was ist es in ein paar Jahren noch wert? Fang hier an.',
     ['notgroschen-berechnen', 'inflation-und-kaufkraft']),
    ('Schulden ordnen', 'Raten und Zinsen kosten jeden Monat Geld, das du sonst behalten würdest. Lege zuerst fest, in welcher Reihenfolge du Schulden abbaust, bevor du an anderer Stelle sparst.',
     ['schulden-abbauen-schneeball-lawine']),
    ('Feste Kosten prüfen', 'Verträge, die einfach weiterlaufen, kosten oft am meisten. Du musst nicht alles auf einmal erledigen: Nimm dir pro Woche einen Vertrag vor, am besten in dieser Reihenfolge.',
     ['strom-gas-wechseln', 'internet-anschluss-guenstiger', 'handy-internet-sparen', 'kfz-versicherung-wechseln', 'versicherungen-pruefen', 'girokonto-gebuehren-sparen']),
    ('Vermögen sicher aufbewahren', 'Wer Krypto hält, besitzt nur, was er selbst verwahrt. Dieser Beitrag zeigt, worauf es bei einer Hardware-Wallet ankommt.',
     ['hardware-wallet-vergleich']),
]


def ratgeber():
    rel = 'ratgeber/index.html'
    s = read(rel)
    main = s[s.index('<main'):s.index('</main>')]
    allc = {h.strip('/').split('/')[-1]: (h, t, sm) for h, t, sm in cards(main.split('<h2 class="next">')[0])}
    benutzt = set(x for _, _, sl in STEPS for x in sl)
    fehlt = benutzt - set(allc)
    uebrig = set(allc) - benutzt
    if fehlt or uebrig:
        raise SystemExit('Ratgeber-Übersicht: fehlende Kacheln %s, nicht eingeordnete %s' % (sorted(fehlt), sorted(uebrig)))
    teile = []
    for n, (titel, text, slugs) in enumerate(STEPS, 1):
        teile.append('<li class="step"><div class="step-h"><span class="step-n">%d</span><div><h2>%s</h2><p class="guide">%s</p></div></div>%s</li>' % (
            n, titel, text, more([allc[x] for x in slugs])))
    lead = ('<p class="lead">Du musst nicht alles auf einmal lesen. Geh die Schritte nacheinander durch: erst ein sicherer Boden, dann Schulden, dann deine festen Kosten, '
            'zuletzt dein Vermögen. Alle Beiträge sind ohne Anmeldung vollständig lesbar, mit nachrechenbaren Beispielen und geprüften Quellen.</p>')
    ende = ('<h2 class="next">Und danach?</h2><div class="more ic">%s%s</div>' % (
        H.card('/rechner/', H.ico('sparplan'), 'Alle Rechner', 'Rechne es mit deinen eigenen Zahlen nach'),
        H.card('/app/', '<span class="ico"><img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="26" height="26"></span>', 'Geld-Kompass Pro öffnen', 'Alles an einem Ort, deine Daten bleiben in deinem Browser')))
    a = main.index('<p class="lead">'); b = main.index('<p class="note">')
    neu = main[:a] + lead + '\n<ol class="steps">' + ''.join(teile) + '</ol>\n' + ende + '\n' + main[b:]
    write(rel, s.replace(main, neu))


# ---------- Rechner (DE und EN): Symbol je Punkt ----------
def rechner(rel, start_slug, start_text, hinweis):
    s = read(rel)
    a = s.index('<main'); b = s.index('</main>')
    main = s[a:b]
    teile = re.split(r'(<div class="more[^"]*">.*?</div>(?=\s*(?:<h2|<div class="cta"|$)))', main, flags=re.S)
    out = []
    for t in teile:
        if t.startswith('<div class="more'):
            items = cards(t)
            out.append(more(items, start_slug, start_text))
        else:
            out.append(t)
    main = ''.join(out)
    if 'class="neu-hier"' not in main:
        main = main.replace('</p>\n', '</p>\n<p class="neu-hier">%s</p>\n' % hinweis, 1) if '<p class="lead">' in main else main
    write(rel, s[:a] + main + s[b:])


if __name__ == '__main__':
    ratgeber()
    rechner('rechner/index.html', 'notgroschen-rechner', 'Start hier', '<b>Neu hier?</b> Fang mit dem Notgroschen-Rechner an, dann Freiheitstage und Sparplan. Der Rest wartet, bis du ihn brauchst.')
    rechner('en/calculators/index.html', 'emergency-fund-calculator', 'Start here', '<b>New here?</b> Start with the emergency fund calculator, then freedom days and the savings plan. The rest can wait until you need it.')
    print('ok')
