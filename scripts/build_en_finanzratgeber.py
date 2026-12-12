#!/usr/bin/env python3
"""Generates the English Guides Hub and five English core financial education guides:
  - en/guides/index.html
  - en/guides/emergency-fund/index.html
  - en/guides/debt-snowball-vs-avalanche/index.html
  - en/guides/inflation-and-purchasing-power/index.html
  - en/guides/etf-savings-plan/index.html
  - en/guides/four-percent-rule-withdrawal-plan/index.html

All worked examples are mathematically verified via assert() on every run.
Official inflation series are verified directly against data/hicp_annual.json.
Afterwards run:
  python3 scripts/build_llms.py
  python3 scripts/csp.py
"""
import html
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hub_icons as H

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://geld-kompass.com/'
STAND_ISO = '2026-12-12'
STAND_EN = '12 December 2026'
LOGO = '<img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="34" height="34">'
VIS = '<link rel=stylesheet href=/visuals.css?v20261104a><script src=/visuals.js?v20261104a></script>'
CF = (
    '<!-- Cloudflare Web Analytics (ohne Cookies, keine personenbezogenen Daten) -->'
    '<script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
    'data-cf-beacon=\'{"token": "d5b51a031e8c4e26b08ad199a6bfd2da"}\'></script>'
)
FOOTER = (
    '<footer class="gk-foot"><div class="wrap"><nav>'
    '<a href="/en/calculators/">Calculators</a><a href="/en/guides/">Guides</a>'
    '<a href="/en/embed/">Embed</a><a href="/en/expat-money-app/">Expats &amp; nomads</a>'
    '<a href="/en/workbook/">Workbook</a><a href="/impressum/?lang=en">Legal notice</a>'
    '<a href="/datenschutz/?lang=en">Privacy</a><a href="/agb/?lang=en">Terms</a>'
    '<a href="/werbung/?lang=en">Advertising</a>'
    '<a href="https://geld-kompass.com/go/whatsapp/" target="_blank" rel="noopener">WhatsApp</a>'
    '</nav><p>Money Compass Pro · © FreedomByDan · General financial education, not investment, tax or legal advice. All calculations are model calculations.</p>'
    '</div></footer>'
)

esc = html.escape


def header_en(de_path):
    return (
        '<header class="top gk-chrome"><div class="wrap">'
        '<a class="logo" href="/?lang=en">' + LOGO + '<b>Money <span>Compass</span> <span class="pro">Pro</span></b></a>'
        '<nav><a href="/en/calculators/">Calculators</a><a href="/en/guides/">Guides</a>'
        f'<a class="langsw" href="{de_path}?lang=de" hreflang="de">Deutsch</a>'
        '<a class="navapp" href="/app/?lang=en"><span class="l">Open app</span><span class="s">App</span></a></nav>'
        '</div></header>'
    )


def verify_calculations():
    """Verify every worked example against the exact calculator formulas and repo datasets."""
    # 1) Emergency fund
    assert sum([750, 320, 90, 110, 60, 70]) == 1400
    assert 1400 * 3 == 4200 and 1400 * 6 == 8400
    assert 2200 - 1400 - 450 == 350
    assert 1000 / 200 == 5 and 1400 / 200 == 7 and 4200 / 200 == 21
    assert (4200 - 1000) / 200 == 16
    assert 21 * 150 + 50 == 3200

    # 2) Debt snowball vs avalanche (exact match with debt-snowball-avalanche-calculator)
    def sim(ds, budget, key_fn):
        d = [dict(x, done=0, paid_int=0.0) for x in ds]
        mo, total_int, order = 0, 0.0, []
        while any(x['b'] > 0.005 for x in d) and mo < 1200:
            mo += 1
            av = float(budget)
            for x in d:
                if x['b'] > 0:
                    z = x['b'] * x['r'] / 1200.0
                    x['b'] += z
                    x['paid_int'] += z
                    total_int += z
            for x in d:
                if x['b'] > 0:
                    p = min(x['m'], x['b'])
                    x['b'] -= p
                    av -= p
            for x in sorted([x for x in d if x['b'] > 0.005], key=key_fn):
                if av <= 0:
                    break
                p = min(av, x['b'])
                x['b'] -= p
                av -= p
            for x in d:
                if x['b'] <= 0.005 and not x['done']:
                    x['done'] = mo
                    order.append((x['n'], mo, round(x['paid_int'], 2)))
        return mo, round(total_int, 2), order

    debts = [
        {'n': 'Credit card', 'b': 3000.0, 'r': 19.9, 'm': 90.0},
        {'n': 'Overdraft', 'b': 1200.0, 'r': 12.9, 'm': 50.0},
        {'n': 'Personal loan', 'b': 8000.0, 'r': 6.2, 'm': 160.0},
    ]
    av_m, av_int, av_ord = sim(debts, 450, lambda x: -x['r'])
    sb_m, sb_int, sb_ord = sim(debts, 450, lambda x: x['b'])
    min_m, min_int, _ = sim(debts, 300, lambda x: -x['r'])
    assert av_m == 31 and av_int == 1373.26
    assert av_ord == [('Credit card', 15, 389.94), ('Overdraft', 17, 154.91), ('Personal loan', 31, 828.41)]
    assert sb_m == 31 and sb_int == 1444.30
    assert sb_ord == [('Overdraft', 7, 47.30), ('Credit card', 17, 563.64), ('Personal loan', 31, 833.35)]
    assert round(sb_int - av_int, 2) == 71.04
    assert min_m == 50 and min_int == 2699.14 and round(min_int - av_int, 2) == 1325.88

    # 3) Inflation 100 at 3% + official repo series (US CPI-U, UK CPI, Eurozone HICP)
    assert round(100 * (1.03 ** 1), 2) == 103.00 and round(100 / (1.03 ** 1), 2) == 97.09
    assert round(100 * (1.03 ** 5), 2) == 115.93 and round(100 / (1.03 ** 5), 2) == 86.26
    assert round(100 * (1.03 ** 10), 2) == 134.39 and round(100 / (1.03 ** 10), 2) == 74.41
    assert round(100 * (1.03 ** 20), 2) == 180.61 and round(100 / (1.03 ** 20), 2) == 55.37
    hicp = json.load(open(os.path.join(ROOT, 'data/hicp_annual.json'), encoding='utf-8'))
    us, uk, ea = hicp['US']['index'], hicp['UK']['index'], hicp['EA20']['index']
    assert us['2015'] == 100.0 and us['2025'] == 135.83
    assert uk['2015'] == 100.0 and uk['2025'] == 138.36
    assert ea['2015'] == 100.0 and ea['2025'] == 128.76
    assert round(100 / (us['2025'] / us['2015']), 2) == 73.62
    assert round(100 / (uk['2025'] / uk['2015']), 2) == 72.28
    assert round(100 / (ea['2025'] / ea['2015']), 2) == 77.66

    # 4) ETF savings plan
    def sparplan(m, years, r, s0=0.0):
        rm = (1.0 + r) ** (1.0 / 12.0) - 1.0
        v = float(s0)
        for _ in range(years * 12):
            v = v * (1.0 + rm) + m
        paid = s0 + m * years * 12
        return round(paid, 2), round(v, 2), round(v - paid, 2), round((v - paid) / v * 100, 1)

    assert sparplan(200, 5, 0.05) == (12000.0, 13562.75, 1562.75, 11.5)
    assert sparplan(200, 10, 0.05) == (24000.0, 30872.63, 6872.63, 22.3)
    assert sparplan(200, 15, 0.05) == (36000.0, 52964.92, 16964.92, 32.0)
    assert sparplan(200, 20, 0.05) == (48000.0, 81160.90, 33160.90, 40.9)
    assert sparplan(200, 30, 0.05) == (72000.0, 163075.18, 91075.18, 55.8)
    assert sparplan(200, 20, 0.03)[1] == 65370.89
    assert sparplan(200, 20, 0.07)[1] == 101507.28
    assert sparplan(200, 20, 0.058)[1] == 88684.31
    assert sparplan(200, 20, 0.045)[1] == 76831.96
    assert round(88684.31 - 76831.96, 2) == 11852.35

    # 5) 4% rule & sequence-of-returns risk
    assert 1500 * 12 == 18000
    assert round(18000 / 0.04, 2) == 450000.00
    assert round(18000 / 0.035, 2) == 514285.71
    assert round(18000 / 0.03, 2) == 600000.00
    assert round(1200 / 0.04, 2) == 30000.00 and round(1200 / 0.03, 2) == 40000.00

    def seq_sim(start, withdraw, returns):
        v, hist = float(start), []
        for r in returns:
            v = v * (1.0 + r) - withdraw
            hist.append(round(v, 2))
        return hist

    g = seq_sim(450000, 18000, [0.15, 0.10, -0.20])
    b = seq_sim(450000, 18000, [-0.20, 0.10, 0.15])
    assert g == [499500.0, 531450.0, 407160.0] and b == [342000.0, 358200.0, 393930.0]
    assert round(g[-1] - b[-1], 2) == 13230.00


