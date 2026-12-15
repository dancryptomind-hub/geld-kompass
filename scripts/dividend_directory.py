"""Update the public security directory independently of dividend coverage.

Official index files can be imported as UTF-8 CSV with symbol,name and optional
isin,dividend_symbol columns. Symbols must be exchange-qualified where needed.
"""
import argparse
import csv
import datetime as dt
import io
import json
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlparse
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "dividenden-kalender" / "market-directory.json"
NASDAQ = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt"
MARKETS = {"r1000": (900, 1150), "r2000": (1800, 2200), "sxxp": (600, 600)}


def nasdaq_snapshot(text):
    lines = text.strip().splitlines()
    footer = lines[-1].split("|", 1)[0]
    if not footer.startswith("File Creation Time: "):
        raise ValueError("Missing Nasdaq file creation timestamp")
    stamp = footer.removeprefix("File Creation Time: ")
    date = dt.datetime.strptime(stamp.strip()[:8], "%m%d%Y").date()
    rows = [
        {"s": row["Symbol"], "n": row["Security Name"], "d": row["Symbol"]}
        for row in csv.DictReader(lines[:-1], delimiter="|")
        if row["Test Issue"] == "N" and row["ETF"] == "N" and row["NextShares"] == "N"
    ]
    if len({row["s"] for row in rows}) != len(rows) or len(rows) < 2500:
        raise ValueError("Nasdaq directory looks incomplete or contains duplicates")
    return {"asOf": date.isoformat(), "source": NASDAQ, "rows": rows}


def import_index(market, path, date, source):
    url = urlparse(source)
    if url.scheme != "https" or not url.hostname or url.username or url.password:
        raise ValueError("Index source must be a public HTTPS URL")
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = []
        for record in csv.DictReader(file):
            symbol, name = record["symbol"].strip(), record["name"].strip()
            if not symbol or not name:
                raise ValueError(f"{market}: missing name or symbol")
            row = {"s": symbol, "n": name}
            if isin := (record.get("isin") or "").strip():
                row["i"] = isin
            if dividend := (record.get("dividend_symbol") or "").strip():
                row["d"] = dividend
            elif market != "sxxp":
                row["d"] = symbol
            rows.append(row)
    low, high = MARKETS[market]
    if not low <= len(rows) <= high or len({r.get("i", r["s"]) for r in rows}) != len(rows):
        raise ValueError(f"{market}: unexpected count or duplicate security ({len(rows)})")
    return {"asOf": date.isoformat(), "source": source, "rows": rows}


def save_snapshot(market, snapshot):
    data = json.loads(TARGET.read_text(encoding="utf-8")) if TARGET.exists() else {}
    if data.get(market, {}).get("asOf", "") > snapshot["asOf"]:
        raise ValueError(f"{market}: source is older than the current snapshot")
    data[market] = snapshot
    draft = TARGET.with_suffix(".tmp")
    draft.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    draft.replace(TARGET)


def refresh_nasdaq():
    try:
        with urlopen(NASDAQ, timeout=25) as response:
            text = response.read(3_000_000).decode("utf-8-sig")
        save_snapshot("nasdaq", nasdaq_snapshot(text))
    except (URLError, TimeoutError, KeyError, TypeError, ValueError) as exc:
        print(f"Nasdaq directory refresh failed; previous snapshot retained: {exc}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("market", choices=MARKETS)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--as-of", required=True, type=dt.date.fromisoformat)
    parser.add_argument("--source", required=True, help="URL of the official source for the imported list")
    args = parser.parse_args()
    save_snapshot(args.market, import_index(args.market, args.csv, args.as_of, args.source))
