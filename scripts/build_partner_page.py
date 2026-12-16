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
  'title': 'Partner-Programm: Geld-Kompass empfehlen und Provision verdienen | Geld-Kompass Pro',
  'desc': 'Empfiehl Geld-Kompass Plus und die White-Label-Rechner und verdiene Provision. Bis zu 20 % Provision. Ohne Vorwissen startklar: persönlicher Link, klare Regeln, 30 Tage Prüfung, monatliche Abrechnung.',
  'eb': 'Partner-Programm · auch für Einsteiger',
  'h1': 'Empfiehl Geld-Kompass – und verdiene mit.',
  'lead': 'Du brauchst kein Vorwissen, um zu starten. Du bekommst einen persönlichen Link und teilst ihn dort, wo dir Menschen zuhören: im Freundeskreis, in sozialen Netzen, auf deinem Blog oder im Kundengespräch. Kauft jemand über deinen Link, bekommst du eine Provision. Kasse, Rechnung und Support übernehmen wir.',
  'cta': 'Als Partner bewerben', 'cta_sub': 'White-Label%20Partner%20Bewerbung', 'terms': 'Teilnahmebedingungen lesen', 'termsurl': '/partner-bedingungen/',
  'area': 'Zum Partnerbereich (nach Einladung)', 'areaurl': '/konto/', 'back': 'Zu den White-Label-Lizenzen', 'backurl': '/einbinden/#ebPricing',
  'prod_h': 'Zwei Produkte, die du empfehlen kannst',
  'prod': [('Geld-Kompass Plus und Max', 'Plus ist der Einstieg: Nomaden-Modus, Verhaltens-Audit, Kursalarme. Max ist das Hauptpaket: dazu Freiheits-Report, Stresstest, Entnahmeplan, Steuer-Cockpit und Dividendenkalender.', 'Plus 5,99 € pro Monat oder 49 € pro Jahr · Max 12,99 € oder 99 €', 'Bis zu 20 % Provision, die Stufen siehst du unten.'),
           ('White-Label-Rechner', 'Für Unternehmen, Berater und Blogs: 11 einbettbare Finanzrechner in der eigenen Marke, DE und EN.', 'ab 79 € pro Monat oder 899 € pro Jahr', 'Bis zu 20 % Provision, freigeschaltet ab Stufe 3.')],
  'why_h': 'Warum Partner werden',
  'why': [('Einfacher Start', 'Kein Vorwissen, keine Technik. Link teilen genügt.'),
          ('Klare Regeln', 'Provision auf den Nettobetrag ohne Umsatzsteuer, Prüfung nach 30 Tagen, jede Buchung im Partnerbereich nachvollziehbar.'),
          ('Wächst mit dir', 'Je mehr aktive Kunden du hast, desto höher dein Satz: bis zu 20 Prozent Provision, die Stufen siehst du unten.')],
  'how_h': 'So funktioniert es',
  'how': ['Bewirb dich mit dem Formular. Schreib kurz, wer du bist und wen du erreichst. Erfahrung ist keine Voraussetzung.',
          'Nach der Einladung bestätigst du die Teilnahmebedingungen im Partnerbereich deines Kontos.',
          'Du erhältst deinen persönlichen Link und teilst ihn.',
          'Jemand bestellt über deinen Link, bei den White-Label-Rechnern monatlich oder jährlich.',
          'Nach 30 Tagen ohne Erstattung oder Streitfall ist die Empfehlung bestätigt. Deine Provision wird freigegeben und monatlich ausgezahlt.'],
  'pay_h': 'Deine Provision und deine Stufen',
  'pay_p': 'Du startest mit dem App-Abo. Der Satz richtet sich nach der Zahl deiner aktiven Kunden, also der Kunden, deren bezahlter Zugang läuft (App-Abo einschließlich 5-/10-Jahres-Paketen und White-Label zählen zusammen; Arbeitsbuch und Freiheits-Report bringen Provision, aber keine Stufenpunkte). Er gilt für den jeweiligen Abschluss und wird nicht rückwirkend geändert. White-Label empfiehlst du ab Stufe 3.',
  'tier_cols': ('Stufe · aktive Kunden', 'Provisionssatz'), 'tiers': [('Stufe 1 · 1–25', '10 %'), ('Stufe 2 · 26–50', '12 %'), ('Stufe 3 · 51–100', '15 %'), ('Stufe 4 · 101–250', '18 %'), ('Stufe 5 · ab 251', '20 %')],
  'rules_h': 'Was zählt – Monat und Jahr',
  'rules': ['<b>Monatsabo (App oder White-Label):</b> deine ersten 3 bezahlten Monatsrechnungen je Neukunde.',
            '<b>Jahresabo:</b> die erste bezahlte Jahresrechnung.',
            '<b>5- und 10-Jahres-Pakete, Arbeitsbuch und Freiheits-Report:</b> einmalig auf den Netto-Kaufbetrag nach Abzug von Umsatzsteuer und Zahlungsgebühr, freigegeben nach 30 Tagen Prüfung; bei Erstattung oder Widerruf entfällt sie.',
            '<b>Stufen 1 und 2:</b> du empfiehlst das App-Abo. <b>Ab Stufe 3</b> kommen die White-Label-Rechner dazu.',
            'Grundlage ist immer der bezahlte Nettobetrag ohne Umsatzsteuer.'],
  'ex_h': 'Beispiele bei Stufe 3 (15 %, ab 51 aktiven Kunden)',
  'ex': [('Plus, monatlich', '3 × 5,99 € = 17,97 €', '2,70 € insgesamt'), ('Plus, jährlich', '49 €', '7,35 €'), ('Max, monatlich', '3 × 12,99 € = 38,97 €', '5,85 € insgesamt'), ('Max, jährlich', '99 €', '14,85 €'), ('Professional, monatlich', '3 × 79 € = 237 €', '35,55 € insgesamt'), ('Professional, jährlich', '899 €', '134,85 €'), ('Business, monatlich', '3 × 199 € = 597 €', '89,55 € insgesamt'), ('Business, jährlich', '2.199 €', '329,85 €')],
  'ex_cols': ('Lizenz', 'Bezahlter Betrag', 'Deine Provision'),
  'ex_note': 'Beispielrechnung, kein Einkommensversprechen. Die Beträge gelten für Kunden, die du gewinnst, während du 51 bis 100 aktive Kunden hast; bis 25 aktive Kunden gelten 10 %, bis 50 gelten 12 %. Maßgeblich sind der tatsächlich bezahlte Betrag und die Teilnahmebedingungen.',
  'fair_h': 'Gut zu wissen',
  'fair': ['Erstattungen und Streitfälle werden bei der Provision zurückgebucht.',
           'Pro Kunde zählt eine Empfehlung, die erste gültige. Eigene Käufe und Bestandskunden zählen nicht.',
           'Die Abrechnung erfolgt monatlich ab 25 Provision, die Auszahlung über unseren Zahlungspartner Stripe. Der Betrag steht vorher im Partnerbereich, dort siehst du auch, wo eine Auszahlung verfügbar ist. Einzelheiten stehen in den Teilnahmebedingungen.'],
  'faq_h': 'Häufige Fragen',
  'faq': [('Brauche ich Vorkenntnisse?', 'Nein. Du kannst ohne Vorwissen starten. Du teilst deinen Link, den Rest erledigen wir.'),
          ('Kostet die Teilnahme etwas?', 'Nein. Die Teilnahme ist kostenlos.'),
          ('Wer kann Partner werden?', 'Einsteiger und Quereinsteiger ebenso wie Berater, Agenturen, Verlage und Blogs. Die Aufnahme erfolgt per Einladung nach Bewerbung.'),
          ('Wann sehe ich meine Provision?', 'Sobald dein Kontakt die erste Rechnung bezahlt hat, erscheint die Buchung als vorgemerkt in deinem Partnerbereich. Nach den 30 Tagen Prüfung wird sie freigegeben.'),
          ('Wo finde ich meinen Link?', 'Im Partnerbereich deines Kontos, nachdem du die Teilnahmebedingungen bestätigt hast.')],
  'foot_cta': 'Bereit? Schreib uns kurz, wer du bist und wen du erreichst.',
  'calc_h': 'Beispielrechnung: Was wäre möglich?', 'calc_p': 'Stell ein, wie viele Empfehlungen du dir vorstellst. Die Rechnung nutzt unsere echten Preise und Provisionssätze.',
 },
 'en': {
  'src': 'en/embed/index.html', 'out': 'en/partner/index.html', 'url': BASE + 'en/partner/', 'other': BASE + 'partner/',
  'redirect': '/partner/',
  'title': 'Partner programme: refer Money Compass and earn commission | Money Compass Pro',
  'desc': 'Refer Money Compass Plus and the white-label calculators and earn commission. Up to 20% commission. No experience needed: personal link, clear rules, 30-day review, monthly statements.',
  'eb': 'Partner programme · beginners welcome',
  'h1': 'Refer Money Compass – and earn with it.',
  'lead': 'You do not need any experience to start. You get a personal link and share it where people listen to you: friends, social media, your blog or client conversations. When someone buys through your link, you earn a commission. We handle checkout, invoicing and support.',
  'cta': 'Apply as a partner', 'cta_sub': 'White-Label%20Partner%20Application', 'terms': 'Read the participation terms', 'termsurl': '/partner-bedingungen/?lang=en',
  'area': 'Go to the partner area (by invitation)', 'areaurl': '/konto/?lang=en', 'back': 'See white-label licences', 'backurl': '/en/embed/#ebPricing',
  'prod_h': 'Two products you can refer',
  'prod': [('Money Compass Plus and Max', 'Plus is the starter: nomad mode, behaviour audit, price alerts. Max is the main package: it adds the freedom report, stress test, withdrawal plan, tax cockpit and dividend calendar.', 'Plus €5.99 per month or €49 per year · Max €12.99 or €99', 'Up to 20% commission, see the tiers below.'),
           ('White-label calculators', 'For businesses, advisers and blogs: 11 embeddable finance calculators in their own brand, English and German.', 'from €79 per month or €899 per year', 'Up to 20% commission, unlocked from tier 3.')],
  'why_h': 'Why become a partner',
  'why': [('Easy start', 'No experience, no technology. Sharing your link is enough.'),
          ('Clear rules', 'Commission on the net amount excluding VAT, review after 30 days, every booking traceable in your partner area.'),
          ('Grows with you', 'The more active customers you have, the higher your rate: up to 20 percent commission, see the tiers below.')],
  'how_h': 'How it works',
  'how': ['Apply with the form. Tell us briefly who you are and whom you reach. Experience is not required.',
          'After the invitation you confirm the participation terms in the partner area of your account.',
          'You receive your personal link and share it.',
          'Someone orders through your link, for the white-label calculators monthly or annual.',
          'After 30 days without a refund or dispute the referral is confirmed. Your commission is released and paid out monthly.'],
  'pay_h': 'Your commission and your tiers',
  'pay_p': 'You start with the app plan. Your rate depends on your number of active customers, meaning customers whose paid access is running (app plan including 5-/10-year packages and white-label count together; the workbook and the Freedom Report earn commission but no tier points). It applies to that deal and is never changed retroactively. You refer white-label from tier 3.',
  'tier_cols': ('Tier · active customers', 'Commission rate'), 'tiers': [('Tier 1 · 1–25', '10%'), ('Tier 2 · 26–50', '12%'), ('Tier 3 · 51–100', '15%'), ('Tier 4 · 101–250', '18%'), ('Tier 5 · 251+', '20%')],
  'rules_h': 'What counts – monthly and annual',
  'rules': ['<b>Monthly plan (app or white-label):</b> your first 3 paid monthly invoices per new customer.',
            '<b>Annual plan:</b> the first paid annual invoice.',
            '<b>5- and 10-year packages, workbook and Freedom Report:</b> once on the net purchase amount after VAT and payment fee, released after the 30-day review; it lapses on refund or withdrawal.',
            '<b>Tiers 1 and 2:</b> you refer the app plan. <b>From tier 3</b> the white-label calculators are added.',
            'The basis is always the paid net amount excluding VAT.'],
  'ex_h': 'Examples at tier 3 (15%, from 51 active customers)',
  'ex': [('Plus, monthly', '3 × €5.99 = €17.97', '€2.70 in total'), ('Plus, annual', '€49', '€7.35'), ('Max, monthly', '3 × €12.99 = €38.97', '€5.85 in total'), ('Max, annual', '€99', '€14.85'), ('Professional, monthly', '3 × €79 = €237', '€35.55 in total'), ('Professional, annual', '€899', '€134.85'), ('Business, monthly', '3 × €199 = €597', '€89.55 in total'), ('Business, annual', '€2,199', '€329.85')],
  'ex_cols': ('Licence', 'Amount paid', 'Your commission'),
  'ex_note': 'Illustrative calculation, not an income promise. The amounts apply to customers you win while you have 51 to 100 active customers; up to 25 active customers the rate is 10%, up to 50 it is 12%. The amount actually paid and the participation terms are what counts.',
  'fair_h': 'Good to know',
  'fair': ['Refunds and disputes are deducted from the commission.',
           'One referral counts per customer, the first valid one. Your own purchases and existing customers do not count.',
           'Statements are issued monthly from 25 in commission and paid out through our payment partner Stripe. The amount is shown in your partner area beforehand, where you can also see where a payout is available. Details are in the participation terms.'],
  'faq_h': 'Frequently asked questions',
  'faq': [('Do I need experience?', 'No. You can start without any background. You share your link, we do the rest.'),
          ('Does it cost anything to take part?', 'No. Participation is free of charge.'),
          ('Who can become a partner?', 'Beginners and career changers as well as advisers, agencies, publishers and blogs. Entry is by invitation after you apply.'),
          ('When do I see my commission?', 'As soon as your contact has paid the first invoice, the booking appears as pending in your partner area. It is released after the 30-day review.'),
          ('Where do I find my link?', 'In the partner area of your account, after you have confirmed the participation terms.')],
  'foot_cta': 'Ready? Tell us briefly who you are and whom you reach.',
  'calc_h': 'Example calculation: what could be possible?', 'calc_p': 'Set how many referrals you have in mind. The calculation uses our real prices and commission rates.',
 }}

