"""Kleine Linien-Symbole (gold, 24 px) für die Übersichtsseiten /rechner/ und /ratgeber/ – ein eigenes Motiv je Punkt.
Gemeinsam genutzt von build_rechner.py und build_ratgeber.py. Stil wie die Symbole in den Kacheln „Dein Freiheits-Report“."""

G = 'fill="none" stroke="#e3b55a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'


def _svg(inner):
    return '<svg viewBox="0 0 24 24" aria-hidden="true" %s>%s</svg>' % (G, inner)


ICONS = {
    # Rechner
    'sparplan': _svg('<path d="M4 19h16"/><path d="M6 16l4-4 3 3 6-7"/><path d="M15 8h4v4"/>'),
    'inflation': _svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10.2c0-1 1.1-1.7 2.5-1.7s2.5.7 2.5 1.7c0 2.3-5 1.2-5 3.6 0 1 1.1 1.7 2.5 1.7s2.5-.7 2.5-1.7"/>'),
    'abo': _svg('<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15"/><path d="M4 20v-5h5"/>'),
    'schuldenfrei': _svg('<path d="M6 21V4"/><path d="M6 5h11l-2.5 3.5L17 12H6"/>'),
    'notgroschen': _svg('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.500-7-10V6z"/><path d="M9.500 12l2 2 3.500-4"/>'),
    'freiheitstage': _svg('<circle cx="12" cy="12" r="3.500"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>'),
    'schneeball': _svg('<circle cx="12" cy="13" r="6"/><path d="M9 11.500h.01M13 15h.01M14 10.500h.01"/><path d="M12 3v2.500M9.500 4.500L12 6l2.500-1.500"/>'),
    'prozent': _svg('<path d="M18 6L6 18"/><circle cx="7.500" cy="7.500" r="2.200"/><circle cx="16.500" cy="16.500" r="2.200"/>'),
    'kreditkarte': _svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>'),
    'waehrung': _svg('<circle cx="9" cy="12" r="5.500"/><path d="M14.500 7.200A5.500 5.500 0 1 1 14.500 16.800"/>'),
    'dividende': _svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/><circle cx="12" cy="15" r="2"/>'),
    'steuern': _svg('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.500 2.500 2.500 14.500 0 17M12 3.500c-2.500 2.500-2.500 14.500 0 17"/>'),
    'einbinden': _svg('<path d="M9 8l-4 4 4 4M15 8l4 4-4 4M13.500 6l-3 12"/>'),
    'buch': _svg('<path d="M4 5.500c2.500-1 5.200-1 8 .8 2.800-1.800 5.500-1.800 8-.8v13c-2.500-1-5.200-1-8 .8-2.800-1.800-5.500-1.800-8-.8z"/><path d="M12 6.300v13"/>'),
    # Ratgeber
    'handy': _svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'),
    'strom': _svg('<path d="M13 3L5.500 13.500H11L10 21l8-11h-5.500z"/>'),
    'versicherung': _svg('<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.500a2 2 0 0 1-4 0"/>'),
    'internet': _svg('<path d="M3.500 9.500a12 12 0 0 1 17 0M6.500 12.800a8 8 0 0 1 11 0M9.500 16a4 4 0 0 1 5 0"/><circle cx="12" cy="19" r="1"/>'),
    'kfz': _svg('<path d="M5 15l1.500-5A2 2 0 0 1 8.400 8.500h7.200a2 2 0 0 1 1.900 1.500L19 15"/><rect x="3" y="15" width="18" height="4" rx="1.500"/><path d="M6.500 17h.01M17.500 17h.01"/>'),
    'konto': _svg('<path d="M3 9l9-5 9 5"/><path d="M5 10v7M9.500 10v7M14.500 10v7M19 10v7M3 20h18"/>'),
    'wallet': _svg('<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7.500a4 4 0 0 1 8 0V10M12 14v2.500"/>'),
}

# Währungs-Plakette: Zeichen statt Linienbild (jede Währung hat ihr eigenes)
SYMBOLE = {'EUR': '€', 'USD': '$', 'GBP': '£', 'CHF': 'Fr.', 'TRY': '₺', 'GEL': '₾', 'MYR': 'RM', 'VND': '₫', 'RUB': '₽', 'PLN': 'zł', 'BTC': '₿', 'THB': '฿'}


def ico(name):
    return '<span class="ico">%s</span>' % ICONS[name]


def sym(text):
    return '<span class="ico sym">%s</span>' % text


def card(href, icon_html, title, small):
    return '<a href="%s">%s<span class="tx">%s<small>%s</small></span></a>' % (href, icon_html, title, small)
