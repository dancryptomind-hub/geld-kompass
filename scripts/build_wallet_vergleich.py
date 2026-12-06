#!/usr/bin/env python3
"""Hardware-Wallet-Vergleich (Ledger vs. OneKey) auf Deutsch und Englisch.

Erzeugt:
  ratgeber/hardware-wallet-vergleich/index.html        (deutsch, mit Börsen-Platz `boerse`)
  en/guides/hardware-wallet-comparison/index.html      (englisch, ohne Börse)

Fakten: nur aus Herstellerseiten, Stand 05.12.2026 (Quellen siehe QUELLEN). Preise sind Listenpreise
der Hersteller-Shops; Aktionspreise werden bewusst nicht genannt.
Danach immer: python3 scripts/csp.py
"""
import html, json, os

BASE = 'https://geld-kompass.com/'
STAND = {'de': 'Dezember 2026', 'en': 'December 2026'}
QUELLEN = [
    'https://shop.ledger.com/de/pages/hardware-wallets-comparison',
    'https://shop.ledger.com/de/products/ledger-nano-s-plus',
    'https://shop.ledger.com/de/products/ledger-flex',
    'https://www.ledger.com/blog-ledger-is-95-opensource-why-not-100',
    'https://shop.ledger.com/pages/ledger-recover',
    'https://onekey.so/products/onekey-classic-1s/',
    'https://onekey.so/products/onekey-pro-2/',
    'https://shop.onekey.so/policies/shipping-policy',
]

esc = html.escape

