#!/usr/bin/env python3
"""Öffentliche Partner-Seite (DE /partner/, EN /en/partner/) im Design der Embed-Seiten.
Rahmen (Kopf, Fuß, Stil) kommt aus den erzeugten Embed-Seiten; Zahlen stehen in tests/whitelabel-partner-page.test.mjs gegen
whitelabel-partner-policy.mjs geprüft. Aufruf: python3 scripts/build_embed.py && python3 scripts/build_partner_page.py"""
import os, re, sys, importlib.util
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)
sys.path.insert(0, str(Path(__file__).parent))
import csp as _csp
BASE = 'https://geld-kompass.com/'
MAIL = 'mailto:kontakt@geld-kompass.com?subject='

T = {
 'de': {
  'src': 'einbinden/index.html', 'out': 'partner/index.html', 'url': BASE + 'partner/', 'other': BASE + 'en/partner/',
  'redirect': '/en/partner/',
  'title': 'Partner-Programm: White-Label-Rechner empfehlen und Provision verdienen | Geld-Kompass Pro',
  'desc': 'Empfiehl die White-Label-Finanzrechner von Geld-Kompass Pro an Unternehmen und erhalte 10 bis 20 % Provision auf bezahlte Monats- und Jahresrechnungen. Persönlicher Link, 30 Tage Prüfung, monatliche Auszahlung.',
  'eb': 'Partner-Programm für Berater, Agenturen & Verlage',
  'h1': 'Empfiehl White-Label-Rechner – und verdiene mit.',
  'lead': 'Du kennst Unternehmen, die Finanzrechner in ihrer eigenen Marke auf der Website brauchen? Teile deinen persönlichen Link. Wenn dein Kontakt eine White-Label-Lizenz bezahlt, erhältst du eine Provision.',
  'cta': 'Als Partner bewerben', 'cta_sub': 'White-Label%20Partner%20Bewerbung', 'terms': 'Teilnahmebedingungen lesen', 'termsurl': '/partner-bedingungen/',
  'area': 'Zum Partnerbereich (nach Einladung)', 'areaurl': '/konto/', 'back': 'Zu den White-Label-Lizenzen', 'backurl': '/einbinden/#ebPricing',
  'why_h': 'Warum Partner werden',
  'why': [('Ein Produkt, das sich erklärt', '11 einbettbare Rechner in Deutsch und Englisch, in der Marke deines Kontakts. Du musst nichts einrichten oder betreuen.'),
          ('Faire, klare Regeln', 'Provision auf den Nettobetrag ohne Umsatzsteuer, Prüfung nach 30 Tagen, jede Buchung im Partnerbereich nachvollziehbar.'),
          ('Wächst mit dir', 'Je mehr bestätigte Neukunden, desto höher dein Satz: von 10 auf bis zu 20 Prozent.')],
  'how_h': 'So funktioniert es',
  'how': ['Bewirb dich per E-Mail mit kurzer Angabe zu dir und deinem Netzwerk. Wir antworten persönlich.',
          'Nach der Einladung bestätigst du die Teilnahmebedingungen im Partnerbereich deines Kontos.',
          'Du erhältst deinen persönlichen Link. Teile ihn mit Unternehmen, die Rechner in ihrer Marke einbinden möchten.',
          'Dein Kontakt bestellt eine Professional- oder Business-Lizenz, monatlich oder jährlich.',
          'Nach 30 Tagen ohne Erstattung oder Streitfall ist die Empfehlung bestätigt. Deine Provision wird freigegeben und monatlich ausgezahlt.'],
  'pay_h': 'Deine Provision',
  'pay_p': 'Der Satz richtet sich nach der Zahl deiner bestätigten Neukunden. Er gilt für den jeweiligen Abschluss und wird nicht rückwirkend geändert.',
  'tier_cols': ('Bestätigte Neukunden', 'Provisionssatz'), 'tiers': [('1–4', '10 %'), ('5–9', '12 %'), ('10–19', '15 %'), ('20–39', '18 %'), ('ab 40', '20 %')],
  'rules_h': 'Was zählt – Monat und Jahr',
  'rules': ['<b>Monatslizenz:</b> deine ersten 3 bezahlten Monatsrechnungen je Neukunde.',
            '<b>Jahreslizenz:</b> die erste bezahlte Jahresrechnung.',
            '<b>Lebenslange Provision:</b> für ausgewählte Partner auf Anfrage. Dann zählt jede bezahlte Rechnung, solange der Kunde zahlt. Wir entscheiden das je Partner; ein Anspruch besteht nicht.',
            'Grundlage ist immer der bezahlte Nettobetrag ohne Umsatzsteuer.'],
  'ex_h': 'Beispiele mit 10 %',
  'ex': [('Professional, monatlich', '3 × 79 € = 237 €', '23,70 € insgesamt'), ('Professional, jährlich', '899 €', '89,90 €'), ('Business, monatlich', '3 × 199 € = 597 €', '59,70 € insgesamt'), ('Business, jährlich', '2.199 €', '219,90 €')],
  'ex_cols': ('Lizenz', 'Bezahlter Betrag', 'Deine Provision'),
  'ex_note': 'Beispiele zeigen die Rechenweise. Maßgeblich sind der tatsächlich bezahlte Betrag und die Teilnahmebedingungen.',
  'fair_h': 'Gut zu wissen',
  'fair': ['Erstattungen und Streitfälle werden bei der Provision zurückgebucht.',
           'Pro Unternehmen zählt eine Empfehlung, die erste gültige. Eigene Käufe und Bestandskunden zählen nicht.',
           'Die Auszahlung erfolgt monatlich, manuell und auf Rechnung des Partners; der Betrag steht vorher im Partnerbereich.',
           'Das Programm richtet sich an Unternehmen und Selbstständige (B2B).'],
  'faq_h': 'Häufige Fragen',
  'faq': [('Kostet die Teilnahme etwas?', 'Nein. Die Teilnahme ist kostenlos.'),
          ('Wer kann Partner werden?', 'Berater, Agenturen, Verlage, Blogs und andere Unternehmer mit Kontakt zu Firmen, die Finanzrechner einbinden möchten. Die Aufnahme erfolgt per Einladung nach Bewerbung.'),
          ('Wann sehe ich meine Provision?', 'Sobald dein Kontakt die erste Rechnung bezahlt hat, erscheint die Buchung als vorgemerkt in deinem Partnerbereich. Nach den 30 Tagen Prüfung wird sie freigegeben.'),
          ('Wo finde ich meinen Link?', 'Im Partnerbereich deines Kontos, nachdem du die Teilnahmebedingungen bestätigt hast.')],
  'foot_cta': 'Bereit? Schreib uns kurz, wer du bist und wen du erreichst.',
 },
 'en': {
  'src': 'en/embed/index.html', 'out': 'en/partner/index.html', 'url': BASE + 'en/partner/', 'other': BASE + 'partner/',
  'redirect': '/partner/',
  'title': 'Partner programme: refer white-label calculators and earn commission | Money Compass Pro',
  'desc': 'Refer the white-label finance calculators of Money Compass Pro to businesses and earn 10 to 20% commission on paid monthly and annual invoices. Personal link, 30-day review, monthly payout.',
  'eb': 'Partner programme for advisers, agencies & publishers',
  'h1': 'Refer white-label calculators – and earn with them.',
  'lead': 'Do you know businesses that want finance calculators in their own brand on their website? Share your personal link. When your contact pays for a white-label licence, you earn a commission.',
  'cta': 'Apply as a partner', 'cta_sub': 'White-Label%20Partner%20Application', 'terms': 'Read the participation terms', 'termsurl': '/partner-bedingungen/?lang=en',
  'area': 'Go to the partner area (by invitation)', 'areaurl': '/konto/?lang=en', 'back': 'See white-label licences', 'backurl': '/en/embed/#ebPricing',
  'why_h': 'Why become a partner',
  'why': [('A product that explains itself', '11 embeddable calculators in English and German, in your contact’s own brand. You set up and support nothing.'),
          ('Fair, clear rules', 'Commission on the net amount excluding VAT, review after 30 days, every booking traceable in your partner area.'),
          ('Grows with you', 'The more confirmed new customers, the higher your rate: from 10 up to 20 percent.')],
  'how_h': 'How it works',
  'how': ['Apply by email with a short note about you and your network. We reply personally.',
          'After the invitation you confirm the participation terms in the partner area of your account.',
          'You receive your personal link. Share it with businesses that want calculators in their own brand.',
          'Your contact orders a Professional or Business licence, monthly or annual.',
          'After 30 days without a refund or dispute the referral is confirmed. Your commission is released and paid out monthly.'],
  'pay_h': 'Your commission',
  'pay_p': 'Your rate depends on your number of confirmed new customers. It applies to that deal and is never changed retroactively.',
  'tier_cols': ('Confirmed new customers', 'Commission rate'), 'tiers': [('1–4', '10%'), ('5–9', '12%'), ('10–19', '15%'), ('20–39', '18%'), ('40+', '20%')],
  'rules_h': 'What counts – monthly and annual',
  'rules': ['<b>Monthly licence:</b> your first 3 paid monthly invoices per new customer.',
            '<b>Annual licence:</b> the first paid annual invoice.',
            '<b>Lifetime commission:</b> for selected partners on request. Every paid invoice then counts for as long as the customer keeps paying. We decide this per partner; there is no entitlement.',
            'The basis is always the paid net amount excluding VAT.'],
  'ex_h': 'Examples at 10%',
  'ex': [('Professional, monthly', '3 × €79 = €237', '€23.70 in total'), ('Professional, annual', '€899', '€89.90'), ('Business, monthly', '3 × €199 = €597', '€59.70 in total'), ('Business, annual', '€2,199', '€219.90')],
  'ex_cols': ('Licence', 'Amount paid', 'Your commission'),
  'ex_note': 'Examples show how the calculation works. The amount actually paid and the participation terms are what counts.',
  'fair_h': 'Good to know',
  'fair': ['Refunds and disputes are deducted from the commission.',
           'One referral counts per company, the first valid one. Your own purchases and existing customers do not count.',
           'Payout is monthly, manual and against the partner’s invoice; the amount is shown in your partner area beforehand.',
           'The programme is for businesses and self-employed professionals (B2B).'],
  'faq_h': 'Frequently asked questions',
  'faq': [('Does it cost anything to take part?', 'No. Participation is free of charge.'),
          ('Who can become a partner?', 'Advisers, agencies, publishers, blogs and other business owners with contacts who want to embed finance calculators. Entry is by invitation after you apply.'),
          ('When do I see my commission?', 'As soon as your contact has paid the first invoice, the booking appears as pending in your partner area. It is released after the 30-day review.'),
          ('Where do I find my link?', 'In the partner area of your account, after you have confirmed the participation terms.')],
  'foot_cta': 'Ready? Tell us briefly who you are and whom you reach.',
 }}