CHANNELS = ['instagram', 'tiktok', 'youtube', 'facebook', 'x', 'linkedin', 'telegram', 'whatsapp', 'blog', 'newsletter', 'friends', 'clients', 'other']
APPLY = {
 'de': {'h': 'Jetzt als Partner bewerben', 'p': 'Anfänger sind ausdrücklich willkommen. Du brauchst keine Webseite und keine Erfahrung. Wir melden uns in der Regel innerhalb weniger Tage.',
        'name': 'Dein Name', 'email': 'Deine E-Mail-Adresse', 'country': 'Dein Land', 'country_ph': 'Bitte wählen', 'lang': 'Sprache für unseren Kontakt',
        'channels': 'Wo willst du empfehlen? (mindestens eins)', 'social': 'Link zu deinem Social-Media-Profil (oder mehrere)', 'social_ph': 'z. B. https://instagram.com/deinname',
        'website': 'Deine Webseite (optional)', 'pitch': 'Wie willst du Kunden gewinnen? (optional)', 'pitch_ph': 'Ein paar Sätze reichen. Wenn du noch keinen Plan hast, ist das in Ordnung.',
        'hint': 'Mindestens ein Profil-Link oder eine Webseite, damit wir uns einen Eindruck machen können.',
        'consent': 'Ich habe die <a href="/datenschutz/">Datenschutzerklärung</a> und die <a href="/partner-bedingungen/">Teilnahmebedingungen</a> gelesen. Meine Angaben dürfen zur Prüfung meiner Bewerbung gespeichert werden.',
        'send': 'Bewerbung abschicken', 'ok': 'Danke! Deine Bewerbung ist angekommen. Wir haben dir eine Bestätigung per E-Mail geschickt und melden uns bald.',
        'channel': {'instagram': 'Instagram', 'tiktok': 'TikTok', 'youtube': 'YouTube', 'facebook': 'Facebook', 'x': 'X (Twitter)', 'linkedin': 'LinkedIn', 'telegram': 'Telegram', 'whatsapp': 'WhatsApp-Gruppe', 'blog': 'Blog oder Webseite', 'newsletter': 'Newsletter', 'friends': 'Freunde und Bekannte', 'clients': 'Beratung und Kundengespräche', 'other': 'Anderes'}},
 'en': {'h': 'Apply as a partner', 'p': 'Beginners are explicitly welcome. You do not need a website or any experience. We usually get back to you within a few days.',
        'name': 'Your name', 'email': 'Your email address', 'country': 'Your country', 'country_ph': 'Please choose', 'lang': 'Language for our contact',
        'channels': 'Where will you recommend? (at least one)', 'social': 'Link to your social media profile (or several)', 'social_ph': 'e.g. https://instagram.com/yourname',
        'website': 'Your website (optional)', 'pitch': 'How do you plan to win customers? (optional)', 'pitch_ph': 'A few sentences are enough. If you have no plan yet, that is fine.',
        'hint': 'At least one profile link or a website, so we can get an impression.',
        'consent': 'I have read the <a href="/datenschutz/?lang=en">privacy policy</a> and the <a href="/partner-bedingungen/?lang=en">participation terms</a>. My details may be stored to review my application.',
        'send': 'Send application', 'ok': 'Thank you! Your application has arrived. We sent you a confirmation by email and will get back to you soon.',
        'channel': {'instagram': 'Instagram', 'tiktok': 'TikTok', 'youtube': 'YouTube', 'facebook': 'Facebook', 'x': 'X (Twitter)', 'linkedin': 'LinkedIn', 'telegram': 'Telegram', 'whatsapp': 'WhatsApp group', 'blog': 'Blog or website', 'newsletter': 'Newsletter', 'friends': 'Friends and family', 'clients': 'Advice and client conversations', 'other': 'Other'}},
}