T = {
 'de': dict(
  path='ratgeber/hardware-wallet-vergleich/', alt='en/guides/hardware-wallet-comparison/',
  title='Hardware-Wallet-Vergleich 2026: Ledger oder OneKey?',
  h1='Hardware-Wallet-Vergleich: Ledger oder OneKey?',
  desc='Ledger und OneKey im direkten Vergleich: Modelle und Preise, Sicherheitschip, Bluetooth, offener Quellcode, App und Versand. Mit Checkliste für einen sicheren Kauf.',
  eyebrow='Ratgeber · Krypto sicher aufbewahren',
  lead='Solange deine Kryptowerte auf einer Börse liegen, hält die Börse die Schlüssel. Eine Hardware-Wallet bewahrt sie offline bei dir auf. Ledger und OneKey sind zwei der bekanntesten Anbieter. Hier siehst du die Unterschiede auf einen Blick.',
  th=('', 'Ledger', 'OneKey'),
  rows=[
   ('Firmensitz', 'Paris, Frankreich', 'Hongkong'),
   ('Modelle und Listenpreise', 'Nano S Plus 59 € · Nano X 99 € · Nano Gen5 179 € · Flex 249 € · Stax 399 €', 'Classic 1S Pure 79 US$ · Classic 1S 99 US$ · Neo 179 US$ · Pro 2 299 US$'),
   ('Sicherheitschip', 'Zertifizierter Sicherheitschip (Secure Element) in allen Modellen', 'Zertifizierter Sicherheitschip (EAL6+) in allen Modellen, im Pro 2 vier Chips'),
   ('Quellcode', 'Zum größten Teil offen; der Code auf dem Sicherheitschip ist geschlossen', 'Firmware und Apps vollständig offen'),
   ('Verbindung', 'USB-C; Bluetooth ab Nano X; NFC bei Gen5, Flex und Stax', 'USB-C und Bluetooth bei allen Modellen; NFC bei Neo und Pro 2'),
   ('Bildschirm', 'Klein und schwarz-weiß (Nano) bis großer E-Ink-Touchscreen (Flex, Stax)', 'Kleines OLED (Classic) bis großer AMOLED-Touchscreen (Neo, Pro 2)'),
   ('App', 'Ledger Wallet', 'OneKey App'),
   ('Sicherung der Wiederherstellungswörter', 'Auf Papier; optional Ledger Recover als kostenpflichtiges Abo', 'Auf Papier oder Metallplatte (KeyTag); bei Neo und Pro 2 auch geteilte Sicherung (SLIP-39)'),
   ('Versand', 'Aus Frankreich oder den USA', 'Kostenlos ab 89 US$; Zoll und Einfuhrsteuern trägt der Empfänger'),
  ],
  price_note='Listenpreise der Hersteller-Shops, Stand Dezember 2026. Ledger nennt Euro-Preise, OneKey US-Dollar-Preise. Aktionspreise und Tagespreise findest du im jeweiligen Shop.',
  sections=[
   ('Warum eine Hardware-Wallet?', 'Auf einer Börse besitzt du ein Guthaben, die eigentlichen Schlüssel verwaltet die Börse. Geht die Börse pleite, sperrt Konten oder wird gehackt, kommst du womöglich nicht mehr an dein Geld. Eine Hardware-Wallet erzeugt die Schlüssel auf dem Gerät und gibt sie nie heraus. Jede Überweisung bestätigst du am Gerät selbst.'),
   ('Ledger: viel Auswahl, großer Markt', 'Ledger bietet die breiteste Modellpalette, vom günstigen Nano S Plus bis zum Stax mit gebogenem E-Ink-Bildschirm. Der Code auf dem Sicherheitschip ist nicht öffentlich, weil der Chiphersteller das vertraglich ausschließt.'),
   ('OneKey: offen bis ins Detail', 'OneKey legt Firmware und Apps vollständig offen, jeder kann den Code prüfen und nachbauen. Bluetooth ist schon im Einstiegsmodell dabei. Die Geräte kommen aus Hongkong: Für Käufer in der EU, der Schweiz und Großbritannien können Einfuhrsteuer und Gebühren dazukommen.'),
   ('So kaufst du sicher', 'Kaufe nur direkt beim Hersteller oder über dessen offizielle Händler. Ein neues Gerät erzeugt deine Wiederherstellungswörter selbst; liegen Wörter schon im Karton, ist es Betrug. Schreib die Wörter auf Papier oder Metall, nie in ein Handy, eine Cloud oder ein Foto. Kein Support fragt dich jemals nach diesen Wörtern.'),
  ],
  partner_h='Direkt zum Hersteller',
  boerse_h='Und wenn du noch gar kein Bitcoin hast?',
  boerse_p='Gekauft wird Bitcoin meist über eine Krypto-Börse. Danach überträgst du es auf deine Hardware-Wallet.',
  faq=[
   ('Ist eine Hardware-Wallet besser als eine Börse?', 'Für die Aufbewahrung ja: Die Schlüssel liegen bei dir und nicht bei der Börse. Zum Kaufen und Verkaufen brauchst du trotzdem meist eine Börse.'),
   ('Was passiert, wenn das Gerät kaputtgeht oder verloren ist?', 'Mit deinen Wiederherstellungswörtern stellst du alles auf einem neuen Gerät wieder her, auch auf einem Gerät eines anderen Herstellers. Ohne die Wörter ist das Guthaben verloren.'),
   ('Welche ist günstiger, Ledger oder OneKey?', 'Die Einstiegsmodelle liegen nah beieinander: Ledger Nano S Plus für 59 €, OneKey Classic 1S Pure für 79 US$. Bei OneKey können für Käufer außerhalb Hongkongs Einfuhrsteuer und Gebühren dazukommen.'),
   ('Ist der Quellcode wichtig?', 'Offener Code lässt sich von unabhängigen Fachleuten prüfen. OneKey legt alles offen, Ledger den größten Teil; der Code auf dem Sicherheitschip bleibt bei Ledger geschlossen.'),
   ('Brauche ich Bluetooth?', 'Nur wenn du die Wallet mit dem Handy ohne Kabel nutzen willst. Ein Kabel gilt als die einfachere Verbindung.'),
  ],
  faq_h='Häufige Fragen',
  more_h='Passend dazu',
  more=[('/rechner/bitcoin-in-euro/', 'Bitcoin in Euro', 'Aktueller Kurs und Tabelle'), ('/rechner/inflationsrechner/', 'Inflationsrechner', 'Was dein Geld an Kaufkraft verliert'), ('/ratgeber/', 'Alle Ratgeber', 'Laufende Kosten senken und mehr')],
  disclaimer='Allgemeine Finanzbildung, keine Anlageberatung. Kryptowerte schwanken stark, ein Totalverlust ist möglich. Partner-Links sind gekennzeichnet, mehr unter <a href="/werbung/">Werbung und Partner-Links</a>.',
  sources_h='Quellen',
  crumbs=[('Geld-Kompass Pro', BASE), ('Ratgeber', BASE + 'ratgeber/')],
 ),
 'en': dict(
  path='en/guides/hardware-wallet-comparison/', alt='ratgeber/hardware-wallet-vergleich/',
  title='Hardware Wallet Comparison 2026: Ledger or OneKey?',
  h1='Hardware wallet comparison: Ledger or OneKey?',
  desc='Ledger and OneKey side by side: models and prices, secure chip, Bluetooth, open source code, app and shipping. With a checklist for buying safely.',
  eyebrow='Guide · Keeping crypto safe',
  lead='As long as your crypto sits on an exchange, the exchange holds the keys. A hardware wallet keeps them offline with you. Ledger and OneKey are two of the best-known makers. Here are the differences at a glance.',
  th=('', 'Ledger', 'OneKey'),
  rows=[
   ('Headquarters', 'Paris, France', 'Hong Kong'),
   ('Models and list prices', 'Nano S Plus $69 · Nano X $99 · Nano Gen5 $179 · Flex $249 · Stax $399', 'Classic 1S Pure $79 · Classic 1S $99 · Neo $179 · Pro 2 $299'),
   ('Secure chip', 'Certified secure element in every model', 'Certified secure chip (EAL6+) in every model, four chips in the Pro 2'),
   ('Source code', 'Mostly open; the code on the secure chip is closed', 'Firmware and apps fully open'),
   ('Connection', 'USB-C; Bluetooth from Nano X up; NFC on Gen5, Flex and Stax', 'USB-C and Bluetooth on every model; NFC on Neo and Pro 2'),
   ('Screen', 'Small monochrome (Nano) up to a large E Ink touchscreen (Flex, Stax)', 'Small OLED (Classic) up to a large AMOLED touchscreen (Neo, Pro 2)'),
   ('App', 'Ledger Wallet', 'OneKey App'),
   ('Backing up the recovery phrase', 'On paper; optional paid Ledger Recover subscription', 'On paper or a metal plate (KeyTag); split backup (SLIP-39) on Neo and Pro 2'),
   ('Shipping', 'From France or the USA', 'Free from $89; the buyer pays customs and import taxes'),
  ],
  price_note='List prices in the makers’ own shops, December 2026, in US dollars. Current offers and prices are shown in each shop.',
  sections=[
   ('Why a hardware wallet?', 'On an exchange you own a balance; the exchange manages the actual keys. If the exchange fails, freezes accounts or gets hacked, you may lose access. A hardware wallet creates the keys on the device and never lets them out. You confirm every transfer on the device itself.'),
   ('Ledger: wide range, big market', 'Ledger has the widest range, from the low-cost Nano S Plus to the Stax with its curved E Ink screen. The code on the secure chip is not public because the chip maker rules this out by contract.'),
   ('OneKey: open down to the detail', 'OneKey publishes its firmware and apps in full, so anyone can check and rebuild the code. Bluetooth comes even with the entry model. Devices ship from Hong Kong, so buyers in the UK and the EU may pay import tax and fees.'),
   ('How to buy safely', 'Buy only from the maker or its official resellers. A new device creates your recovery phrase itself; if words are already in the box, it is a scam. Write the words on paper or metal, never in a phone, a cloud or a photo. No support team will ever ask you for these words.'),
  ],
  partner_h='Go to the maker',
  boerse_h='And if you do not own any Bitcoin yet?', boerse_p='Bitcoin is usually bought on a crypto exchange. Afterwards you move it to your hardware wallet.',
  faq=[
   ('Is a hardware wallet better than an exchange?', 'For storage, yes: the keys stay with you, not with the exchange. To buy and sell you usually still need an exchange.'),
   ('What if the device breaks or gets lost?', 'With your recovery phrase you restore everything on a new device, even one from another maker. Without the phrase the funds are lost.'),
   ('Which is cheaper, Ledger or OneKey?', 'The entry models are close: Ledger Nano S Plus at $69, OneKey Classic 1S Pure at $79. OneKey ships from Hong Kong, so import tax and fees may be added.'),
   ('Does open source code matter?', 'Open code can be checked by independent experts. OneKey publishes everything, Ledger most of it; the code on Ledger’s secure chip stays closed.'),
   ('Do I need Bluetooth?', 'Only if you want to use the wallet with your phone without a cable. A cable is the simpler connection.'),
  ],
  faq_h='Frequently asked questions',
  more_h='Related',
  more=[('/en/calculators/btc-to-eur/', 'Bitcoin to euro', 'Live rate and table'), ('/en/calculators/inflation-calculator/', 'Inflation calculator', 'What your money loses in buying power'), ('/en/calculators/', 'All calculators', 'Savings, debt, retirement and more')],
  disclaimer='General financial education, not investment advice. Crypto prices swing hard and a total loss is possible. Partner links are marked, see <a href="/werbung/?lang=en">advertising and partner links</a>.',
  sources_h='Sources',
  crumbs=[('Money Compass Pro', BASE + '?lang=en'), ('Calculators', BASE + 'en/calculators/')],
 ),
}

