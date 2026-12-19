"""Jahresdurchschnitt des HVPI (Eurostat prc_hicp_aind) für Deutschland und den Euroraum.
Grundlage des Inflationsrechners unter /rechner/inflationsrechner/. Kostenlos, ohne API-Schlüssel."""
import csv, datetime as dt, io, json, math, sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_aind'

def fetch(geo):
    last = None
    for ck, cv in (('coicop18', 'TOTAL'), ('coicop', 'CP00')):
        q = dict(lang='DE', unit='INX_A_AVG', geo=geo); q[ck] = cv
        url = BASE + '?' + urlencode(q)
        try:
            data = json.load(urlopen(Request(url, headers={'User-Agent': 'geld-kompass'}), timeout=40))
        except Exception as e:
            last = e; continue
        dims, sizes, dim = data['id'], data['size'], data['dimension']
        if 'time' not in dims or any(s > 1 for d, s in zip(dims, sizes) if d != 'time'):
            last = ValueError('mehrdeutig %s' % dict(zip(dims, sizes))); continue
        t = dim['time']['category']['index']
        inv = {v: k for k, v in t.items()} if isinstance(t, dict) else dict(enumerate(t))
        vals = data['value']
        it = vals.items() if isinstance(vals, dict) else enumerate(vals)
        out = {}
        for k, v in it:
            if isinstance(v, (int, float)) and math.isfinite(v):
                out[inv[int(k)]] = v
        if len(out) > 10:
            return dict(index=dict(sorted(out.items())), base='2015=100', url=url, updated=data.get('updated'))
        last = ValueError('zu wenige Werte')
    raise last

FRED = 'https://fred.stlouisfed.org/series/CPIAUCNS'
FRED_CSV = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS&cosd=1997-01-01'
ALL_MONTHS = set(range(1, 13))
BLS_MISSING_2025 = ALL_MONTHS - {10}

def annual_us(rows):
    monthly = {}
    for row in rows:
        raw = row.get('CPIAUCNS', '').strip()
        if not raw or raw == '.':
            continue
        day = dt.date.fromisoformat(row['observation_date'])
        val = float(raw)
        if day.day != 1 or not math.isfinite(val) or val <= 0:
            raise ValueError('invalid FRED observation')
        year = monthly.setdefault(day.year, {})
        if day.month in year:
            raise ValueError('duplicate FRED observation')
        year[day.month] = val
    means = {}
    for y, months in sorted(monthly.items()):
        # BLS officially used 11 published months for the 2025 annual average.
        expected = BLS_MISSING_2025 if y == 2025 else ALL_MONTHS
        if set(months) == expected:
            means[str(y)] = round(sum(months.values()) / len(months), 3)
    if means.get('2025') != 321.943:
        raise ValueError('FRED 2025 annual result does not match the official BLS 321.943')
    if len(means) < 29 or '2015' not in means:
        raise ValueError('incomplete FRED annual series')
    y = max(monthly)
    month = max(monthly[y])
    base = means['2015']
    return dict(index={k: round(v / base * 100, 2) for k, v in means.items()},
                base='2015=100', url=FRED,
                source='U.S. Bureau of Labor Statistics · CPI-U (CPIAUCNS via FRED)',
                latest_month=dict(date=f'{y:04d}-{month:02d}', index=monthly[y][month]),
                annual_observations={'2025': 11})

def fetch_us():
    with urlopen(Request(FRED_CSV, headers={'User-Agent': 'geld-kompass'}), timeout=30) as response:
        return annual_us(csv.DictReader(io.StringIO(response.read().decode('utf-8-sig'))))

BLS_API = 'https://api.bls.gov/publicAPI/v2/timeseries/data/CUUR0000SA0?annualaverage=true'

def fetch_us_bls(prior):
    # The unauthenticated API supplies recent official monthly and M13 annual observations.
    # Preserve the previously verified older FRED history and the same 2015 scaling.
    if prior.get('base') != '2015=100' or prior.get('index', {}).get('2025') != 135.83:
        raise ValueError('official BLS fallback needs the verified history')
    with urlopen(Request(BLS_API, headers={'User-Agent': 'geld-kompass'}), timeout=30) as response:
        data = json.load(response)
    if data.get('status') != 'REQUEST_SUCCEEDED':
        raise ValueError('BLS request failed')
    series, = data['Results']['series']
    if series['seriesID'] != 'CUUR0000SA0':
        raise ValueError('unexpected BLS series')
    annual, monthly = {}, {}
    for item in series['data']:
        p, y, v = item['period'], item['year'], item['value']
        if v == '-':
            continue
        value = float(v)
        if not math.isfinite(value) or value <= 0 or len(y) != 4 or not y.isdigit():
            raise ValueError('invalid BLS observation')
        if p == 'M13':
            annual[y] = value
        elif p.startswith('M') and len(p) == 3 and p[1:].isdigit() and 1 <= int(p[1:]) <= 12:
            monthly[y + '-' + p[1:]] = value
    if 321.943 != annual.get('2025', 321.943) or not annual or not monthly:
        raise ValueError('incomplete or unexpected BLS snapshot')
    date = max(monthly)
    base = 237.017  # official BLS annual US value for 2015
    idx = {**prior['index'], **{k: round(v / base * 100, 2) for k, v in annual.items()}}
    return {**prior, 'index': dict(sorted(idx.items())), 'latest_month': {'date': date, 'index': monthly[date]},
            'source': 'U.S. Bureau of Labor Statistics · CPI-U (CUUR0000SA0)'}

def current_us(prior):
    def verify(us):
        if us['latest_month']['date'] < prior.get('latest_month', {}).get('date', '') or max(us['index']) < max(prior.get('index') or {'0': None}):
            raise ValueError('US series is older than the last verified snapshot')
        return us
    try:
        return verify(fetch_us())
    except Exception as e:
        print('FRED US nicht nutzbar; amtlicher BLS-Ersatz:', e, file=sys.stderr)
        return verify(fetch_us_bls(prior))

path = Path('data/hicp_annual.json')
previous = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
res = {**previous, 'checked': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
       'source': 'Eurostat · HVPI Jahresdurchschnitt (prc_hicp_aind)'}
for geo in ('DE', 'EA20', 'AT'):
    try: res[geo] = fetch(geo)
    except Exception as e: print('Fehler', geo, e, file=sys.stderr)
try:
    res['US'] = current_us(previous.get('US', {}))
except Exception as e:
    print('Fehler US (letzter bestätigter Stand bleibt erhalten):', e, file=sys.stderr)
if 'DE' not in res: sys.exit('Keine Daten für DE')
json.dump(res, open('data/hicp_annual.json', 'w'), ensure_ascii=False, indent=1)
print('ok', {k: len(v['index']) for k, v in res.items() if isinstance(v, dict)})