def apply_html(lang):
    a = APPLY[lang]
    ch = ''.join(f'<label class="eb-ap-ch"><input type="checkbox" name="channels" value="{c}"><span>{a["channel"][c]}</span></label>' for c in CHANNELS)
    return f"""<section id="apply" class="card eb-ap" aria-labelledby="apH" data-lang="{lang}"><h2 id="apH" class="gk-i gk-i-rocket" style="margin-top:0">{a['h']}</h2><p>{a['p']}</p>
<form id="apForm" novalidate autocomplete="on"><div class="eb-ap-grid">
<label>{a['name']}<input id="apName" name="name" type="text" autocomplete="name" maxlength="120" required></label>
<label>{a['email']}<input id="apEmail" name="email" type="email" autocomplete="email" maxlength="200" required></label>
<label>{a['country']}<select id="apCountry" name="country" required><option value="">{a['country_ph']}</option></select></label>
<label>{a['lang']}<select id="apLang" name="lang"><option value="de"{' selected' if lang == 'de' else ''}>Deutsch</option><option value="en"{' selected' if lang == 'en' else ''}>English</option><option value="ru">Русский</option></select></label>
</div>
<fieldset class="eb-ap-ch-set"><legend>{a['channels']}</legend><div class="eb-ap-chs">{ch}</div></fieldset>
<label>{a['social']}<textarea id="apSocial" name="social_links" rows="2" maxlength="1000" placeholder="{a['social_ph']}"></textarea></label>
<label>{a['website']}<input id="apWebsite" name="website" type="text" inputmode="url" maxlength="300" placeholder="https://"></label>
<p class="eb-pt-note">{a['hint']}</p>
<label>{a['pitch']}<textarea id="apPitch" name="pitch" rows="3" maxlength="1500" placeholder="{a['pitch_ph']}"></textarea></label>
<div class="eb-ap-trap" aria-hidden="true"><label>Website<input id="apTrap" name="homepage_url" type="text" tabindex="-1" autocomplete="off"></label></div>
<label class="eb-ap-consent"><input id="apConsent" name="consent" type="checkbox" required><span>{a['consent']}</span></label>
<p id="apMsg" class="eb-ap-msg" role="alert" aria-live="polite"></p>
<button id="apSend" type="submit" class="eb-btn gk-i gk-i-rocket">{a['send']}</button>
</form><p id="apOk" class="eb-ap-ok" role="status" hidden>{a['ok']}</p></section>"""

