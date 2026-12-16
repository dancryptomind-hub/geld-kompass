#!/usr/bin/env python3
"""Baut wl-icons.css: eigene Linien-Symbole als CSS-Masken (Farbe folgt dem Text, keine Emojis, kein Skript).
Einsatz: Klasse 'gk-i gk-i-<name>' am Knopf/Link (Symbol links vom Text) oder 'gk-chip gk-i-<name>' für ein Kärtchen-Symbol."""
from pathlib import Path
from urllib.parse import quote
ICONS = {
    'rocket': "<path d='M12 3c3 2 5 5 5 9l-2 3H9l-2-3c0-4 2-7 5-9z'/><circle cx='12' cy='10' r='1.6'/><path d='M9 15l-3 2 1-4M15 15l3 2-1-4M10 18l2 3 2-3'/>",
    'shield': "<path d='M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'/><path d='M8 12l3 3 5-6'/>",
    'coins': "<ellipse cx='9' cy='7' rx='5' ry='2.5'/><path d='M4 7v5c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7M4 12v5c0 1.4 2.2 2.5 5 2.5 1.6 0 3-.3 4-.9'/><circle cx='17' cy='15' r='4'/><path d='M17 13.4v3.2M15.6 15h2.8'/>",
    'link': "<path d='M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'/>",
    'users': "<circle cx='9' cy='8' r='3'/><circle cx='17' cy='9' r='2.5'/><path d='M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 14.5c3 0 5.5 2.2 5.5 5.5'/>",
    'calendar': "<rect x='4' y='5' width='16' height='15' rx='2'/><path d='M4 10h16M8 3v4M16 3v4'/>",
    'copy': "<rect x='9' y='9' width='11' height='11' rx='2'/><path d='M5 15V6a2 2 0 0 1 2-2h9'/>",
    'mail': "<rect x='3' y='5' width='18' height='14' rx='2'/><path d='M3 7l9 6 9-6'/>",
    'phone': "<rect x='7' y='2.5' width='10' height='19' rx='2.5'/><path d='M11 18h2'/>",
    'building': "<path d='M4 21V5l8-2v18M12 9h8v12M7 9h2M7 13h2M7 17h2M15 13h2M15 17h2M3 21h18'/>",
    'code': "<path d='M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14'/>",
    'calc': "<path d='M5 3h14v18H5zM8 7h8M8 11h2M12 11h2M8 15h2M12 15h2M16 11v6'/>",
}
css = ["/* Erzeugt von scripts/build_icons.py – nicht von Hand ändern. */",
       ".gk-i::before,.gk-chip::before{content:'';display:inline-block;flex:none;width:1.2em;height:1.2em;background:currentColor;-webkit-mask:var(--gk-ic) center/contain no-repeat;mask:var(--gk-ic) center/contain no-repeat;transition:transform .18s ease}",
       ".gk-i::before{margin-right:.5em;vertical-align:-.22em}",
       ".btn.gk-i::before,.eb-cta.gk-i::before{margin-right:0}",
       ".btn.gk-i,.eb-cta.gk-i{gap:.5em}",
       "a.gk-i:hover::before,button.gk-i:hover::before{transform:translateY(-2px) scale(1.08)}",
       "a.gk-i-link:hover::before,button.gk-i-link:hover::before,a.gk-i-copy:hover::before,button.gk-i-copy:hover::before{transform:scale(1.12)}",
       "@media(prefers-reduced-motion:reduce){.gk-i::before,.gk-chip::before{transition:none}a.gk-i:hover::before,button.gk-i:hover::before{transform:none}}",
       ".gk-chip{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;color:var(--gold,#c99227);background:rgba(227,181,90,.14);border:1px solid rgba(227,181,90,.42);margin:0 10px 0 0;flex:none;vertical-align:middle}",
       ".gk-chip::before{width:24px;height:24px}"]
for n, body in ICONS.items():
    svg = ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' "
           "stroke-linecap='round' stroke-linejoin='round'>" + body + "</svg>")
    css.append(".gk-i-%s{--gk-ic:url(\"data:image/svg+xml,%s\")}" % (n, quote(svg, safe="/:=' ,.-")))
Path(__file__).resolve().parent.parent.joinpath('wl-icons.css').write_text('\n'.join(css) + '\n')
print('ok', len(ICONS))
