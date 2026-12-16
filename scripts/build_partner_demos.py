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
}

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
            path = ROOT / target
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(build(target, html), encoding="utf-8")

if __name__ == "__main__":
    main()
