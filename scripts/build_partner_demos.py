#!/usr/bin/env python3
"""Build the unlisted partner demos; runs with the existing CSP generator."""
from html import escape as h
from pathlib import Path
from urllib.parse import urlencode, quote
from csp import build

ROOT = Path(__file__).resolve().parents[1]
# Only verified calculators; these codes identify placements, not visitors.
BUNDLES = {
    "caroola": ("en", "GBP", "Tools for variable-income households", (
        ("emergency-fund", "emergency-fund-calculator", "Build a buffer between contracts", "Emergency fund", "£1,400 in essential monthly spending × 3 months = a £4,200 target. Change the months to compare buffers.", 720),
        ("freedom-days", "freedom-days-calculator", "See how long a cash buffer might last", "Freedom days", "£3,600 of accessible savings, no debt and £1,200 monthly spending gives roughly 90 days. Use fictional amounts.", 720),
    )),
    "eppione": ("en", "GBP", "Financial education for workplace portals", (
        ("snowball-avalanche", "debt-snowball-avalanche-calculator", "Compare two debt repayment approaches", "Snowball versus avalanche", "Try the same fictional debts and £200 monthly budget with both methods. Compare interest and payoff time after priority debts.", 940),
        ("savings-plan", "savings-plan-calculator", "Turn a monthly amount into a savings habit", "Savings plan", "At a 0% assumed return, £50 per month over two years is £1,200 before costs. Change the assumption to see how a model differs from contributions.", 890),
    )),
    "blau-direkt": ("de", "EUR", "Finanzbildung auf Makler-Websites", (
        ("schuldenfrei", "schuldenfrei-rechner", "Laufzeit und Tilgung verständlich machen", "Schuldenfrei-Rechner", "Vergleiche mit fiktiven Beträgen, wie sich eine höhere Monatsrate auf Laufzeit und Zinsen auswirkt.", 860),
        ("inflation", "inflationsrechner", "Kaufkraft mit einem echten Preisindex erklären", "Inflationsrechner", "Vergleiche den Gegenwert von 1.000 € zwischen zwei Jahren. Der Index beschreibt einen durchschnittlichen Warenkorb, nicht deine persönliche Teuerung.", 730),
    )),
    "deel": ("en", "USD", "Practical money tools for international teams", (
        ("currency-converter", "currency-converter", "Put amounts in different currencies in context", "Currency converter", "For example, select USD and GBP, then enter a fictional 1,000. Refer to the rate timestamp; this is not a payment quote and excludes provider fees.", 670),
        ("subscription-cost", "subscription-as-investment", "See what a recurring subscription adds up to", "Subscription cost comparison", "Try a fictional $30 monthly subscription. The cost totals $360 in one year; any investment scenario is hypothetical.", 800),
    )),
    "espresa": ("en", "USD", "Financial education for US benefits teams", (
        ("savings-plan", "savings-plan-calculator", "Turn a monthly amount into a savings habit", "USD savings plan", "At 0% assumed return, $50 each month for two years is $1,200 before costs. Try changing the monthly amount.", 890),
        ("us-inflation", "inflation-calculator", "Explore US purchasing power", "US inflation", "Select USA in the Country menu to use the US price index and display dollars. Choose two years and compare a fictional $1,000.", 730),
    )),
    "segic": ("en", "CAD", "Financial education for Canadian benefits teams", (
        ("emergency-fund", "emergency-fund-calculator", "Set a target for emergency savings", "CAD emergency fund", "C$1,400 in monthly essentials multiplied by three months gives C$4,200. Change the months and compare the target.", 720),
        ("freedom-days", "freedom-days-calculator", "See how long a cash buffer might last", "CAD freedom days", "C$3,600 in accessible savings, no debt and C$1,200 monthly spending gives about 90 days. Try a different spending amount.", 720),
    )),
    "member-benefits-au": ("en", "AUD", "Financial education for Australian member benefits", (
        ("credit-card-payoff", "credit-card-payoff-calculator", "See what a higher card payment changes", "AUD credit card repayment", "Try an A$2,000 fictional balance and compare the time and cost of two monthly payment amounts. The calculator models repayment, not advice.", 880),
        ("snowball-avalanche", "debt-snowball-avalanche-calculator", "Compare two debt repayment approaches", "AUD snowball versus avalanche", "Try the same fictional debts and A$200 monthly budget with both methods. Compare interest and payoff time after priority debts.", 940),
    )),
}

# Public-site chrome mirrors the English Embed page and reuses its shared styles.
CANONICAL_CHROME = {"espresa", "segic", "member-benefits-au"}
CANONICAL_HEADER = '<header class="top gk-chrome"><div class="wrap"><a class="logo" href="/?lang=en"><img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="34" height="34"><b>Money <span>Compass</span> <span class="pro">Pro</span></b></a><nav><a href="/en/calculators/">Calculators</a><a href="/en/embed/?lang=en">Embed</a><a href="/en/expat-money-app/">Expats & nomads</a><a class="navapp" href="/app/?lang=en"><span class="l">Open app</span><span class="s">App</span></a></nav></div></header>'
CANONICAL_FOOTER = '<footer class="gk-foot"><div class="wrap"><nav><a href="/en/calculators/">Calculators</a><a href="/en/embed/?lang=en">Licensing overview</a><a href="/en/expat-money-app/">Expats & nomads</a><a href="/en/workbook/">Workbook</a><a href="/impressum/?lang=en">Legal notice</a><a href="/datenschutz/?lang=en">Privacy notice</a><a href="/agb/?lang=en">Terms</a><a href="/werbung/?lang=en">Advertising</a><a href="https://geld-kompass.com/go/whatsapp/" target="_blank" rel="noopener">WhatsApp</a></nav><p>Money Compass Pro · © FreedomByDan · General financial education, not investment, tax or legal advice. All calculations are model calculations.</p></div></footer>'