ARTICLE_CSS = """
.rg-bc{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:22px 0 0;font-size:13px;color:var(--muted)}
.rg-bc a{color:var(--muted);text-decoration:none}
.rg-bc a:hover{color:var(--gold);text-decoration:underline}
.rg-meta{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0 20px;font-size:13.5px;color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:14px}
.rg-meta strong{color:var(--ink);font-weight:600}
.rg-tldr{background:linear-gradient(155deg,rgba(227,181,90,.14),rgba(227,181,90,.04)),var(--card);border:1px solid var(--gold);border-radius:18px;padding:18px 20px;margin:0 0 22px}
.rg-tldr-k{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);margin:0 0 8px}
.rg-tldr p{margin:0 0 10px;color:var(--ink)}
.rg-tldr p:last-child{margin-bottom:0}
.rg-toc{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 20px;margin:0 0 26px}
.rg-toc b{display:block;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--gold);margin-bottom:8px}
.rg-toc ol{margin:0;padding-left:20px;display:grid;gap:6px;font-size:15px}
.rg-toc a{color:var(--ink);text-decoration:none}
.rg-toc a:hover{color:var(--gold);text-decoration:underline}
.rg-article h2{margin-top:36px;margin-bottom:12px}
.rg-article h3{margin-top:24px;margin-bottom:8px;color:var(--ink)}
.rg-article p{line-height:1.68;margin:0 0 14px;color:var(--ink)}
.rg-article ul,.rg-article ol{margin:0 0 16px;padding-left:22px;line-height:1.65;color:var(--ink)}
.rg-article li{margin-bottom:7px}
.rg-article li strong{color:var(--ink)}
.rg-box{background:linear-gradient(160deg,var(--card2),var(--card));border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin:20px 0}
.rg-box h3{margin-top:0;color:var(--gold)}
.rg-box p:last-child,.rg-box ul:last-child,.rg-box ol:last-child{margin-bottom:0}
.rg-tag{display:inline-block;font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:3px 9px;border-radius:999px;border:1px solid var(--line);color:var(--gold);background:rgba(227,181,90,.1);margin-bottom:10px}
.rg-tag.official{color:var(--good);border-color:rgba(91,199,160,.45);background:rgba(91,199,160,.1)}
.rg-warn{background:linear-gradient(160deg,rgba(240,138,126,.12),rgba(240,138,126,.04)),var(--card);border:1px solid rgba(240,138,126,.55);border-radius:18px;padding:18px 20px;margin:22px 0}
.rg-warn h3{margin-top:0;color:var(--bad)}
.rg-warn p:last-child,.rg-warn ul:last-child{margin-bottom:0}
.rg-tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:16px 0 18px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.rg-tbl{width:100%;border-collapse:collapse;margin:0;font-size:15px;font-variant-numeric:tabular-nums}
.rg-tbl th,.rg-tbl td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.rg-tbl th.num,.rg-tbl td.num{text-align:right;white-space:nowrap}
.rg-tbl thead th{font-size:12.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--gold);background:rgba(227,181,90,.07)}
.rg-tbl tbody tr:last-child th,.rg-tbl tbody tr:last-child td{border-bottom:0}
.rg-tbl tr.sum th,.rg-tbl tr.sum td{font-weight:700;border-top:1px solid var(--gold);color:var(--ink)}
.rg-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:12px;margin:16px 0}
.rg-kpis>div{background:var(--card2);border:1px solid var(--line);border-radius:14px;padding:14px}
.rg-kpis span{display:block;font-size:12.5px;color:var(--muted);margin-bottom:4px}
.rg-kpis b{display:block;font-size:21px;font-variant-numeric:tabular-nums;color:var(--gold)}
.rg-kpis b.pos{color:var(--good)}
.rg-kpis b.neg{color:var(--bad)}
.rg-kpis small{display:block;font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.4}
.rg-tool{background:linear-gradient(160deg,var(--card2),var(--card));border:1px solid var(--gold);border-radius:18px;padding:20px;margin:26px 0}
.rg-tool h3{margin:0 0 8px;font-family:Playfair,Georgia,serif;font-size:21px;color:var(--ink)}
.rg-tool p{margin:0 0 14px;color:var(--muted);font-size:15.5px}
.rg-tool-actions{display:flex;flex-wrap:wrap;gap:10px}
.rg-sources{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:28px 0 18px}
.rg-sources h2{margin:0 0 10px;font-size:20px}
.rg-sources ul{margin:0;padding-left:20px;font-size:14.5px;line-height:1.6;color:var(--muted)}
.rg-sources li{margin-bottom:6px;overflow-wrap:anywhere}
.rg-sources a{color:var(--gold)}
.rg-editorial{border-top:1px solid var(--line);margin-top:24px;padding-top:16px;font-size:13.5px;color:var(--muted);line-height:1.6}
.rg-editorial strong{color:var(--ink)}
@media(max-width:560px){
  html{scroll-padding-top:118px}
  .rg-article [id]{scroll-margin-top:118px}
  .rg-tldr,.rg-toc,.rg-box,.rg-warn,.rg-tool,.rg-sources{padding:15px 14px}
  .rg-tbl{font-size:14px}
  .rg-tbl th,.rg-tbl td{padding:8px 8px}
}
[data-theme=light] .rg-tldr{background:linear-gradient(155deg,rgba(184,134,47,.12),rgba(184,134,47,.03)),#fff;border-color:#9a6b16}
[data-theme=light] .rg-toc,[data-theme=light] .rg-sources,[data-theme=light] .rg-tbl-wrap{background:#fff;border-color:rgba(20,32,58,.18)}
[data-theme=light] .rg-box,[data-theme=light] .rg-tool{background:#f9f6ef;border-color:rgba(154,107,22,.4)}
[data-theme=light] .rg-kpis>div{background:#fff;border-color:rgba(20,32,58,.16)}
[data-theme=light] .rg-warn{background:#fdf2f0;border-color:#c2493c}
[data-theme=light] .rg-article p,[data-theme=light] .rg-article ul,[data-theme=light] .rg-article ol,[data-theme=light] .rg-article li,[data-theme=light] .rg-tldr p,[data-theme=light] .rg-toc a,[data-theme=light] .rg-meta strong,[data-theme=light] .rg-editorial strong{color:#14203a}
[data-theme=light] .rg-meta,[data-theme=light] .rg-bc,[data-theme=light] .rg-bc a,[data-theme=light] .rg-kpis span,[data-theme=light] .rg-kpis small,[data-theme=light] .rg-sources ul,[data-theme=light] .rg-editorial,[data-theme=light] .rg-tool p{color:#4a5670}
[data-theme=light] .rg-tldr-k,[data-theme=light] .rg-toc b,[data-theme=light] .rg-box h3,[data-theme=light] .rg-tbl thead th,[data-theme=light] .rg-kpis b,[data-theme=light] .rg-sources a,[data-theme=light] .rg-tag,[data-theme=light] main a,[data-theme=light] .eyebrow{color:#8c5d0b}
[data-theme=light] .rg-tag.official,[data-theme=light] .rg-kpis b.pos{color:#146c4e}
[data-theme=light] .rg-warn h3,[data-theme=light] .rg-kpis b.neg{color:#a83226}
[data-theme=light] .btn{color:#14203a;border-color:rgba(140,93,11,.55)}
[data-theme=light] .btn.pri{background:#8c5d0b;color:#fff;border-color:#8c5d0b}
[data-theme=light] details,[data-theme=light] .more a{background:#fff;color:#14203a;border-color:rgba(20,32,58,.18)}
[data-theme=light] details p,[data-theme=light] .more a small{color:#4a5670}
""".strip()