HEADER = {
 'de': '<header class="top gk-chrome"><div class="wrap"><a class="logo" href="/"><img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="34" height="34"><b>Geld-<span>Kompass</span> <span class="pro">Pro</span></b></a><nav><a href="/rechner/">Rechner</a><a href="/ratgeber/">Ratgeber</a><a class="langsw" href="/en/guides/hardware-wallet-comparison/" hreflang="en">English</a><a class="navapp" href="/app/"><span class="l">App öffnen</span><span class="s">App</span></a></nav></div></header>',
 'en': '<header class="top gk-chrome"><div class="wrap"><a class="logo" href="/?lang=en"><img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="34" height="34"><b>Money <span>Compass</span> <span class="pro">Pro</span></b></a><nav><a href="/en/calculators/">Calculators</a><a href="/en/expat-money-app/">Expats & nomads</a><a class="langsw" href="/ratgeber/hardware-wallet-vergleich/" hreflang="de">Deutsch</a><a class="navapp" href="/app/?lang=en"><span class="l">Open app</span><span class="s">App</span></a></nav></div></header>',
}
FOOTER = {
 'de': '<footer class="gk-foot"><div class="wrap"><nav><a href="/rechner/">Rechner</a><a href="/ratgeber/">Ratgeber</a><a href="/einbinden/">Einbinden</a><a href="/auswandern-finanzen/">Auswandern</a><a href="/arbeitsbuch/">Arbeitsbuch</a><a href="/impressum/">Impressum</a><a href="/datenschutz/">Datenschutz</a><a href="/agb/">AGB</a><a href="/werbung/">Werbung</a><a href="https://geld-kompass.com/go/whatsapp/" target="_blank" rel="noopener">WhatsApp</a></nav><p>Geld-Kompass Pro · © FreedomByDan · Begleiter zum Buch „Der einfache Weg zur Finanziellen Freiheit“ · Allgemeine Finanzbildung, keine Anlage-, Steuer- oder Rechtsberatung. Alle Berechnungen sind Modellrechnungen.</p></div></footer>',
 'en': '<footer class="gk-foot"><div class="wrap"><nav><a href="/en/calculators/">Calculators</a><a href="/en/embed/">Embed</a><a href="/en/expat-money-app/">Expats & nomads</a><a href="/en/workbook/">Workbook</a><a href="/impressum/?lang=en">Legal notice</a><a href="/datenschutz/?lang=en">Privacy</a><a href="/agb/?lang=en">Terms</a><a href="/werbung/?lang=en">Advertising</a><a href="https://geld-kompass.com/go/whatsapp/" target="_blank" rel="noopener">WhatsApp</a></nav><p>Money Compass Pro · © FreedomByDan · General financial education, not investment, tax or legal advice. All calculations are model calculations.</p></div></footer>',
}