APPLY_CSS = '.eb-ap form{display:grid;gap:14px}.eb-ap label{display:block;font-weight:600}.eb-ap input[type=text],.eb-ap input[type=email],.eb-ap select,.eb-ap textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--card2);color:var(--ink);font:inherit;font-size:16px}.eb-ap textarea{resize:vertical;min-height:64px}.eb-ap-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.eb-ap fieldset{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0;min-width:0}.eb-ap legend{font-weight:700;padding:0 6px}.eb-ap-chs{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px 12px}.eb-ap-ch{display:flex!important;align-items:center;gap:9px;font-weight:500!important;padding:6px 4px}.eb-ap-ch input,.eb-ap-consent input{width:20px;height:20px;flex:none;margin:0;accent-color:var(--gold)}.eb-ap-consent{display:flex!important;align-items:flex-start;gap:10px;font-weight:500!important}.eb-ap-consent a{color:var(--gold)}.eb-ap-trap{position:absolute;left:-10000px;top:auto;width:1px;height:1px;overflow:hidden}.eb-ap-msg{min-height:1.4em;margin:0;color:#ff9b8f;font-weight:600}.eb-ap-ok{padding:14px 16px;border-radius:12px;border:1px solid rgba(91,199,160,.6);background:rgba(91,199,160,.12);font-weight:600}.eb-ap .eb-btn{width:auto;margin-top:0;padding:13px 24px;display:inline-flex;align-items:center;gap:.5em}.eb-ap button{justify-self:start;cursor:pointer;border:0;font:inherit;font-weight:800}.eb-ap input.bad,.eb-ap select.bad,.eb-ap textarea.bad,.eb-ap fieldset.bad{border-color:#ff9b8f}@media(max-width:640px){.eb-ap-grid{grid-template-columns:1fr}.eb-ap button{justify-self:stretch}}'