def esc(s): return s.replace('&', '&amp;')

def main_html(t, lang):
    en = lang == 'en'
    mail = MAIL + t['cta_sub']
    cards = ''.join(f'<div><h3>{h}</h3><p>{p}</p></div>' for h, p in t['why'])
    steps = ''.join(f'<li>{s}</li>' for s in t['how'])
    tiers = ''.join(f'<tr><td>{a}</td><td class="num">{b}</td></tr>' for a, b in t['tiers'])
    rules = ''.join(f'<li>{r}</li>' for r in t['rules'])
    ex = ''.join(f'<tr><td>{a}</td><td>{b}</td><td class="num">{c}</td></tr>' for a, b, c in t['ex'])
    fair = ''.join(f'<li>{f}</li>' for f in t['fair'])
    faq = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in t['faq'])
    tc, ec = t['tier_cols'], t['ex_cols']
    return f'''<main class="wrap">
<div class="eyebrow">{t['eb']}</div>
<h1>{t['h1']}</h1>
<p class="lead">{t['lead']}</p>
<p class="eb-pt-actions"><a class="eb-cta" href="{mail}" data-partner-apply>{t['cta']}</a> <a class="eb-pt-link" href="{t['termsurl']}">{t['terms']}</a></p>
<h2>{t['why_h']}</h2>
<div class="eb-tiers eb-pt-cards">{cards}</div>
<h2>{t['how_h']}</h2>
<ol class="eb-steps">{steps}</ol>
<h2 id="provision">{t['pay_h']}</h2>
<p>{t['pay_p']}</p>
<div class="eb-pt-table"><table><thead><tr><th>{tc[0]}</th><th class="num">{tc[1]}</th></tr></thead><tbody>{tiers}</tbody></table></div>
<h3>{t['rules_h']}</h3>
<ul class="eb-pt-list">{rules}</ul>
<h3>{t['ex_h']}</h3>
<div class="eb-pt-table"><table><thead><tr><th>{ec[0]}</th><th>{ec[1]}</th><th class="num">{ec[2]}</th></tr></thead><tbody>{ex}</tbody></table></div>
<p class="eb-pt-note">{t['ex_note']}</p>
<div class="eb-risk"><b>{t['fair_h']}</b><ul class="eb-pt-list">{fair}</ul></div>
<h2>{t['faq_h']}</h2>{faq}
<div class="eb-lic eb-pt-end"><b>{t['foot_cta']}</b><br><a class="eb-cta" href="{mail}">{t['cta']}</a> <a class="eb-pt-link" href="{t['termsurl']}">{t['terms']}</a> · <a class="eb-pt-link" href="{t['areaurl']}">{t['area']}</a> · <a class="eb-pt-link" href="{t['backurl']}">{t['back']}</a></div>
</main>'''

