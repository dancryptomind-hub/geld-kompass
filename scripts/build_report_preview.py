#!/usr/bin/env python3
"""Baut die Report-Vorschau (app/report-vorschau.{de,en}.html) aus dem Beispiel-Report-Baustein.
Der Baustein (app/beispiel-report.*.html) ist nur ein Textstück ohne Gestaltung; die Vorschau im Plus-Dialog
braucht eine vollständige Seite im Design der übrigen Plus-Vorschauen. Danach: python3 scripts/csp.py"""
import re, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = """
*{box-sizing:border-box}html{color-scheme:dark}
body{margin:0;padding:18px 14px 28px;background:radial-gradient(1200px 500px at 50% -10%,#1d2c5a 0,#0e1730 60%);color:#18202f;font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.paper{max-width:860px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.45)}
.frhead{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:26px 32px;background:linear-gradient(135deg,#0e1730,#1b2a57);color:#fff;border-bottom:4px solid #e3b55a}
.frhead small{color:#e3b55a;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:12px}
.frhead h1{margin:4px 0 6px;font-size:28px;line-height:1.15;color:#fff}.frhead p{margin:0;color:#c5cde0;font-size:13px}
.frbig{--p:0;flex:none;width:112px;height:112px;border-radius:50%;display:grid;place-items:center;text-align:center;background:conic-gradient(#e3b55a calc(var(--p)*1%),rgba(255,255,255,.14) 0);position:relative}
.frbig::before{content:"";position:absolute;inset:9px;border-radius:50%;background:#14214a}
.frbig b,.frbig small{position:relative;display:block}.frbig b{font-size:26px;color:#e3b55a;line-height:1}.frbig small{color:#c5cde0;font-size:11px;text-transform:none;letter-spacing:0;font-weight:500;margin-top:-26px}
section{padding:6px 32px 4px}
h2{font-size:17px;margin:26px 0 12px;color:#0e1730;display:flex;align-items:center;gap:10px}h2::before{content:"";width:5px;height:20px;border-radius:3px;background:#e3b55a}
.frgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.frk{background:#f6f8fc;border:1px solid #e1e6f0;border-top:3px solid #e3b55a;border-radius:10px;padding:12px 13px}
.frk small{display:block;color:#5b6576;font-size:12px;font-weight:600}.frk b{display:block;font-size:20px;margin:3px 0 2px;color:#0e1730;line-height:1.2}.frk span{display:block;font-size:12px;color:#5b6576;line-height:1.4}
.frt{width:100%;border-collapse:collapse;margin-top:14px;font-size:13.5px}.frt th{background:#0e1730;color:#fff;font-weight:600;text-align:left;padding:8px 10px}.frt td{padding:8px 10px;border-bottom:1px solid #e1e6f0}.frt tr:nth-child(even) td{background:#f6f8fc}.frt th:first-child{border-radius:8px 0 0 0}.frt th:last-child{border-radius:0 8px 0 0}
ul{padding-left:20px}li{margin:7px 0}p{margin:8px 0}
.frsteps{list-style:none;padding:0;counter-reset:s}.frsteps li{counter-increment:s;position:relative;margin:10px 0;padding:12px 14px 12px 54px;background:#f6f8fc;border:1px solid #e1e6f0;border-radius:10px}
.frsteps li::before{content:counter(s);position:absolute;left:14px;top:12px;width:28px;height:28px;border-radius:50%;background:#0e1730;color:#e3b55a;font-weight:700;display:grid;place-items:center}
.frsteps b{display:block;color:#0e1730}.frsteps span{color:#5b6576;font-size:14px}
.frfoot{margin:26px 0 0;padding:14px 32px 20px;font-size:11.5px;color:#5b6576;border-top:1px solid #e1e6f0;background:#fafbfd}
@media (max-width:720px){.frgrid{grid-template-columns:1fr 1fr}.frhead{padding:20px;flex-direction:column;align-items:flex-start}section{padding:4px 18px}.frfoot{padding:14px 18px 20px}.frhead h1{font-size:23px}}
"""
for lang in ("de", "en"):
    src = open(f"{ROOT}/app/beispiel-report.{lang}.html", encoding="utf-8").read()
    src = re.sub(r"<!--.*?-->\s*", "", src, flags=re.S)
    src = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', "", src)
    m = re.search(r'class="frbig"><b>\s*([\d.,]+)', src)
    pct = float(m.group(1).replace(",", ".")) if m else 0
    src = src.replace('class="frbig"', f'class="frbig" style="--p:{pct:g}"', 1)
    title = "Dein Freiheits-Report · Vorschau" if lang == "de" else "Your Freedom Report · Preview"
    html = f'<!doctype html>\n<html lang="{lang}" data-theme="dark">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="robots" content="noindex">\n<title>{title}</title>\n<style>{CSS}</style>\n</head>\n<body>\n<main class="paper">\n{src}\n</main>\n</body>\n</html>\n'
    open(f"{ROOT}/app/report-vorschau.{lang}.html", "w", encoding="utf-8").write(html)
    print("ok", lang, pct)