ARTICLES = [
    dict(
        slug='emergency-fund',
        de_slug='notgroschen-berechnen',
        icon='notgroschen',
        title='How Much Emergency Fund Do You Need? Worked Example & Savings Plan',
        h1='Emergency fund: how much cash reserve you actually need and how to build it',
        desc='How to size an emergency fund from essential monthly costs: worked example (€1,400/month = €4,200 for 3 months), realistic monthly savings rate, where to keep it and limits.',
        short='Emergency fund guide',
        teaser='Which expenses count, worked example (€1,400 = €4,200) and a realistic savings rate',
        reading_time='6 min',
        tldr=(
            '<p><strong>Short answer:</strong> An emergency fund is a quickly accessible cash reserve for genuine '
            'surprises—a broken appliance, an unexpected bill or a sudden gap in income. A practical guideline is '
            '<strong>three to six months of essential expenses</strong>, adjusted for job security, fixed commitments '
            'and dependants.</p>'
            '<p><strong>Worked example at a glance:</strong> With <strong>€1,400 in essential monthly costs</strong> '
            '(the same calculation works in $ or £), a 3-month cushion equals <strong>€4,200</strong> (6 months: '
            '<strong>€8,400</strong>). Saving a sustainable <strong>€200 per month</strong> reaches your first €1,000 '
            'milestone in 5 months and the full €4,200 in 21 months.</p>'
        ),
        toc=[
            ('expenses', 'Which expenses belong in your emergency fund—and which do not'),
            ('example', 'Worked example: €1,400 essential costs equal €4,200 for three months'),
            ('size', 'Why the right size depends on income stability, fixed costs and dependants'),
            ('rate', 'Setting a realistic monthly savings rate you can stick to'),
            ('storage', 'Where to keep your emergency fund—and where not to'),
            ('limits', 'Limits and common mistakes'),
            ('next-step', 'Your concrete next step'),
            ('faq', 'Frequently asked questions'),
        ],
        body="""
<h2 id="expenses">Which expenses belong in your emergency fund—and which do not</h2>
<p>Rules of thumb often quote “three months of net salary”. In practice, sizing your reserve from <strong>essential monthly living costs</strong> is far more accurate: someone earning €3,200 net with €1,600 in essential bills faces a different risk than someone with €2,700 in ongoing obligations. Ask one simple question: <em>Which bills still have to be paid if my income stops tomorrow?</em></p>

<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Include (essential costs)</th><th>Exclude (can be paused)</th></tr></thead>
<tbody>
<tr><td>Rent or mortgage payment, electricity, heating, water, basic internet</td><td>Holidays, dining out, entertainment and hobbies</td></tr>
<tr><td>Core groceries and household essentials</td><td>Optional investment savings plans (ETFs, shares)</td></tr>
<tr><td>Essential commuting (public transport pass or work car fuel)</td><td>Planned upgrades (electronics, furniture, gifts)</td></tr>
<tr><td>Mandatory and core insurance (health, car, liability), council/local bills</td><td>Cancelable subscriptions (streaming, clubs, magazines)</td></tr>
<tr><td>Contractual minimum debt payments and child/family support</td><td>Discretionary shopping or luxury purchases</td></tr>
<tr><td><strong>Pro-rata annual bills (divided by 12):</strong> car tax, yearly insurance, service charges</td><td>One-off planned goals that belong in separate sinking funds</td></tr>
</tbody>
</table></div>

<p><strong>Common blind spot:</strong> Looking only at a quiet month on your checking account misses yearly bills. Annual insurance and tax bills of €720 equal <strong>€60 per month</strong> that still arrive during an emergency.</p>

<h2 id="example">Worked example: €1,400 essential costs equal €4,200 for three months</h2>
<p>The sample budget below shows how a single-person household calculates its essential monthly baseline from bank statements. All figures are illustrative model numbers, not a prescription (the same arithmetic applies in USD or GBP).</p>

<div class="rg-box">
<span class="rg-tag">Worked example (model calculation)</span>
<h3>Monthly essential baseline and target reserve</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Essential item</th><th class="num">Amount / month</th></tr></thead>
<tbody>
<tr><td>Rent including utilities, heating and internet</td><td class="num">€750</td></tr>
<tr><td>Groceries and basic household items</td><td class="num">€320</td></tr>
<tr><td>Essential transport / commuting</td><td class="num">€90</td></tr>
<tr><td>Core insurance and mandatory fees</td><td class="num">€110</td></tr>
<tr><td>Pro-rata annual bills (€720 ÷ 12 months)</td><td class="num">€60</td></tr>
<tr><td>Minimum debt instalment or basic repair buffer</td><td class="num">€70</td></tr>
<tr class="sum"><th>Total essential monthly costs</th><td class="num">€1,400</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>Core cushion (3 months)</span><b>€4,200</b><small>3 × €1,400</small></div>
<div><span>Extended cushion (6 months)</span><b>€8,400</b><small>6 × €1,400</small></div>
<div><span>First starter milestone</span><b class="pos">€1,000</b><small>Absorbs most common everyday repairs</small></div>
</div>
</div>

<h2 id="size">Why the right size depends on income stability, fixed costs and dependants</h2>
<p>Two households with identical income can face very different financial risks. Adjust your target months to your real exposure:</p>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Household profile</th><th>Typical target</th><th>Why</th></tr></thead>
<tbody>
<tr><td>Permanent job, dual-income household, modest fixed costs, no work-critical car</td><td><strong>3 months</strong> of essentials</td><td>A second income cushions disruption; lower sudden repair exposure.</td></tr>
<tr><td>Single earner in permanent employment or reliant on a car for work</td><td><strong>3 to 4 months</strong> of essentials</td><td>No second income; unexpected vehicle or household repairs hit immediately.</td></tr>
<tr><td>Sole earner with children, probation/fixed-term contract, high fixed costs or homeowner</td><td><strong>5 to 6 months</strong> of essentials</td><td>Higher responsibility, longer job search risk or major property upkeep.</td></tr>
<tr><td>Self-employed, freelance or variable commission income</td><td><strong>6 months or more</strong> (plus separate tax reserve)</td><td>Irregular client payments and limited unemployment cover.</td></tr>
</tbody>
</table></div>

<h2 id="rate">Setting a realistic monthly savings rate you can stick to</h2>
<p>Many people abandon an emergency fund after two months because they transfer every last euro on payday and then raid the savings account as soon as a birthday or small bill arrives.</p>
<div class="rg-box">
<span class="rg-tag">Worked example: savings rate &amp; timeline</span>
<h3>Turning monthly surplus into a repeatable transfer</h3>
<ul>
<li><strong>Net monthly income:</strong> €2,200</li>
<li><strong>Minus essential expenses:</strong> − €1,400</li>
<li><strong>Minus everyday flexible spending</strong> (leisure, clothing, small subscriptions): − €450</li>
<li><strong>Calculated surplus:</strong> €350 per month</li>
<li><strong>Sustainable emergency fund transfer:</strong> <strong>€200 per month</strong> by automatic standing order right after payday (leaving €150 breathing room for normal fluctuations).</li>
</ul>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Scenario (target: €4,200)</th><th class="num">Amount needed</th><th class="num">Monthly saving</th><th class="num">Time (0% interest)</th></tr></thead>
<tbody>
<tr><td>From €0 → €1,000 starter milestone</td><td class="num">€1,000</td><td class="num">€200</td><td class="num">5 months</td></tr>
<tr><td>From €0 → 1 month of essentials</td><td class="num">€1,400</td><td class="num">€200</td><td class="num">7 months</td></tr>
<tr><td>From €0 → full 3-month target</td><td class="num">€4,200</td><td class="num">€200</td><td class="num">21 months</td></tr>
<tr><td>With €1,000 already saved → €4,200</td><td class="num">€3,200</td><td class="num">€200</td><td class="num">16 months</td></tr>
<tr><td>With €1,000 already saved → smaller rate</td><td class="num">€3,200</td><td class="num">€150</td><td class="num">22 months*</td></tr>
</tbody>
</table></div>
<p class="note" style="margin:8px 0 0">*Conservative calculation excluding interest: 21 × €150 = €3,150, with €50 remaining in month 22. Savings interest shortens the timeline slightly but is variable and not assumed as fixed.</p>
</div>

<h2 id="storage">Where to keep your emergency fund—and where not to</h2>
<ul>
<li><strong>Suitable:</strong> A separate instant-access savings account at a regulated bank covered by statutory deposit protection (for example FSCS in the UK, FDIC in the US or EU statutory protection up to €100,000 per depositor and bank).</li>
<li><strong>Unsuitable:</strong> Shares, equity ETFs, crypto or locked fixed-term deposits. Markets can drop sharply right when an emergency occurs, and locked deposits restrict access.</li>
</ul>

<h2 id="limits">Limits and common mistakes</h2>
<ul>
<li><strong>Safety, not maximum yield:</strong> An emergency fund is insurance against expensive overdrafts or credit-card debt, not a growth investment. Slight purchasing-power erosion during inflation is the price of instant liquidity.</li>
<li><strong>Too much idle cash:</strong> Holding far more than your safety need in low-interest cash loses purchasing power over long periods (see <a href="/en/guides/inflation-and-purchasing-power/">Inflation and purchasing power</a>).</li>
<li><strong>Emergency fund vs. high-interest debt:</strong> When paying double-digit credit card or overdraft rates, build a modest starter cushion first (e.g. €1,000), aggressively clear expensive debt, and then fill the full 3-to-6-month reserve.</li>
</ul>

<h2 id="next-step">Your concrete next step</h2>
<ol>
<li>Review your last three months of bank statements and add up all bills that must continue if income stops (including annual bills ÷ 12).</li>
<li>Multiply that baseline by 3 (high stability) or 4 to 6 (higher risk, dependants or self-employment).</li>
<li>Set up an automatic transfer to a separate instant-access savings account for the day after payday.</li>
</ol>

<div class="rg-tool">
<h3>Run the numbers with your own budget (optional)</h3>
<p>You can do all of the above on paper. If you want to test different monthly savings rates and see your projected target date right away, use the free Emergency Fund Calculator without sign-up.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/en/calculators/emergency-fund-calculator/">Open Emergency Fund Calculator</a>
<a class="btn" href="/en/calculators/freedom-days-calculator/">Calculate Freedom Days</a>
</div>
</div>
""",
        faq=[
            ('Do existing loan payments count as essential monthly expenses?', 'Yes. Contractual minimum debt payments still fall due if your income drops and belong in your essential baseline.'),
            ('Is 3 or 6 months better?', 'It depends on your risk profile: dual earners with permanent jobs and low fixed costs often manage with 3 months, while single earners with children, homeowners or freelancers usually need 5 to 6 months or more.'),
            ('Should I build a full emergency fund before paying off high-interest debt?', 'A two-step approach is often practical: build a small starter buffer (such as €1,000) so new surprises do not go straight back on a credit card, pay off high-interest debt, and then complete the full 3–6 month reserve.'),
            ('Why not invest my emergency fund in an ETF?', 'Stock markets can fall 30% to 50% during recessions—often the exact moment job losses happen. An emergency fund must stay stable and immediately accessible.'),
        ],
        sources=[
            ('Financial Services Compensation Scheme (FSCS)', 'What we cover – UK deposit protection', 'https://www.fscs.org.uk/what-we-cover/'),
            ('SEC Investor.gov', 'Assessing your risk tolerance and financial foundation', 'https://www.investor.gov/introduction-investing/getting-started/assessing-your-risk-tolerance'),
            ('GOV.UK', 'Options for paying off your debts', 'https://www.gov.uk/options-for-paying-off-your-debts'),
            ('Eurostat', 'Harmonised Index of Consumer Prices (HICP)', 'https://ec.europa.eu/eurostat/web/hicp'),
        ],
        related=[
            ('/en/calculators/emergency-fund-calculator/', 'Emergency fund calculator', 'Calculate your target reserve and completion date'),
            ('/en/guides/debt-snowball-vs-avalanche/', 'Debt snowball vs. avalanche', 'Same debts compared step by step'),
            ('/en/guides/inflation-and-purchasing-power/', 'Inflation and purchasing power', 'Why idle cash loses value over time'),
            ('/en/guides/', 'All financial guides', 'Core guides with worked examples and primary sources'),
        ],
    ),
    dict(
        slug='debt-snowball-vs-avalanche',
        de_slug='schulden-abbauen-schneeball-lawine',
        icon='schneeball',
        title='Debt Snowball vs. Avalanche: Worked Example with the Same Debts',
        h1='Debt snowball vs. avalanche: an exact side-by-side calculation',
        desc='Compare debt snowball and debt avalanche using the exact same three debts, interest rates, minimum payments and extra payoff—plus free accredited debt help.',
        short='Debt snowball vs. avalanche',
        teaser='Both payoff methods compared with identical debts—plus free debt advice options',
        reading_time='7 min',
        tldr=(
            '<p><strong>Short answer:</strong> With both methods you always pay the <em>minimum payment on every debt</em> '
            'first. The only difference is where your extra payment goes: the <strong>avalanche method</strong> targets '
            'the <strong>highest interest rate</strong> first and saves the most interest mathematically. The '
            '<strong>snowball method</strong> targets the <strong>smallest balance</strong> first to eliminate a bill '
            'faster for motivation.</p>'
            '<p><strong>Worked example (€12,200 total debt, €450/month budget):</strong> Both finish in '
            '<strong>31 months</strong>. Avalanche saves <strong>€71.04 in interest</strong> (€1,373.26 vs. €1,444.30), '
            'while snowball clears the first debt in <strong>month 7 instead of month 15</strong>. Far bigger than the '
            'method difference is the €150 extra payment: it saves <strong>€1,325.88 in interest</strong> and '
            '<strong>19 months</strong>.</p>'
        ),
        toc=[
            ('how-it-works', 'How snowball and avalanche work'),
            ('assumptions', 'The sample debts: all assumptions disclosed'),
            ('comparison', 'Side-by-side calculation: interest, order and payoff time'),
            ('why-different', 'Why the two methods produce different results'),
            ('limits', 'Contract rules and model limits'),
            ('debt-help', 'If your budget cannot cover all minimum payments: free debt advice'),
            ('next-step', 'Your concrete next step'),
            ('faq', 'Frequently asked questions'),
        ],
        body="""
<h2 id="how-it-works">How snowball and avalanche work</h2>
<p>When juggling multiple balances—such as a credit card, an overdraft and a personal loan—both methods establish a clear payoff sequence using three shared rules:</p>
<ol>
<li>Pay at least the contractual minimum on <strong>every</strong> debt every month to avoid late fees and default.</li>
<li>Direct every extra euro above the minimums toward <strong>one single focus debt</strong>.</li>
<li>Whenever a debt hits zero, keep your total monthly debt budget unchanged and roll the freed-up minimum into the next focus debt.</li>
</ol>
<ul>
<li><strong>Avalanche method (by interest rate):</strong> Focus on the debt with the <em>highest annual interest rate</em>.</li>
<li><strong>Snowball method (by balance):</strong> Focus on the debt with the <em>smallest remaining balance</em>.</li>
</ul>

<h2 id="assumptions">The sample debts: all assumptions disclosed</h2>
<p>To make the comparison fair, we run both strategies on the <strong>exact same three debts</strong> and identical €450 monthly budget. The same defaults are preloaded in our <a href="/en/calculators/debt-snowball-avalanche-calculator/">Snowball or Avalanche Calculator</a> so you can verify every figure yourself.</p>

<div class="rg-box">
<span class="rg-tag">Sample debt inputs</span>
<h3>Three debts, €450 total monthly budget</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Sample debt</th><th class="num">Balance</th><th class="num">Interest p.a.</th><th class="num">Minimum</th></tr></thead>
<tbody>
<tr><td>Debt 1: Credit card (revolving)</td><td class="num">€3,000.00</td><td class="num">19.9%</td><td class="num">€90.00</td></tr>
<tr><td>Debt 2: Overdraft / small loan</td><td class="num">€1,200.00</td><td class="num">12.9%</td><td class="num">€50.00</td></tr>
<tr><td>Debt 3: Personal loan</td><td class="num">€8,000.00</td><td class="num">6.2%</td><td class="num">€160.00</td></tr>
<tr class="sum"><th>Total</th><td class="num">€12,200.00</td><td class="num">–</td><td class="num">€300.00</td></tr>
</tbody>
</table></div>
<ul>
<li><strong>Total monthly budget:</strong> €450.00 → <strong>€300.00 in minimums</strong> plus <strong>€150.00 initial extra payment</strong>.</li>
<li><strong>Model formula (disclosed simplification):</strong> Monthly interest = <code>balance × annual rate ÷ 12</code>, fixed interest rates, no extra fees, no new borrowing.</li>
</ul>
</div>

<h2 id="comparison">Side-by-side calculation: interest, order and payoff time</h2>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Metric</th><th class="num">Avalanche (€450/mo)</th><th class="num">Snowball (€450/mo)</th><th class="num">€300/mo only*</th></tr></thead>
<tbody>
<tr><td>1st debt cleared in</td><td class="num">15 months (€3,000)</td><td class="num"><strong>7 months</strong> (€1,200)</td><td class="num">32 months</td></tr>
<tr><td>2nd debt cleared in</td><td class="num">17 months (€1,200)</td><td class="num">17 months (€3,000)</td><td class="num">35 months</td></tr>
<tr><td>Completely debt-free in</td><td class="num"><strong>31 months</strong></td><td class="num"><strong>31 months</strong></td><td class="num">50 months</td></tr>
<tr><td>Interest on Debt 1 (19.9%)</td><td class="num">€389.94</td><td class="num">€563.64</td><td class="num">€1,351.03</td></tr>
<tr><td>Interest on Debt 2 (12.9%)</td><td class="num">€154.91</td><td class="num">€47.30</td><td class="num">€235.08</td></tr>
<tr><td>Interest on Debt 3 (6.2%)</td><td class="num">€828.41</td><td class="num">€833.35</td><td class="num">€1,113.03</td></tr>
<tr class="sum"><th>Total interest until €0</th><td class="num">€1,373.26</td><td class="num">€1,444.30</td><td class="num">€2,699.14</td></tr>
<tr class="sum"><th>Total paid (principal + interest)</th><td class="num">€13,573.26</td><td class="num">€13,644.30</td><td class="num">€14,899.14</td></tr>
</tbody>
</table></div>
<p class="note" style="margin-top:-6px">*Reference “€300/mo only”: same model without the €150 extra budget, rolling freed-up minimums within €300/mo.</p>

<div class="rg-kpis">
<div><span>Avalanche interest advantage</span><b class="pos">€71.04</b><small>Lower total interest with the same 31-month timeline</small></div>
<div><span>First snowball win</span><b>Month 7</b><small>One bill eliminated 8 months earlier (vs. month 15)</small></div>
<div><span>Impact of €150 extra/month</span><b class="pos">€1,325.88</b><small>Saved vs. €300/mo budget (and 19 months faster)</small></div>
</div>

<h2 id="why-different">Why the two methods produce different results</h2>
<p>Every extra euro paid down eliminates future interest at that debt’s annual rate. Reducing a <strong>19.9%</strong> credit card avoids nearly 20 cents of yearly interest per euro; reducing a <strong>12.9%</strong> overdraft avoids about 13 cents—<strong>7 cents less per year</strong>.</p>
<ul>
<li><strong>Why the gap is €71.04 here:</strong> Under snowball, the €3,000 card at 19.9% stays on its €90 minimum for seven months, costing €563.64 instead of €389.94 in interest (+€173.70). Snowball saves €107.61 on Debt 2, leaving a net €71.04 difference (including minor rollover effects on Debt 3).</li>
<li><strong>When the gap grows much larger:</strong> When interest rates sit far apart (e.g. a small 4% loan alongside a large 20% card) or payoff spans many years, avalanche can save hundreds of euros or dollars.</li>
<li><strong>Why snowball still works for many people:</strong> Clearing an entire account in 7 months frees up mental space. A snowball plan you actually finish beats an avalanche plan you abandon.</li>
</ul>

<h2 id="limits">Contract rules and model limits</h2>
<ul>
<li><strong>Check early repayment fees:</strong> Some fixed-rate loans charge early-settlement fees (capped by law in many jurisdictions, while credit cards and overdrafts usually allow fee-free overpayments). Always verify your loan contract first.</li>
<li><strong>Keep a starter buffer:</strong> Without a small cash cushion (e.g. €500–€1,000), the next unexpected bill can push you right back onto a credit card (see <a href="/en/guides/emergency-fund/">Emergency fund guide</a>).</li>
</ul>

<div class="rg-warn" id="debt-help">
<h3>Important: if your income does not cover all minimum payments</h3>
<p>If essential living costs (housing, energy, food) leave <strong>less than the total minimum payments</strong>, or if arrears, eviction notices or utility disconnections threaten, neither snowball nor avalanche alone is enough. Act early while more options remain open.</p>
<ul>
<li><strong>Prioritise essentials first:</strong> Rent/mortgage, electricity/heating, food and priority taxes come ahead of unsecured consumer debt.</li>
<li><strong>Use free, accredited non-profit debt advice:</strong> In the UK, free independent help is available via <a href="https://www.stepchange.org/" target="_blank" rel="noopener noreferrer">StepChange Debt Charity</a>, <a href="https://www.nationaldebtline.org/" target="_blank" rel="noopener noreferrer">National Debtline</a> and <a href="https://www.gov.uk/options-for-paying-off-your-debts" target="_blank" rel="noopener noreferrer">GOV.UK debt options</a>. In the US or EU, look for accredited non-profit credit counselling agencies—avoid high-fee commercial “quick fix” brokers.</li>
</ul>
</div>

<h2 id="next-step">Your concrete next step</h2>
<ol>
<li>List every debt on one sheet: lender, balance, APR, minimum payment and whether overpayments are free.</li>
<li>Confirm your realistic monthly budget after essentials. If minimums are unaffordable, contact a free accredited debt advice service first.</li>
<li>If you have spare capacity, choose avalanche (lowest interest) or snowball (fastest first win), automate all minimums and send the extra amount to your focus debt every month.</li>
</ol>

<div class="rg-tool">
<h3>Compare your own debts (optional)</h3>
<p>Our free calculator comes preloaded with the exact three sample debts above. Replace them with your own balances and rates—everything stays in your browser with no sign-up.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/en/calculators/debt-snowball-avalanche-calculator/">Open Snowball vs. Avalanche Calculator</a>
<a class="btn" href="/en/calculators/debt-free-calculator/">Single Loan Payoff Calculator</a>
</div>
</div>
""",
        faq=[
            ('Which method is mathematically better?', 'Avalanche almost always saves the most interest because it eliminates the highest interest rate first. However, the biggest lever is usually the size of your monthly extra payment.'),
            ('What if my smallest debt also has the highest interest rate?', 'Then snowball and avalanche follow the exact same payoff order—you get the quick psychological win and maximum interest savings together.'),
            ('When should I contact a debt advice service?', 'As soon as you cannot reliably meet all minimum payments, use new borrowing to pay old instalments, or face rent, tax or utility arrears. Always use free accredited non-profit services first.'),
        ],
        sources=[
            ('GOV.UK', 'Options for paying off your debts', 'https://www.gov.uk/options-for-paying-off-your-debts'),
            ('StepChange Debt Charity', 'Free independent debt advice (UK)', 'https://www.stepchange.org/'),
            ('National Debtline', 'Free impartial debt advice (UK)', 'https://www.nationaldebtline.org/'),
        ],
        related=[
            ('/en/calculators/debt-snowball-avalanche-calculator/', 'Snowball or avalanche calculator', 'Compare up to four debts side by side'),
            ('/en/calculators/debt-free-calculator/', 'Debt-free calculator', 'Payoff date and interest savings for a single loan'),
            ('/en/guides/emergency-fund/', 'Emergency fund guide', 'Why a small starter buffer prevents new debt'),
            ('/en/guides/', 'All financial guides', 'Core guides with worked examples and primary sources'),
        ],
    ),
    dict(
        slug='inflation-and-purchasing-power',
        de_slug='inflation-und-kaufkraft',
        icon='inflation',
        title='Inflation and Purchasing Power: Price Level, Rate & Personal Basket',
        h1='Inflation and purchasing power: price level, inflation rate and your basket explained',
        desc='The difference between price level, inflation rate and your personal basket. Worked example with €100 at 3% inflation, official US/UK/Eurozone 2015–2025 data and limits.',
        short='Inflation & purchasing power',
        teaser='Price level vs. inflation rate, 100-unit example at 3% and official US/UK/EU data',
        reading_time='7 min',
        tldr=(
            '<p><strong>Short answer:</strong> <strong>Inflation</strong> is a sustained rise in the general '
            '<strong>price level</strong>. The <strong>inflation rate</strong> measures how much higher that price level '
            'is compared to one year earlier. When prices rise, the <strong>purchasing power</strong> of each euro, '
            'dollar or pound falls—even if the number in your bank account stays unchanged.</p>'
            '<p><strong>Worked example (hypothetical assumption, not a forecast):</strong> At a constant '
            '<strong>3% annual inflation</strong>, a <strong>€100</strong> basket costs <strong>€103.00</strong> after '
            '1 year and <strong>€134.39</strong> after 10 years. Conversely, €100 held with 0% interest retains '
            '<strong>€97.09</strong> of purchasing power after 1 year and <strong>€74.41</strong> after 10 years.</p>'
        ),
        toc=[
            ('concepts', 'Price level, inflation rate and personal basket—the difference'),
            ('example', 'Hypothetical worked example: 100 at 3% annual inflation'),
            ('official', 'Official historical data: US, UK and Eurozone 2015–2025'),
            ('limits', 'Limits of inflation statistics and what they mean in daily life'),
            ('next-step', 'Your concrete next step'),
            ('faq', 'Frequently asked questions'),
        ],
        body="""
<h2 id="concepts">Price level, inflation rate and personal basket—the difference</h2>
<p>Separating these three concepts immediately explains why groceries can still feel expensive even after headline inflation drops back near 2%:</p>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Concept</th><th>What it measures</th><th>Practical takeaway</th></tr></thead>
<tbody>
<tr><td><strong>Price level (price index)</strong></td><td>Average consumer prices relative to a fixed base year (index = 100).</td><td>An index of <strong>135.8</strong> (base 2015 = 100) means general prices sit 35.8% above 2015.</td></tr>
<tr><td><strong>Inflation rate</strong></td><td>The percentage <em>change</em> in the price level versus 12 months earlier.</td><td>When inflation falls from 9% to 2.5%, prices do <strong>not</strong> drop back—they simply rise more slowly from the higher level.</td></tr>
<tr><td><strong>Personal basket</strong></td><td>Your household’s actual spending mix across housing, food, energy and travel.</td><td>Official indices represent a national average. Heavy renters or commuters may experience a very different personal rate.</td></tr>
</tbody>
</table></div>
<p>Major central banks—including the Federal Reserve, the Bank of England and the European Central Bank—target around <strong>2% annual inflation</strong> over the medium term. Even when price stability is achieved, idle cash gradually loses buying power over decades.</p>

<h2 id="example">Hypothetical worked example: 100 at 3% annual inflation</h2>
<p>The table below illustrates the compounding math using a <strong>purely hypothetical 3% annual rate</strong> (not a forecast; identical in €, $ or £):</p>
<div class="rg-box">
<span class="rg-tag">Model assumption (illustrative · not a forecast)</span>
<h3>100 at a constant 3% annual inflation rate (0% interest)</h3>
<ul>
<li><strong>Cost of the same basket after <em>n</em> years:</strong> <code>100 × 1.03<sup>n</sup></code></li>
<li><strong>Remaining purchasing power of 100:</strong> <code>100 ÷ 1.03<sup>n</sup></code></li>
</ul>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Time horizon</th><th class="num">Price factor (1.03<sup>n</sup>)</th><th class="num">Same basket costs</th><th class="num">Purchasing power of 100</th><th class="num">Buying-power loss</th></tr></thead>
<tbody>
<tr><td>Today (Year 0)</td><td class="num">1.0000</td><td class="num">100.00</td><td class="num">100.00</td><td class="num">0.00%</td></tr>
<tr><td>After 1 year</td><td class="num">1.0300</td><td class="num">103.00</td><td class="num">97.09</td><td class="num">−2.91%</td></tr>
<tr><td>After 5 years</td><td class="num">1.1593</td><td class="num">115.93</td><td class="num">86.26</td><td class="num">−13.74%</td></tr>
<tr><td>After 10 years</td><td class="num">1.3439</td><td class="num">134.39</td><td class="num">74.41</td><td class="num">−25.59%</td></tr>
<tr><td>After 20 years</td><td class="num">1.8061</td><td class="num">180.61</td><td class="num">55.37</td><td class="num">−44.63%</td></tr>
</tbody>
</table></div>
</div>
<p><strong>Two common mistakes:</strong> After 1 year at 3%, 100 is worth <strong>97.09</strong> (<code>100 ÷ 1.03</code>), not 97.00. And over 10 years, 3% compounds to <strong>+34.39%</strong> (<code>1.03<sup>10</sup></code>), not simply 30%.</p>

<h2 id="official">Official historical data: US, UK and Eurozone 2015–2025</h2>
<p>Real-world inflation fluctuates sharply with energy shocks, supply chains and policy. Below are official historical annual average indices (rebased to 2015 = 100), kept strictly separate from the hypothetical model above:</p>
<div class="rg-box">
<span class="rg-tag official">Official statistics (historical data)</span>
<h3>Consumer price levels 2015 → 2025 (annual average, 2015 = 100)</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Region &amp; official series</th><th class="num">2015</th><th class="num">2025</th><th class="num">10-year change</th><th class="num">Buying power of 100 (2015→2025)</th></tr></thead>
<tbody>
<tr><td><strong>United States</strong> (BLS CPI-U via FRED)</td><td class="num">100.00</td><td class="num">135.83</td><td class="num">+35.8%</td><td class="num">$73.62</td></tr>
<tr><td><strong>United Kingdom</strong> (ONS CPI, D7BT)</td><td class="num">100.00</td><td class="num">138.36</td><td class="num">+38.4%</td><td class="num">£72.28</td></tr>
<tr><td><strong>Eurozone</strong> (Eurostat HICP, EA20)</td><td class="num">100.00</td><td class="num">128.76</td><td class="num">+28.8%</td><td class="num">€77.66</td></tr>
</tbody>
</table></div>
<p class="note" style="margin:8px 0 0">Sources: U.S. Bureau of Labor Statistics (CPI-U via FRED), UK Office for National Statistics (CPI D7BT), Eurostat (HICP <code>prc_hicp_aind</code>), repository dataset updated 12 December 2026. Past inflation does not predict future price changes.</p>
</div>

<h2 id="limits">Limits of inflation statistics and what they mean in daily life</h2>
<ul>
<li><strong>Average vs. individual reality:</strong> Official baskets reflect average households, not your exact rent contract or grocery mix.</li>
<li><strong>Real vs. nominal interest:</strong> Earning 2% interest when inflation is 3% grows your nominal balance while gently reducing real buying power before tax.</li>
<li><strong>Do not sacrifice liquidity:</strong> Inflation is never a reason to put short-term emergency cash into volatile equities—keep your <a href="/en/guides/emergency-fund/">emergency fund</a> safe and accessible.</li>
</ul>

<h2 id="next-step">Your concrete next step</h2>
<ol>
<li>Compare your top three monthly categories (housing/energy, groceries, transport) against last year to gauge your personal inflation.</li>
<li>Match every bucket of money to its time horizon: liquid savings for short-term security, and long-term planning only for money you will not need for many years.</li>
</ol>

<div class="rg-tool">
<h3>Check historical purchasing power yourself (optional)</h3>
<p>Test any amount and time period for the US, UK, Eurozone, Germany and Austria using official annual averages—free and without sign-up.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/en/calculators/inflation-calculator/">Open Inflation Calculator</a>
<a class="btn" href="/en/guides/etf-savings-plan/">Next: ETF Savings Plan Guide</a>
</div>
</div>
""",
        faq=[
            ('Why do prices stay high even when the inflation rate falls?', 'The inflation rate only measures how fast prices are rising compared to a year earlier. A drop from 8% to 2% means prices are still rising—just more slowly from the higher level.'),
            ('Why does my personal inflation feel higher than official figures?', 'Official indices average hundreds of goods across all households. If your spending is concentrated in categories that rose faster—such as rent or food—your personal inflation exceeds the headline average.'),
            ('Should I stop holding an emergency fund because of inflation?', 'No. Your emergency fund protects you from costly debt or forced asset sales. Moderate purchasing-power erosion on a liquid savings cushion is a far smaller risk than losing 30% in stocks right when you need cash.'),
        ],
        sources=[
            ('UK Office for National Statistics (ONS)', 'Inflation and price indices', 'https://www.ons.gov.uk/economy/inflationandpriceindices'),
            ('Bank of England', 'Inflation and the 2% target', 'https://www.bankofengland.co.uk/monetary-policy/inflation'),
            ('Federal Reserve', 'Why does the Federal Reserve aim for inflation of 2 percent?', 'https://www.federalreserve.gov/faqs/economy_14400.htm'),
            ('European Central Bank (ECB)', 'Two percent inflation target', 'https://www.ecb.europa.eu/mopo/strategy/pricestab/html/index.en.html'),
            ('Eurostat', 'Harmonised Index of Consumer Prices (HICP)', 'https://ec.europa.eu/eurostat/web/hicp'),
            ('Destatis (English)', 'Consumer Price Index Germany', 'https://www.destatis.de/EN/Themes/Economy/Prices/Consumer-Price-Index/_node.html'),
        ],
        related=[
            ('/en/calculators/inflation-calculator/', 'Inflation calculator', 'Official US, UK, Eurozone, DE and AT data'),
            ('/en/guides/emergency-fund/', 'Emergency fund guide', 'How much cash should stay liquid'),
            ('/en/guides/etf-savings-plan/', 'ETF savings plan guide', 'How long-term compounding and fees work'),
            ('/en/guides/', 'All financial guides', 'Core guides with worked examples and primary sources'),
        ],
    ),
    dict(
        slug='etf-savings-plan',
        de_slug='etf-sparplan-verstehen',
        icon='sparplan',
        title='ETF Savings Plan Explained: Fees (TER), Compounding & Risks',
        h1='ETF savings plan explained: how fees, compounding and risks work over time',
        desc='Index vs. ETF vs. savings plan explained clearly: worked €200/month example over 5–30 years, 0.20% vs. 1.50% fee impact (€11,852 difference), risks and primary sources.',
        short='ETF savings plan guide',
        teaser='How index funds, ongoing fees (TER) and compounding work—with €200/month math and risks',
        reading_time='7 min',
        tldr=(
            '<p><strong>Short answer:</strong> An <strong>ETF savings plan</strong> automatically invests a fixed amount '
            'each month into an exchange-traded index fund. Instead of picking individual stocks, a broadly diversified '
            'ETF tracks an entire market index. Over decades, the biggest controllable factors are <strong>time in the '
            'market, broad diversification, low ongoing fees</strong> and staying invested through market swings.</p>'
            '<p><strong>Worked example (hypothetical model, not a promise):</strong> Investing <strong>€200/month</strong> '
            'for <strong>20 years</strong> equals <strong>€48,000</strong> paid in. At a hypothetical <strong>5% annual '
            'return</strong> net of fees (before tax), the model grows to <strong>€81,160.90</strong> (€33,160.90 from '
            'compounding). Just 1.30 percentage points in extra annual fees (1.50% vs. 0.20%) reduces the 20-year result '
            'by <strong>€11,852.35</strong>.</p>'
        ),
        toc=[
            ('basics', 'Index, ETF and savings plan—clearly separated'),
            ('example', 'Worked example: €200/month over 5 to 30 years'),
            ('fees', 'Why low ongoing fees (TER) save thousands over decades'),
            ('taxes-risks', 'Taxes, volatility and clear limits'),
            ('next-step', 'Your concrete next step'),
            ('faq', 'Frequently asked questions'),
        ],
        body="""
<h2 id="basics">Index, ETF and savings plan—clearly separated</h2>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Term</th><th>What it is</th><th>Practical note</th></tr></thead>
<tbody>
<tr><td><strong>Index</strong></td><td>A rule-based basket measuring a defined group of securities (e.g. global large and mid-cap companies).</td><td>You cannot buy an index directly—you buy a fund designed to track it.</td></tr>
<tr><td><strong>ETF (Exchange Traded Fund)</strong></td><td>A regulated, exchange-traded fund that passively tracks an index. Fund assets are typically segregated from the broker’s own balance sheet.</td><td>Segregation protects against broker insolvency—it does <em>not</em> protect against stock-market losses.</td></tr>
<tr><td><strong>Savings plan</strong></td><td>An automated recurring buy order (e.g. monthly €100 or €200), often supporting fractional shares.</td><td>Builds a repeatable habit independent of daily headlines and can be paused or changed anytime.</td></tr>
</tbody>
</table></div>
<p><strong>Accumulating vs. distributing ETFs:</strong> <em>Accumulating</em> ETFs automatically reinvest dividends inside the fund; <em>distributing</em> ETFs pay them out to your cash account. For compounding, what matters is whether payouts stay invested.</p>

<h2 id="example">Worked example: €200/month over 5 to 30 years</h2>
<p>This table uses the exact monthly compounding formula of our <a href="/en/calculators/savings-plan-calculator/">Savings Plan Calculator</a> (<code>monthly factor = (1 + annual return)<sup>1/12</sup> − 1</code>) with <strong>€200/month</strong>, <strong>€0 starting balance</strong> and a <strong>hypothetical 5% annual return</strong> (before taxes and inflation; identical in $ or £):</p>
<div class="rg-box">
<span class="rg-tag">Model calculation (hypothetical · not a forecast)</span>
<h3>€200 per month at a constant 5% p.a. (before tax)</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Horizon</th><th class="num">Paid in</th><th class="num">Model end value</th><th class="num">Compounding gain</th><th class="num">Compounding share</th></tr></thead>
<tbody>
<tr><td>5 years</td><td class="num">€12,000.00</td><td class="num">€13,562.75</td><td class="num">€1,562.75</td><td class="num">11.5%</td></tr>
<tr><td>10 years</td><td class="num">€24,000.00</td><td class="num">€30,872.63</td><td class="num">€6,872.63</td><td class="num">22.3%</td></tr>
<tr><td>15 years</td><td class="num">€36,000.00</td><td class="num">€52,964.92</td><td class="num">€16,964.92</td><td class="num">32.0%</td></tr>
<tr><td>20 years</td><td class="num">€48,000.00</td><td class="num">€81,160.90</td><td class="num">€33,160.90</td><td class="num">40.9%</td></tr>
<tr><td>30 years</td><td class="num">€72,000.00</td><td class="num">€163,075.18</td><td class="num">€91,075.18</td><td class="num">55.8%</td></tr>
</tbody>
</table></div>
<p class="note" style="margin:8px 0 0">Range comparison over 20 years (€48,000 paid in): at <strong>3% p.a.</strong> = <strong>€65,370.89</strong>; at <strong>5% p.a.</strong> = <strong>€81,160.90</strong>; at <strong>7% p.a.</strong> = <strong>€101,507.28</strong>. Real equity returns fluctuate widely, including multi-year downturns.</p>
</div>

<h2 id="fees">Why low ongoing fees (TER) save thousands over decades</h2>
<p>Nobody knows future market returns in advance, but fund fees (Total Expense Ratio / TER and platform/order charges) are known upfront—and deducted every single year, reducing both your capital and future compounding.</p>
<div class="rg-box">
<span class="rg-tag">Worked example: 20-year fee impact</span>
<h3>€200/month at a hypothetical 6.0% gross annual return</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Fee scenario</th><th class="num">Net return p.a.</th><th class="num">Paid in</th><th class="num">Value after 20 yrs</th></tr></thead>
<tbody>
<tr><td>Low-cost index ETF (0.20% ongoing fee)</td><td class="num">5.80%</td><td class="num">€48,000.00</td><td class="num"><strong>€88,684.31</strong></td></tr>
<tr><td>Higher-cost fund/plan (1.50% ongoing fee)</td><td class="num">4.50%</td><td class="num">€48,000.00</td><td class="num">€76,831.96</td></tr>
<tr class="sum"><th>Difference from ongoing fees alone</th><td class="num">−1.30 pp</td><td class="num">identical</td><td class="num">−€11,852.35</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>Total paid in (20 yrs)</span><b>€48,000</b><small>240 months × €200</small></div>
<div><span>Fee drag after 20 yrs</span><b class="neg">€11,852.35</b><small>at identical gross market return</small></div>
<div><span>Equivalent monthly contributions</span><b>~59 months</b><small>nearly five years of your own savings</small></div>
</div>
</div>

<h2 id="taxes-risks">Taxes, volatility and clear limits</h2>
<ul>
<li><strong>Market drawdowns:</strong> Broad equity indices can fall 30% to 50%+ and take years to recover. Equity ETFs generally suit long horizons (often 10–15+ years), not short-term cash needs.</li>
<li><strong>Emergency cash first:</strong> Keep short-term cash in a safe <a href="/en/guides/emergency-fund/">emergency fund</a> so you are never forced to sell during a market drop.</li>
<li><strong>Concentration &amp; currency risk:</strong> Sector or single-country ETFs swing much harder than broad global indices, and even world indices often carry heavy US or sector weights plus currency exposure.</li>
<li><strong>Taxes depend on residence:</strong> Dividends and capital gains are taxed according to your tax residence (e.g. UK ISA/dividend/CGT rules, US brokerage/IRA/401(k) rules, or German flat tax/Vorabpauschale). Compare headline rates in our <a href="/en/calculators/taxes-by-residence/">Taxes by Residence tool</a>; always verify personal tax rules.</li>
</ul>

<h2 id="next-step">Your concrete next step</h2>
<ol>
<li>Secure your emergency cushion and clear expensive consumer debt before committing to recurring equity investments.</li>
<li>Choose a monthly amount you can leave untouched through a multi-year market downturn.</li>
<li>Read the fund’s official Key Information Document (KID) or prospectus—check index coverage, ongoing fees (TER) and any broker execution charges.</li>
</ol>

<div class="rg-tool">
<h3>Model your own savings plan (optional)</h3>
<p>Test your own monthly amount, starting balance, time horizon and multiple return assumptions (such as 3%, 5% and 7%) without sign-up.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/en/calculators/savings-plan-calculator/">Open Savings Plan Calculator</a>
<a class="btn" href="/en/guides/four-percent-rule-withdrawal-plan/">Next: 4% Rule &amp; Withdrawal Plan</a>
</div>
</div>
""",
        faq=[
            ('What return should I enter in a savings plan calculator?', 'There is no guaranteed return. Always test a range—for instance a cautious 3–4%, a middle 5–6% and a higher scenario—and keep fees, taxes and inflation in mind.'),
            ('Are accumulating or distributing ETFs better?', 'Both track the same underlying index. Accumulating ETFs reinvest payouts automatically for simplicity; distributing ETFs pay cash out, which some investors prefer for cash flow or tax allowances depending on their country.'),
            ('Can I lose money in an ETF savings plan?', 'Yes. Equity ETFs fluctuate daily and can drop significantly during recessions. Diversification lowers single-company risk, not overall market risk.'),
        ],
        sources=[
            ('SEC Investor.gov', 'Mutual Funds and Exchange-Traded Funds (ETFs)', 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/mutual-funds-and-exchange-traded-2'),
            ('SEC Investor.gov', 'What is compound interest?', 'https://www.investor.gov/additional-resources/information/youth/teachers-classroom-resources/what-compound-interest'),
            ('SEC Investor.gov', 'Assessing your risk tolerance', 'https://www.investor.gov/introduction-investing/getting-started/assessing-your-risk-tolerance'),
            ('GOV.UK', 'Tax on dividends (UK)', 'https://www.gov.uk/tax-on-dividends'),
            ('GOV.UK', 'Capital Gains Tax (UK)', 'https://www.gov.uk/capital-gains-tax'),
        ],
        related=[
            ('/en/calculators/savings-plan-calculator/', 'Savings plan calculator', 'Test monthly contributions, horizon and compounding'),
            ('/en/guides/four-percent-rule-withdrawal-plan/', '4% rule & withdrawal plan', 'How much portfolio is needed to draw income'),
            ('/en/guides/emergency-fund/', 'Emergency fund guide', 'Why cash security comes before investing'),
            ('/en/guides/', 'All financial guides', 'Core guides with worked examples and primary sources'),
        ],
    ),
    dict(
        slug='four-percent-rule-withdrawal-plan',
        de_slug='vier-prozent-regel-entnahmeplan',
        icon='prozent',
        title='4% Rule & Withdrawal Plan: How Much Portfolio Is Enough?',
        h1='4% rule and withdrawal plan: what the 25× rule really shows—and where it breaks',
        desc='The 4% rule worked out: €1,500/month gap (€450,000 at 4% vs. €600,000 at 3%), sequence-of-returns risk calculated step by step, taxes, longevity and practical buffers.',
        short='4% rule & withdrawal plan',
        teaser='25× vs. 3% rule, €1,500 gap example, sequence-of-returns risk and real-world limits',
        reading_time='7 min',
        tldr=(
            '<p><strong>Short answer:</strong> The <strong>4% rule</strong> is a historical rule of thumb for retirement '
            'withdrawals: withdraw <strong>4%</strong> of your starting portfolio in year one, then adjust that cash '
            'amount for inflation each year. In reverse, that equals <strong>25× your annual spending gap</strong> '
            '(spending minus reliable income such as pensions). It comes from historical 30-year US data—it is a rough '
            'starting point, <strong>not a guarantee</strong>.</p>'
            '<p><strong>Worked example at a glance:</strong> With <strong>€2,500/month spending</strong> and '
            '<strong>€1,000/month pension income</strong>, the gap is <strong>€1,500/month</strong> '
            '(<strong>€18,000/year</strong>). That implies <strong>€450,000</strong> at 4%, <strong>€514,286</strong> at '
            '3.5%, and <strong>€600,000</strong> at a cautious 3% (before taxes and fees).</p>'
        ),
        toc=[
            ('origin', 'Where the 4% rule comes from—and what it actually says'),
            ('example', 'Worked example: €1,500 monthly gap at 4%, 3.5% and 3%'),
            ('sequence', 'Sequence-of-returns risk calculated step by step'),
            ('limits', 'Real-world limits: taxes, longevity, inflation and healthcare'),
            ('buffers', 'How to make a withdrawal plan more resilient'),
            ('next-step', 'Your concrete next step'),
            ('faq', 'Frequently asked questions'),
        ],
        body="""
<h2 id="origin">Where the 4% rule comes from—and what it actually says</h2>
<p>The rule originates from historical US backtests (William Bengen 1994 and the 1998 Trinity Study) examining what initial withdrawal rate a diversified stock-and-bond portfolio sustained over <strong>30-year periods</strong> without running out of money.</p>
<ul>
<li><strong>Avoid a common misunderstanding:</strong> It does <em>not</em> mean taking 4% of whatever your portfolio is worth each year. It means <strong>4% of the starting balance in year one</strong>, then increasing that cash withdrawal by inflation every year thereafter.</li>
<li><strong>Target portfolio formula:</strong> <code>Target portfolio = Annual spending gap ÷ Withdrawal rate</code>. Dividing by <code>0.04</code> is identical to multiplying by <strong>25</strong>.</li>
</ul>

<h2 id="example">Worked example: €1,500 monthly gap at 4%, 3.5% and 3%</h2>
<p>Your portfolio rarely has to fund 100% of your living costs—only the <strong>gap after dependable income</strong> (such as state/workplace pensions or net rental income). All figures below are model values before taxes and fees (identical in $ or £):</p>
<div class="rg-box">
<span class="rg-tag">Worked example (model · before taxes &amp; fees)</span>
<h3>€2,500/month spending minus €1,000/month pension = €1,500/month gap (€18,000/year)</h3>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Initial withdrawal rate</th><th class="num">Multiplier</th><th class="num">Target starting portfolio</th><th>Typical use</th></tr></thead>
<tbody>
<tr><td><strong>4.0%</strong> (classic rule)</td><td class="num">25.0 ×</td><td class="num"><strong>€450,000</strong></td><td>Historical 30-year US benchmark (before taxes/fees)</td></tr>
<tr><td><strong>3.5%</strong> (middle buffer)</td><td class="num">28.6 ×</td><td class="num"><strong>€514,286</strong></td><td>Extra cushion for taxes, fees or 35–40 year horizons</td></tr>
<tr><td><strong>3.0%</strong> (cautious)</td><td class="num">33.3 ×</td><td class="num"><strong>€600,000</strong></td><td>Stronger margin for early retirement / long horizons</td></tr>
</tbody>
</table></div>
<div class="rg-kpis">
<div><span>Annual spending gap</span><b>€18,000</b><small>12 × €1,500</small></div>
<div><span>Spending lever (at 4%)</span><b class="pos">€30,000</b><small>less needed per €100/mo lower spending</small></div>
<div><span>Spending lever (at 3%)</span><b class="pos">€40,000</b><small>less needed per €100/mo lower spending</small></div>
</div>
<p class="note" style="margin:8px 0 0">Exact intermediate figure: €18,000 ÷ 0.035 = €514,285.71 (rounded €514,286). Combine these inputs with your own savings rate in the <a href="/en/calculators/4-percent-rule-calculator/">4% Rule Calculator</a>.</p>
</div>

<h2 id="sequence">Sequence-of-returns risk calculated step by step</h2>
<p>While saving, falling stock prices let monthly contributions buy more shares. In <strong>retirement</strong>, the math flips: selling shares during an early crash permanently removes units that cannot participate in the recovery.</p>
<div class="rg-box">
<span class="rg-tag">Worked example: sequence-of-returns risk</span>
<h3>€450,000 starting portfolio, €18,000 withdrawn at each year-end (simplified, no inflation/tax)</h3>
<p>Both portfolios experience the <strong>exact same three annual returns (+15%, +10%, −20%)</strong>—simply in reverse order:</p>
<div class="rg-tbl-wrap"><table class="rg-tbl">
<thead><tr><th>Year</th><th class="num">Scenario A: Good years first</th><th class="num">Scenario B: Crash first</th></tr></thead>
<tbody>
<tr><td>Start</td><td class="num">€450,000</td><td class="num">€450,000</td></tr>
<tr><td>End of Year 1</td><td class="num">€499,500 (+15%, −€18,000)</td><td class="num">€342,000 (−20%, −€18,000)</td></tr>
<tr><td>End of Year 2</td><td class="num">€531,450 (+10%, −€18,000)</td><td class="num">€358,200 (+10%, −€18,000)</td></tr>
<tr><td>End of Year 3</td><td class="num"><strong>€407,160</strong> (−20%, −€18,000)</td><td class="num"><strong>€393,930</strong> (+15%, −€18,000)</td></tr>
<tr class="sum"><th>Gap after just 3 years</th><td class="num" colspan="2"><strong>€13,230</strong> worse off after an early downturn</td></tr>
</tbody>
</table></div>
</div>

<h2 id="limits">Real-world limits: taxes, longevity, inflation and healthcare</h2>
<ul>
<li><strong>Taxes and fees reduce net cash:</strong> Selling investments or collecting dividends outside tax-sheltered accounts triggers capital gains or dividend taxes, meaning your gross withdrawal must exceed your net spending need.</li>
<li><strong>Horizons longer than 30 years:</strong> Official life-expectancy tables (such as ONS UK statistics) show many retirees live well into their 80s and 90s; early retirees at 50 or 55 may need 40+ years of funding.</li>
<li><strong>Inflation &amp; healthcare:</strong> High inflation early in retirement compounds required withdrawals permanently (see <a href="/en/guides/inflation-and-purchasing-power/">Inflation guide</a>), and private healthcare or insurance costs must be budgeted in full.</li>
<li><strong>US-centric history:</strong> Twentieth-century US equity returns were historically stronger than many other global markets.</li>
</ul>

<h2 id="buffers">How to make a withdrawal plan more resilient</h2>
<ol>
<li><strong>Hold a cash buffer:</strong> Keep 1 to 3 years of planned net withdrawals in liquid cash so you can avoid selling equities during a downturn.</li>
<li><strong>Use flexible spending rules:</strong> Skipping an inflation raise or trimming discretionary travel after a bad market year dramatically improves long-term sustainability.</li>
<li><strong>Layer income sources:</strong> Combine state/workplace pensions, optional part-time income and portfolio withdrawals rather than relying on one rigid number.</li>
</ol>

<h2 id="next-step">Your concrete next step</h2>
<ol>
<li>Check your official pension forecast (e.g. via GOV.UK State Pension forecast or Social Security) and total your realistic monthly retirement expenses including healthcare.</li>
<li>Calculate your true monthly gap and stress-test it at <strong>3% and 3.5%</strong> alongside 4%.</li>
<li>Plan a dedicated cash buffer and allow a realistic margin for taxes and ongoing fund fees.</li>
</ol>

<div class="rg-tool">
<h3>Calculate your freedom number (optional)</h3>
<p>Test your monthly spending, expected pension income and 3%, 3.5% or 4% withdrawal rates—and see when your current savings rate reaches the target in the model.</p>
<div class="rg-tool-actions">
<a class="btn pri" href="/en/calculators/4-percent-rule-calculator/">Open 4% Rule Calculator</a>
<a class="btn" href="/en/guides/etf-savings-plan/">Previous: ETF Savings Plan Guide</a>
</div>
</div>
""",
        faq=[
            ('Does the 4% rule mean my portfolio lasts forever?', 'No. The original US studies tested 30-year periods where finishing near zero still counted as success. For horizons beyond 30 years or leaving a legacy, 3% to 3.5% offers a wider margin of safety.'),
            ('How do I include my state or workplace pension?', 'Subtract your expected net monthly pension from your planned monthly spending. Only the remaining gap needs to be funded by your portfolio—taking into account the age when the pension actually starts.'),
            ('Should I plan with 3% or 4%?', '4% (25×) is useful for a quick first orientation. For concrete retirement or early-retirement planning after taxes, fees and inflation, 3% to 3.5% is noticeably more resilient.'),
        ],
        sources=[
            ('GOV.UK', 'Plan your retirement income', 'https://www.gov.uk/plan-retirement-income'),
            ('GOV.UK', 'Check your State Pension forecast', 'https://www.gov.uk/check-state-pension'),
            ('UK Office for National Statistics (ONS)', 'Life expectancies in the UK', 'https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/lifeexpectancies'),
            ('UK Office for National Statistics (ONS)', 'Inflation and price indices', 'https://www.ons.gov.uk/economy/inflationandpriceindices'),
            ('GOV.UK', 'Capital Gains Tax (UK)', 'https://www.gov.uk/capital-gains-tax'),
        ],
        related=[
            ('/en/calculators/4-percent-rule-calculator/', '4% rule calculator', 'Compare 3%, 3.5% and 4% targets directly'),
            ('/en/guides/etf-savings-plan/', 'ETF savings plan guide', 'How capital grows through fees and compounding'),
            ('/en/guides/inflation-and-purchasing-power/', 'Inflation and purchasing power', 'Why future withdrawals rise with prices'),
            ('/en/guides/', 'All financial guides', 'Core guides with worked examples and primary sources'),
        ],
    ),
]


def icon_for_href(href):
    if 'emergency' in href:
        return H.ico('notgroschen')
    if 'snowball' in href:
        return H.ico('schneeball')
    if 'debt-free' in href:
        return H.ico('schuldenfrei')
    if 'inflation' in href:
        return H.ico('inflation')
    if 'savings-plan' in href:
        return H.ico('sparplan')
    if '4-percent' in href or 'four-percent' in href:
        return H.ico('prozent')
    if 'wallet' in href:
        return H.ico('wallet')
    if 'calculators' in href:
        return H.ico('sparplan')
    return H.ico('buch')


def render_article(a):
    url = BASE + 'en/guides/' + a['slug'] + '/'
    de_url = BASE + 'ratgeber/' + a['de_slug'] + '/'
    art_ld = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        'headline': a['h1'],
        'description': a['desc'],
        'inLanguage': 'en',
        'datePublished': STAND_ISO,
        'dateModified': STAND_ISO,
        'mainEntityOfPage': url,
        'author': {'@type': 'Organization', 'name': 'FreedomByDan LLC', 'url': BASE + 'impressum/?lang=en'},
        'publisher': {'@type': 'Organization', 'name': 'Money Compass Pro', 'url': BASE + '?lang=en'},
    }
    faq_ld = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}}
            for q, ans in a['faq']
        ],
    }
    bc_ld = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Money Compass Pro', 'item': BASE + '?lang=en'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Guides', 'item': BASE + 'en/guides/'},
            {'@type': 'ListItem', 'position': 3, 'name': a['short'], 'item': url},
        ],
    }
    toc_html = ''.join(f'<li><a href="#{anchor}">{esc(label)}</a></li>' for anchor, label in a['toc'])
    faq_html = ''.join(f'<details><summary>{esc(q)}</summary><p>{esc(ans)}</p></details>' for q, ans in a['faq'])
    sources_html = ''.join(
        f'<li><strong>{esc(org)}:</strong> {esc(label)} – <a href="{esc(href)}" target="_blank" rel="noopener noreferrer">{esc(href.replace("https://", "").rstrip("/"))}</a></li>'
        for org, label, href in a['sources']
    )
    more_html = ''.join(
        H.card(href, icon_for_href(href), esc(label), esc(sub))
        for href, label, sub in a['related']
    )
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(a['title'])} | Money Compass Pro</title><meta name="description" content="{esc(a['desc'])}">
<link rel="canonical" href="{url}"><meta name="theme-color" content="#0E1730">
<link rel="alternate" hreflang="de" href="{de_url}">
<link rel="alternate" hreflang="en" href="{url}">
<link rel="alternate" hreflang="x-default" href="{de_url}">
<meta property="og:type" content="article"><meta property="og:title" content="{esc(a['title'])}"><meta property="og:description" content="{esc(a['desc'])}"><meta property="og:url" content="{url}"><meta property="og:locale" content="en_GB"><meta property="og:image" content="{BASE}screens/desktop-en.webp">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(a['title'])}"><meta name="twitter:description" content="{esc(a['desc'])}"><meta name="twitter:image" content="{BASE}screens/desktop-en.webp">
<link rel="stylesheet" href="/rechner/rechner.css"><link rel="manifest" href="/manifest.en.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png?v=3"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3">
<style>{ARTICLE_CSS}</style>
<script type="application/ld+json">{json.dumps(art_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(bc_ld, ensure_ascii=False)}</script>
{VIS}<link rel="stylesheet" href="/ui.css?v=1"></head><body>
{header_en('/ratgeber/' + a['de_slug'] + '/')}
<main class="wrap">
<nav class="rg-bc" aria-label="Breadcrumb"><a href="/?lang=en">Home</a><span aria-hidden="true">›</span><a href="/en/guides/">Guides</a><span aria-hidden="true">›</span><span>{esc(a['short'])}</span></nav>
<div class="eyebrow">Guide · Financial fundamentals</div>
<h1>{esc(a['h1'])}</h1>
<div class="rg-meta"><span><strong>Money Compass Editorial Team</strong> (<a href="/impressum/?lang=en">FreedomByDan LLC</a>)</span><span>Updated: <time datetime="{STAND_ISO}">{STAND_EN}</time></span><span>Reading time: approx. {esc(a['reading_time'])}</span><span>General financial education, not advice</span></div>
<section class="rg-tldr" aria-label="Short answer">
<div class="rg-tldr-k">At a glance</div>
{a['tldr']}
</section>
<nav class="rg-toc" aria-label="Table of contents">
<b>In this guide</b>
<ol>{toc_html}</ol>
</nav>
<article class="rg-article">
{a['body'].strip()}
<h2 id="faq">Frequently asked questions</h2>
{faq_html}
</article>
<section class="rg-sources" aria-label="Verified primary sources">
<h2>Verified primary sources (as of {STAND_EN})</h2>
<ul>{sources_html}</ul>
</section>
<h2>Matching calculators and further guides</h2>
<div class="more ic">{more_html}</div>
<div class="rg-editorial">
<p><strong>Editorial responsibility:</strong> Money Compass Editorial Team, published by <a href="/impressum/?lang=en">FreedomByDan LLC</a>. Last reviewed and updated on {STAND_EN}. All content provides general financial education and does not replace personal investment, tax, legal or debt advice. Worked examples are model calculations without guarantee.</p>
<p><strong>Editorial independence:</strong> This guide contains no paid placements or partner advertisements. See <a href="/werbung/?lang=en">Advertising and partner links</a> for how the site is funded and how affiliate links on other pages are labelled.</p>
</div>
</main>
{FOOTER}
{CF}
</body></html>
"""


def render_hub():
    url = BASE + 'en/guides/'
    de_url = BASE + 'ratgeber/'
    bc_ld = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Money Compass Pro', 'item': BASE + '?lang=en'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Guides', 'item': url},
        ],
    }
    by_slug = {a['slug']: a for a in ARTICLES}
    steps = [
        ('Build a solid floor', 'Before comparing investments, know how long your cash reserve lasts in an emergency—and what inflation does to idle money.', ['emergency-fund', 'inflation-and-purchasing-power']),
        ('Organise and clear debt', 'Interest drains your monthly margin. Choose a clear payoff order and see what extra payments save.', ['debt-snowball-vs-avalanche']),
        ('Grow and draw wealth', 'Understand how ETF fees and compounding work over decades, and how to stress-test the 4% withdrawal rule.', ['etf-savings-plan', 'four-percent-rule-withdrawal-plan']),
        ('Protect self-custody', 'If you hold crypto, self-custody matters. Compare Ledger and OneKey side by side before buying.', ['hardware-wallet-comparison']),
    ]
    step_items = []
    for idx, (title, desc, slugs) in enumerate(steps, 1):
        cards = []
        for s in slugs:
            if s == 'hardware-wallet-comparison':
                cards.append(H.card('hardware-wallet-comparison/', H.ico('wallet'), 'Hardware wallet comparison', 'Ledger vs. OneKey: prices, security chip, open source and buying checklist'))
            else:
                a = by_slug[s]
                cards.append(H.card(s + '/', H.ico(a['icon']), esc(a['short']), esc(a['teaser'])))
        step_items.append(
            f'<li class="step"><div class="step-h"><span class="step-n">{idx}</span><div><h2>{esc(title)}</h2>'
            f'<p class="guide">{esc(desc)}</p></div></div><div class="more ic">{"".join(cards)}</div></li>'
        )
    next_cards = (
        H.card('/en/calculators/', H.ico('sparplan'), 'All calculators', 'Run the numbers with your own budget, debts and portfolio')
        + H.card('/app/?lang=en', '<span class="ico"><img class="gk-logo" src="/icons/logo-badge.webp?v=3" alt="" aria-hidden="true" width="26" height="26"></span>', 'Open Money Compass Pro', 'All tools in one place—your data stays in your browser')
    )
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Financial Guides: Emergency Fund, Debt, Inflation, ETFs &amp; 4% Rule | Money Compass Pro</title>
<meta name="description" content="Clear financial guides without sign-up: emergency fund sizing, debt snowball vs. avalanche, inflation, ETF savings plans, the 4% rule and hardware wallets.">
<link rel="canonical" href="{url}"><meta name="theme-color" content="#0E1730">
<link rel="alternate" hreflang="de" href="{de_url}">
<link rel="alternate" hreflang="en" href="{url}">
<link rel="alternate" hreflang="x-default" href="{de_url}">
<meta property="og:type" content="website"><meta property="og:title" content="Financial Guides: Emergency Fund, Debt, Inflation, ETFs &amp; 4% Rule | Money Compass Pro"><meta property="og:description" content="Clear financial guides without sign-up: worked examples, primary sources and matching free calculators."><meta property="og:url" content="{url}"><meta property="og:locale" content="en_GB"><meta property="og:image" content="{BASE}screens/desktop-en.webp">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Financial Guides | Money Compass Pro"><meta name="twitter:description" content="Worked examples, verified primary sources and matching calculators—free without sign-up."><meta name="twitter:image" content="{BASE}screens/desktop-en.webp">
<script type="application/ld+json">{json.dumps(bc_ld, ensure_ascii=False)}</script>
<link rel="stylesheet" href="/rechner/rechner.css"><link rel="manifest" href="/manifest.en.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png?v=3"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3">
{VIS}<link rel="stylesheet" href="/ui.css?v=1"></head><body>
{header_en('/ratgeber/')}
<main class="wrap">
<div class="eyebrow">Guides · Financial education</div>
<h1>Financial guides: worked examples, clear limits and verified sources</h1>
<p class="lead">Read step by step without sign-up or paywall: first build a cash floor, then clear debt, then grow and protect wealth. Every guide pairs plain-English math with matching free calculators.</p>
<ol class="steps">{"".join(step_items)}</ol>
<h2 class="next">Ready to apply it?</h2>
<div class="more ic">{next_cards}</div>
<p class="note">Money Compass Editorial Team (<a href="/impressum/?lang=en">FreedomByDan LLC</a>) · Updated: {STAND_EN} · General financial education, not personal financial, tax or legal advice. Editorial guides stay separate from advertising; see <a href="/werbung/?lang=en">Advertising and partner links</a>.</p>
</main>
{FOOTER}
{CF}
</body></html>
"""


def main():
    verify_calculations()
    hub_dir = os.path.join(ROOT, 'en', 'guides')
    os.makedirs(hub_dir, exist_ok=True)
    with open(os.path.join(hub_dir, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(render_hub())
    print('created: en/guides/index.html')
    for a in ARTICLES:
        out_dir = os.path.join(hub_dir, a['slug'])
        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, 'index.html')
        with open(out_path, 'w', encoding='utf-8') as f:
            f.write(render_article(a))
        print('created:', os.path.relpath(out_path, ROOT))


if __name__ == '__main__':
    main()