CSS = ('.wv-table{width:100%;border-collapse:collapse;font-size:.92rem;margin:4px 0 6px}'
       '.wv-table th,.wv-table td{text-align:left;vertical-align:top;padding:10px 8px;border-bottom:1px solid rgba(128,128,128,.25);hyphens:auto;-webkit-hyphens:auto;overflow-wrap:break-word}'
       '.wv-table thead th{font-size:.8rem;letter-spacing:.06em;text-transform:uppercase;color:#e3b55a}'
       '.wv-table tbody th{font-weight:700;width:24%}'
       '.wv-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}'
       '@media(max-width:640px){.wv-table{font-size:.85rem}.wv-table th,.wv-table td{padding:8px 5px}.wv-table tbody th{width:30%}}')


def page(lang):
    t = T[lang]
    url, alt = BASE + t['path'], BASE + t['alt']
    de_url = url if lang == 'de' else alt
    faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in t['faq']]}
    crumbs = t['crumbs'] + [(t['h1'], url)]
    bc_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(crumbs)]}
    art_ld = {"@context": "https://schema.org", "@type": "Article", "headline": t['h1'], "description": t['desc'],
              "inLanguage": lang, "dateModified": "2026-12-05", "mainEntityOfPage": url,
              "author": {"@type": "Organization", "name": "FreedomByDan LLC"},
              "publisher": {"@type": "Organization", "name": "Geld-Kompass Pro", "url": BASE}}
    cell = lambda s: esc(s).replace(' · ', '<br>')
    rows = ''.join('<tr><th scope="row">%s</th><td>%s</td><td>%s</td></tr>' % (esc(a), cell(b), cell(c)) for a, b, c in t['rows'])
    secs = ''.join('<h2>%s</h2><p>%s</p>' % (esc(h), esc(p)) for h, p in t['sections'])
    faq = ''.join('<details><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in t['faq'])
    more = ''.join('<a href="%s">%s<small>%s</small></a>' % (u, esc(n), esc(s)) for u, n, s in t['more'])
    src = ' · '.join('<a href="%s" rel="nofollow noopener" target="_blank">%s</a>' % (u, esc(u.split('/')[2])) for u in QUELLEN)
    boerse = ('<h2>%s</h2><p>%s</p><div data-partner="boerse" hidden></div>' % (esc(t['boerse_h']), esc(t['boerse_p']))) if t['boerse_h'] else ''
    og_locale = 'de_DE' if lang == 'de' else 'en_GB'
    img = BASE + ('screens/desktop-de.webp' if lang == 'de' else 'screens/desktop-en.webp')
    return f'''<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(t['title'])} | {'Geld-Kompass Pro' if lang == 'de' else 'Money Compass Pro'}</title><meta name="description" content="{esc(t['desc'])}">
<link rel="canonical" href="{url}"><meta name="theme-color" content="#0E1730">
<link rel="alternate" hreflang="de" href="{de_url}">
<link rel="alternate" hreflang="en" href="{url if lang == 'en' else alt}">
<link rel="alternate" hreflang="x-default" href="{de_url}">
<meta property="og:type" content="article"><meta property="og:title" content="{esc(t['h1'])}"><meta property="og:description" content="{esc(t['desc'])}"><meta property="og:url" content="{url}"><meta property="og:locale" content="{og_locale}"><meta property="og:image" content="{img}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(t['h1'])}"><meta name="twitter:description" content="{esc(t['desc'])}"><meta name="twitter:image" content="{img}">
<link rel="stylesheet" href="/rechner/rechner.css"><link rel="manifest" href="/manifest{'' if lang == 'de' else '.en'}.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png?v=3"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3">
<style>{CSS}</style>
<script type="application/ld+json">{json.dumps(art_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(bc_ld, ensure_ascii=False)}</script>
<link rel=stylesheet href=/visuals.css?v20261104a><script src=/visuals.js?v20261104a></script></head><body>
{HEADER[lang]}
<main class="wrap">
<div class="eyebrow">{esc(t['eyebrow'])}</div>
<h1>{esc(t['h1'])}</h1>
<p class="lead">{esc(t['lead'])}</p>
<section class="card" aria-label="{esc(t['h1'])}">
<div class="wv-scroll"><table class="wv-table"><thead><tr><th scope="col">{esc(t['th'][0])}</th><th scope="col">{esc(t['th'][1])}</th><th scope="col">{esc(t['th'][2])}</th></tr></thead><tbody>{rows}</tbody></table></div>
<p class="note">{esc(t['price_note'])}</p>
<div data-partner="wallet" hidden></div>
</section>
<div class="rg-body">{secs}{boerse}</div>
<h2>{esc(t['faq_h'])}</h2>{faq}
<h2>{esc(t['more_h'])}</h2><div class="more">{more}</div>
<p class="note">{esc(t['sources_h'])} ({STAND[lang]}): {src}</p>
<p class="note">{t['disclaimer']}</p>
</main>
{FOOTER[lang]}
<script src="/partner.js" defer></script>
<!-- Cloudflare Web Analytics (ohne Cookies, keine personenbezogenen Daten) --><script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{{"token": "d5b51a031e8c4e26b08ad199a6bfd2da"}}'></script>
</body></html>
'''


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    for lang in ('de', 'en'):
        p = T[lang]['path']
        os.makedirs(p, exist_ok=True)
        open(p + 'index.html', 'w').write(page(lang))
    # Einheitlicher Rahmen (Kopfzeile, Fuß, ui.css) wie bei allen öffentlichen Seiten
    import importlib.util as _ilu
    _sp = _ilu.spec_from_file_location('unify_chrome', os.path.join('scripts', 'unify_chrome.py')); _m = _ilu.module_from_spec(_sp); _sp.loader.exec_module(_m); _m.run()
    print('ok')