CSS = '.eb-pt-actions{margin:18px 0 8px}.eb-pt-actions .eb-cta,.eb-pt-end .eb-cta{display:inline-flex;width:auto;padding-left:22px;padding-right:22px}.eb-pt-link{margin-left:10px;font-weight:700}.eb-pt-cards p{margin:6px 0 0}.eb-pt-table{overflow-x:auto;margin:10px 0}.eb-pt-table table{width:100%;border-collapse:collapse}.eb-pt-table th,.eb-pt-table td{padding:9px 12px;border-bottom:1px solid var(--line);text-align:left}.eb-pt-table .num{text-align:right;white-space:nowrap}.eb-pt-list{margin:8px 0 4px;padding-left:20px;line-height:1.6}.eb-pt-note{font-size:.9rem;opacity:.85}.eb-pt-end{margin-top:26px}@media(max-width:600px){.eb-pt-link{display:inline-block;margin:10px 10px 0 0}}'

def build(lang):
    t = T[lang]
    s = Path(t['src']).read_text()
    s = re.sub(r'<title>.*?</title>', lambda m: f"<title>{esc(t['title'])}</title>", s, count=1, flags=re.S)
    s = re.sub(r'<meta name="description" content="[^"]*">', lambda m: f'<meta name="description" content="{t["desc"]}">', s, count=1)
    for prop in ('og:title', 'og:description'):
        v = t['title'] if prop == 'og:title' else t['desc']
        s = re.sub(rf'<meta property="{prop}" content="[^"]*">', lambda m: f'<meta property="{prop}" content="{v}">', s, count=1)
    for name in ('twitter:title', 'twitter:description'):
        v = t['title'] if name == 'twitter:title' else t['desc']
        s = re.sub(rf'<meta name="{name}" content="[^"]*">', lambda m: f'<meta name="{name}" content="{v}">', s, count=1)
    s = re.sub(r'<meta property="og:url" content="[^"]*">', f'<meta property="og:url" content="{t["url"]}">', s, count=1)
    de, en = (BASE + 'partner/', BASE + 'en/partner/')
    s = re.sub(r'<link rel="canonical" href="[^"]*"><link rel="alternate" hreflang="de" href="[^"]*"><link rel="alternate" hreflang="en" href="[^"]*"><link rel="alternate" hreflang="x-default" href="[^"]*">',
               f'<link rel="canonical" href="{t["url"]}"><link rel="alternate" hreflang="de" href="{de}"><link rel="alternate" hreflang="en" href="{en}"><link rel="alternate" hreflang="x-default" href="{de}">', s, count=1)
    ld = '{"@context": "https://schema.org", "@type": "WebPage", "name": %s, "url": "%s", "inLanguage": "%s", "description": %s}' % (
        __import__('json').dumps(t['h1'], ensure_ascii=False), t['url'], lang, __import__('json').dumps(t['desc'], ensure_ascii=False))
    s = re.sub(r'<script type="application/ld\+json">.*?</script>', lambda m: f'<script type="application/ld+json">{ld}</script>', s, count=1, flags=re.S)
    # Sprachweiterleitung auf die Partner-Seiten statt auf die Embed-Seiten
    s = re.sub(r"location\.replace\('[^']*'\+location\.search", f"location.replace('{t['redirect']}'+location.search", s, count=1)
    # Hauptteil ersetzen, Kauf-/Rechner-Skripte entfernen
    i, j = s.index('<main'), s.index('</main>') + len('</main>')
    s = s[:i] + main_html(t, lang) + s[j:]
    s = re.sub(r'<script src="/(?:billing-config|crypto-pay|assets/supabase|konto/config)[^>]*></script>\n?', '', s)
    s = re.sub(r'<script type="module" src="/whitelabel-pricing\.js[^>]*></script>\n?', '', s)
    s = re.sub(r'<script src="/embed\.js"></script>\n?', '', s)
    s = re.sub(r'<script>\(function\(\)\{var C=\[\[.*?</script>\n?', '', s, flags=re.S)
    s = s.replace('</style>', CSS + '</style>', 1)
    out = Path(t['out']); out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(s)

for lang in ('de', 'en'): build(lang)
spec = importlib.util.spec_from_file_location('unify_chrome', Path(__file__).parent / 'unify_chrome.py'); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
for rel in ('partner/index.html', 'en/partner/index.html'):
    p = Path(rel); m.process(str(p.resolve())); p.write_text(_csp.build(rel, p.read_text()))
print('ok')