def main():
    for partner, (lang, currency, eyebrow, demos) in BUNDLES.items():
        de = lang == "de"
        for key, slug, title, label, scenario, height in demos:
            base = ("/rechner/" if de else "/en/calculators/") + slug + "/"
            frame = base + "?" + urlencode({"embed": "1", "lang": lang, "cur": currency})
            target = f"partner-demo/{partner}/{key}/index.html"
            other = next(t for t in demos if t[0] != key)
            ref = f"GKP {partner} {key}"
            subject = ("Lizenzanfrage" if de else "Licence enquiry") + " | " + ref
            message = ("Ich interessiere mich für eine Einbauvorschau.\nWebsite/Portal: \n" if de else
                       "I’m interested in an installation preview.\nWebsite or portal: \n")
            contact = "mailto:kontakt@geld-kompass.com?" + urlencode({"subject": subject, "body": message}, quote_via=quote)
            brand = "Geld Kompass Pro" if de else "Money Compass Pro"
            footer = ("/datenschutz/?lang=de", "Datenschutz", "/einbinden/?lang=de", "Lizenzübersicht") if de else (
                "/datenschutz/?lang=en", "Privacy notice", "/en/embed/?lang=en", "Licensing overview")
            html = f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,follow">
<title>{h(title)} | {brand}</title>
<link rel="stylesheet" href="/visuals.css">
<link rel="stylesheet" href="/partner-demo/demo.css">
<script defer src="/visuals.js"></script>
<script defer src="/embed.js"></script>
</head>
<body>
<main class="pd-shell">
  <header class="pd-top"><span class="pd-brand">{brand}</span><span class="pd-badge">{'White-Label-Vorschau' if de else 'White-label preview'} · {currency}</span></header>
  <section class="pd-intro" aria-labelledby="demo-heading">
    <p class="pd-kicker">{h(eyebrow)}</p>
    <h1 id="demo-heading">{h(title)}</h1>
    <p>{h(scenario)}</p>
    <div class="pd-actions">
      <a class="pd-primary" href="{h(contact, quote=True)}">{'Einbauvorschau anfragen' if de else 'Request an installation preview'}</a>
      <a class="pd-secondary" href="../{other[0]}/">{'Zweiten Rechner ansehen' if de else 'Try the second calculator'}</a>
    </div>
  </section>
  <section class="pd-demo" aria-label="{h(label, quote=True)}">
    <iframe data-gk src="{h(frame, quote=True)}" title="{h(label, quote=True)}" width="1000" height="{height}" referrerpolicy="no-referrer"></iframe>
  </section>
  <p class="pd-note">{'Die Rechenvorschau ist die Standardversion. Eine Lizenz ermöglicht das Design Ihrer Marke. Nutze nur Beispielzahlen.' if de else 'This is the standard calculator preview. Branded installation is available by licence. Use fictional figures only.'}
    <a href="{h(frame, quote=True)}" target="_blank" rel="noopener noreferrer">{'Rechner separat öffnen' if de else 'Open calculator separately'}</a>.
  </p>
  <footer class="pd-footer"><a href="{footer[2]}">{footer[3]}</a><a href="{footer[0]}">{footer[1]}</a><span>{brand} · FreedomByDan LLC</span></footer>
</main>
</body>
</html>
'''
            if partner in CANONICAL_CHROME:
                html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,follow">
<title>{h(title)} | {brand}</title>
<link rel="stylesheet" href="/rechner/rechner.css">
<link rel="stylesheet" href="/visuals.css?v20261104a">
<script src="/visuals.js?v20261104a"></script>
<link rel="stylesheet" href="/ui.css?v=1">
<script defer src="/embed.js"></script>
</head>
<body data-page-lang="en">
{CANONICAL_HEADER}
<main class="wrap">
  <div class="eyebrow">White-label preview · {currency}</div>
  <section aria-labelledby="demo-heading">
    <p class="note">{h(eyebrow)}</p>
    <h1 id="demo-heading">{h(title)}</h1>
    <p class="lead">{h(scenario)}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">
      <a class="btn pri" href="{h(contact, quote=True)}">Request an installation preview</a>
      <a class="btn" href="../{other[0]}/">Try the second calculator</a>
    </div>
  </section>
  <section class="card" aria-label="{h(label, quote=True)}">
    <iframe data-gk src="{h(frame, quote=True)}" title="{h(label, quote=True)}" width="1000" height="{height}" style="display:block;width:100%;max-width:100%;border:0" referrerpolicy="no-referrer"></iframe>
  </section>
  <p class="note">This is the standard calculator preview. Branded installation is available by licence. Use fictional figures only.
    <a href="{h(frame, quote=True)}" target="_blank" rel="noopener noreferrer">Open calculator separately</a>.
  </p>
</main>
{CANONICAL_FOOTER}
</body>
</html>
'''

            path = ROOT / target
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(build(target, html), encoding="utf-8")

if __name__ == "__main__":
    main()