def esc(s): return s.replace('&', '&amp;')

def main_html(t, lang):
    mail = MAIL + t['cta_sub']
    pic = ['phone', 'shield']
    wic = ['rocket', 'shield', 'coins']
    assert len(t['prod']) == len(pic) and len(t['why']) == len(wic), 'Symbole je Karte'
    prods = ''.join(f'<div><h3><span class="gk-chip gk-i-{ic}" aria-hidden="true"></span>{h}</h3><p>{d}</p><div class="eb-price">{pr}</div><p class="eb-subprice">{c}</p></div>' for (h, d, pr, c), ic in zip(t['prod'], pic))
    cards = ''.join(f'<div><h3><span class="gk-chip gk-i-{ic}" aria-hidden="true"></span>{h}</h3><p>{p}</p></div>' for (h, p), ic in zip(t['why'], wic))
    steps = ''.join(f'<li>{x}</li>' for x in t['how'])
    tiers = ''.join(f'<tr><td>{a}</td><td class="num">{b}</td></tr>' for a, b in t['tiers'])
    rules = ''.join(f'<li>{r}</li>' for r in t['rules'])
    ex = ''.join(f'<tr><td>{a}</td><td>{b}</td><td class="num">{c}</td></tr>' for a, b, c in t['ex'])
    fair = ''.join(f'<li>{f}</li>' for f in t['fair'])
    faq = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in t['faq'])
    tc, ec = t['tier_cols'], t['ex_cols']
    return f"""<main class="wrap">
<div class="eyebrow">{t['eb']}</div>
<h1>{t['h1']}</h1>
<p class="lead">{t['lead']}</p>
<p class="eb-pt-actions"><a class="eb-cta gk-i gk-i-rocket" href="#apply" data-partner-apply>{t['cta']}</a> <a class="eb-pt-link" href="{t['termsurl']}">{t['terms']}</a></p>
<h2>{t['prod_h']}</h2>
<div class="eb-tiers eb-pt-cards eb-pt-prod">{prods}</div>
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
<section id="partnerCalc" class="card" aria-labelledby="pcH" data-lang="{lang}"><h2 id="pcH" class="gk-i gk-i-coins" style="margin-top:0">{t['calc_h']}</h2><p>{t['calc_p']}</p><div id="pcApp"></div></section>
{apply_html(lang)}
<div class="eb-risk"><b>{t['fair_h']}</b><ul class="eb-pt-list">{fair}</ul></div>
<h2>{t['faq_h']}</h2>{faq}
<div class="eb-lic eb-pt-end"><b>{t['foot_cta']}</b><br><a class="eb-cta gk-i gk-i-rocket" href="#apply">{t['cta']}</a> <a class="eb-pt-link" href="{t['termsurl']}">{t['terms']}</a> · <a class="eb-pt-link gk-i gk-i-link" href="{t['areaurl']}">{t['area']}</a> · <a class="eb-pt-link" href="{t['backurl']}">{t['back']}</a></div>
</main>"""

