#!/usr/bin/env python3
"""Baut /agb/ (DE + EN auf einer Seite, Sprachumschaltung wie /impressum/) aus legal/agb.de.md und legal/agb.en.md.
Rahmen (Kopf, Fuß, CSP, Styles) kommt aus impressum/index.html, damit das Design identisch bleibt."""
import html, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent

def md_to_html(md: str) -> str:
    out = []
    for raw in md.splitlines():
        line = raw.rstrip()
        if not line.strip():
            continue
        t = line.strip()
        esc = html.escape(t, quote=False)
        esc = re.sub(r'([\w.+-]+@[\w-]+\.[\w.]+)', r'<a href="mailto:\1">\1</a>', esc)
        if t.startswith('### '):
            out.append('<h3>' + esc[4:] + '</h3>')
        elif t.startswith('## '):
            out.append('<h2>' + esc[3:] + '</h2>')
        elif t.startswith('# '):
            out.append('<h1>' + esc[2:] + '</h1>')
        elif re.match(r'^[a-z]\)\s', t) or raw.startswith('   '):
            out.append('<p class="sub">' + esc + '</p>')
        else:
            out.append('<p>' + esc + '</p>')
    return '\n'.join(out)

def main():
    tpl = (ROOT / 'impressum/index.html').read_text(encoding='utf-8')
    de = md_to_html((ROOT / 'legal/agb.de.md').read_text(encoding='utf-8'))
    en = md_to_html((ROOT / 'legal/agb.en.md').read_text(encoding='utf-8'))
    head, rest = tpl.split('<main class="legal">', 1)
    _, foot = rest.split('</main>', 1)
    title = 'AGB · Geld-Kompass Pro'
    desc = 'Allgemeine Geschäftsbedingungen des Geld-Kompass Pro (FreedomByDan LLC): Plus, digitale Produkte, White-Label-Lizenzen.'
    head = re.sub(r'<title>.*?</title>', '<title>' + title + '</title>', head)
    head = re.sub(r'(<meta name="description" content=")[^"]*', r'\g<1>' + desc, head)
    head = re.sub(r'(property="og:description" content=")[^"]*', r'\g<1>' + desc, head)
    head = re.sub(r'(property="og:title" content=")[^"]*', r'\g<1>' + title, head)
    head = head.replace('https://geld-kompass.com/impressum/', 'https://geld-kompass.com/agb/')
    head = head.replace('</style>', '.legal h3{font-size:1rem;margin:22px 0 6px}.legal p.sub{margin:2px 0 2px 22px}.legal h1,.legal p,.legal h2,.legal h3{overflow-wrap:anywhere;hyphens:auto}</style>', 1)
    body = ('<main class="legal">\n<div data-l="de">\n' + de + '\n<p><a href="/impressum/">Impressum</a> · <a href="/datenschutz/">Datenschutz</a></p>\n</div>\n'
            '<div data-l="en">\n' + en + '\n<p><a href="/impressum/?lang=en">Legal notice</a> · <a href="/datenschutz/?lang=en">Privacy</a></p>\n</div>\n</main>')
    out = ROOT / 'agb/index.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(head + body + foot, encoding='utf-8')
    print('agb/index.html', len(de), len(en))

if __name__ == '__main__':
    main()
