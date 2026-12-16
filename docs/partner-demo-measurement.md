# White-label partner demo pilot

The preview pages are unlisted and use the existing standard calculator (not a licensed partner installation). No partner logos, implied endorsements, payment links, form accounts, tracking pixels, additional cookies or transmission of calculator inputs are added by the preview wrapper.

| Partner | Demo paths below /partner-demo/ | Market |
| --- | --- | --- |
| Caroola | caroola/emergency-fund/, caroola/freedom-days/ | EN, GBP |
| Eppione | eppione/snowball-avalanche/, eppione/savings-plan/ | EN, GBP |
| blau direkt | blau-direkt/schuldenfrei/, blau-direkt/inflation/ | DE, EUR |
| Deel Benefits | deel/currency-converter/, deel/subscription-cost/ | EN, USD |

Keep the second demo in the same partner bundle, and always send both fully qualified preview URLs. The brand or marketplace must not be presented as a current customer or partner before an agreement. Credit-card payoff, the 4% rule, and tax-residence previews remain unallocated so future partners can get a distinct combination. Before using the 4% and tax tools, separately check the proposed country and claims.

## Measurement contract

1. **Preview views:** Existing Cloudflare Web Analytics, filtered by exact host and preview path; verify one permitted analytics hit upon external release before promising counts. Exclude project test visits and bots to the extent supported. If measurement fails or a browser blocks the existing beacon, show unavailable, not zero. Do not enable a parallel tracker. A link preview can generate visits; visits do not equal leads.
2. **Qualified enquiries:** The email CTA prefills a stable subject such as `Licence enquiry | GKP caroola emergency-fund`. When the email is actually received, use the exact partner and calculator key for attribution after checking the real sender and relevance. Deduplicate by company / CO-ID and campaign (and message ID on retries). A click on mailto does not send anything. Forwarded messages without sufficient source stay unattributed. Don't store financial inputs or full correspondence in the metric.
3. **Paying customers:** An optional separate later metric, linked to the company after a confirmed first paid licence. Tests, renewals and refunds are separate. No commission or payment configuration changes here.
4. **Comparison:** Compare distinct new qualified enquiries, and show enquiries per 100 measured preview views only when view counts are reliable. Use both metrics and flag small samples. A different calculator audience is not a controlled experiment; don't infer the calculator alone caused a difference.

Before sharing: verify each page gives HTTP 200, works in the desktop/mobile themes, links to both demos, calculates on entered fictional values, and correctly addresses the request with its reference. No account is needed for the demo. Do not share prospective partner URLs until they are confirmed deployed. The new pages don't advertise a direct checkout.