CSS = '.eb-pt-prod .eb-price{font-size:1.25rem;margin-top:8px}.eb-pc{display:grid;gap:14px}.eb-pc-q{font-weight:800;font-size:1.05rem}.eb-pc-big{display:flex;align-items:baseline;gap:10px}.eb-pc-num{width:5.2ch;min-width:5.2ch;font:inherit;font-size:2.6rem;font-weight:800;line-height:1.1;color:var(--gold);background:transparent;border:0;border-bottom:2px solid var(--gold);padding:0 2px;text-align:right;-moz-appearance:textfield}.eb-pc-num::-webkit-outer-spin-button,.eb-pc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}.eb-pc-unit{font-size:1.1rem;opacity:.85}.eb-pc-range{width:100%;height:36px;accent-color:var(--gold);margin:0}.eb-pc-chips{display:flex;flex-wrap:wrap;gap:8px}.eb-pc-chip{font:inherit;font-weight:700;min-height:44px;min-width:56px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}.eb-pc-chip:hover{border-color:var(--gold)}.eb-pc-seg{display:grid;grid-template-columns:1fr 1fr;gap:8px}.eb-pc-segb{display:inline-flex;align-items:center;justify-content:center;font:inherit;font-weight:700;min-height:52px;padding:8px 10px;border-radius:12px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}.eb-pc-segb[aria-checked=true]{background:var(--gold);color:#1a1405;border-color:var(--gold)}.eb-pc-segb:disabled{opacity:.45;cursor:not-allowed}.eb-pc-hint{margin:0;font-size:.92rem;color:var(--gold)}.eb-pc-det summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}.eb-pc-fields{display:grid;grid-template-columns:1fr 6rem;gap:10px 12px;align-items:center;margin:8px 0}.eb-pc-fields input{font:inherit;width:100%;padding:8px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;text-align:right}.eb-pc-result{padding:18px;border:1px solid var(--gold);border-radius:16px;background:rgba(227,181,90,.07)}.eb-pc-stage{font-size:.88rem;opacity:.9;margin-top:6px}.eb-pc-rl{display:flex;align-items:center;font-size:.95rem;opacity:.9}.eb-pc-total{font-size:clamp(2.2rem,9vw,3.4rem);font-weight:800;line-height:1.1;color:var(--gold);margin:4px 0;font-variant-numeric:tabular-nums}.eb-pc-avg{opacity:.9}.eb-pc-h{margin:18px 0 6px}.eb-pc-ladder{list-style:none;margin:0;padding:0;display:grid;gap:8px}.eb-pc-step{padding:10px 12px;border:1px solid var(--line);border-radius:12px}.eb-pc-step.cur{border-color:var(--gold);box-shadow:0 0 0 2px rgba(227,181,90,.35)}.eb-pc-step.off{opacity:.7}.eb-pc-stept{display:flex;justify-content:space-between;font-weight:800}.eb-pc-bar{height:10px;border-radius:6px;background:rgba(255,255,255,.12);margin:8px 0 6px;overflow:hidden}.eb-pc-bar i{display:block;height:100%;background:var(--gold);border-radius:6px}.eb-pc-step small{font-size:.88rem;opacity:.9}.eb-pc-chart{display:flex;align-items:flex-end;gap:4px;height:150px;padding-top:6px}.eb-pc-col{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;font-size:.75rem}.eb-pc-col i{display:block;width:100%;background:var(--gold);border-radius:4px 4px 0 0;min-height:0}.eb-pc-note{font-size:.88rem;opacity:.85;margin-top:14px}.eb-pt-actions{margin:18px 0 8px}.eb-pt-actions .eb-cta,.eb-pt-end .eb-cta{display:inline-flex;width:auto;padding-left:22px;padding-right:22px}.eb-pt-link{margin-left:10px;font-weight:700}.eb-pt-cards p{margin:6px 0 0}.eb-pt-table{overflow-x:auto;margin:10px 0}.eb-pt-table table{width:100%;border-collapse:collapse}.eb-pt-table th,.eb-pt-table td{padding:9px 12px;border-bottom:1px solid var(--line);text-align:left}.eb-pt-table .num{text-align:right;white-space:nowrap}.eb-pt-list{margin:8px 0 4px;padding-left:20px;line-height:1.6}.eb-pt-note{font-size:.9rem;opacity:.85}.eb-pt-end{margin-top:26px}@media(max-width:600px){.eb-pt-link{display:inline-block;margin:10px 10px 0 0}}'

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
    s = s.replace('</style>', CSS + APPLY_CSS + '</style>', 1)
    s = s.replace('</body>', '<script type="module" src="/partner-calc.js?v20261212a"></script>\n<script src="/partner-apply.js?v20261218" defer></script>\n</body>', 1)
    out = Path(t['out']); out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(s)

for lang in ('de', 'en'): build(lang)
spec = importlib.util.spec_from_file_location('unify_chrome', Path(__file__).parent / 'unify_chrome.py'); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
for rel in ('partner/index.html', 'en/partner/index.html'):
    p = Path(rel); m.process(str(p.resolve())); p.write_text(_csp.build(rel, p.read_text()))
print('ok')
