#!/usr/bin/env python3
"""White-Label-Zahlungen per Wise von Hand freischalten.

Ohne Angaben: offene Zahlungen anzeigen.
Mit Angaben:  wise_freischalten.py REFERENZ WISE-TRANSAKTIONSNUMMER BETRAG
Zugriff läuft ausschließlich über die angemeldete Supabase-CLI.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

PROJECT = "cwznthfefbeglamnwyry"
ROOT = Path(__file__).resolve().parent.parent


def parse_args(reference, transaction, amount):
    """Eingaben streng prüfen, weil sie in SQL eingesetzt werden."""
    reference = reference.strip().upper()
    transaction = transaction.strip().lstrip("#")
    amount = amount.strip().replace(",", ".")
    if not re.fullmatch(r"GK-WISE-[A-Z0-9]{2,6}-[0-9A-F]{8}", reference):
        raise ValueError("Referenz sieht nicht aus wie GK-WISE-XXX-1234ABCD.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{4,60}", transaction):
        raise ValueError("Transaktionsnummer: 4-60 Zeichen, nur Buchstaben, Ziffern, - und _.")
    if not re.fullmatch(r"\d{1,6}(\.\d{1,2})?", amount):
        raise ValueError("Betrag in Euro angeben, z. B. 79 oder 39,00.")
    return reference, transaction.upper(), round(float(amount) * 100)


def query(sql):
    run = subprocess.run(
        ["supabase", "db", "query", f"--remote={PROJECT}", "--yes", "--output-format", "json", sql],
        cwd=ROOT, capture_output=True, text=True, timeout=120,
    )
    try:
        if run.returncode:
            raise ValueError
        return parse_rows(run.stdout)
    except ValueError:
        sys.exit("Datenbankabfrage fehlgeschlagen:\n" + (run.stdout + run.stderr)[-600:])


def parse_rows(output):
    """Die CLI liefert je nach Umgebung eine Liste oder ein Objekt mit "rows"."""
    start = re.search(r"^\s*[\[{]", output, re.M)
    if not start:
        raise ValueError("keine JSON-Antwort")
    data = json.JSONDecoder().raw_decode(output[start.end() - 1:])[0]
    return data if isinstance(data, list) else data.get("rows") or []


OPEN_SQL = """select p.reference, p.amount_cents, p.interval, c.plan, u.email, p.created_at::date as datum
from billing.wise_payments p
join billing.whitelabel_checkouts c on c.id=p.whitelabel_checkout_id
left join auth.users u on u.id=c.user_id
where p.status='pending' {filter} order by p.created_at desc limit 50"""


def show(row):
    zeitraum = "12 Monate" if row["interval"] == "year" else "1 Monat"
    print(f"{row['reference']}  {row['amount_cents'] / 100:.2f} EUR  {row['plan']}  {zeitraum}  "
          f"{row['email']}  bestellt am {row['datum']}")


def confirm(reference, transaction, cents):
    rows = query(OPEN_SQL.format(filter=f"and p.reference='{reference}'"))
    if not rows:
        sys.exit("Keine offene White-Label-Zahlung mit dieser Referenz. Nichts geändert.")
    row = rows[0]
    show(row)
    if cents != row["amount_cents"]:
        sys.exit(f"Betrag passt nicht: erwartet {row['amount_cents'] / 100:.2f} EUR. Nichts geändert.")
    print(f"Wise-Transaktion: {transaction}")
    if input("Ist das Geld in Wise wirklich eingegangen? Zum Freischalten JA tippen: ").strip() != "JA":
        sys.exit("Abgebrochen. Nichts geändert.")
    # status='pending' mit Zeilensperre verhindert, dass eine Zahlung zweimal verlängert.
    done = query(f"""with pay as (select id, lang from billing.wise_payments
 where reference='{reference}' and status='pending' and whitelabel_checkout_id is not null for update)
select billing.fulfill_whitelabel_wise(id,'manual:{transaction}',{cents},coalesce(lang,'de')) as license_id from pay""")
    license_id = done[0]["license_id"] if done else None
    if not license_id:
        sys.exit("Nicht freigeschaltet: Diese Transaktionsnummer wurde schon verwendet "
                 "oder die Zahlung ist nicht mehr offen.")
    # Gleiche Kontorechte wie refreshWhiteLabelEntitlement in _shared/billing.ts.
    result = query(f"""with l as (select * from billing.whitelabel_licenses where id='{license_id}'),
u as (update auth.users a set raw_app_meta_data=coalesce(a.raw_app_meta_data,'{{}}'::jsonb)||jsonb_build_object('gk_whitelabel',
 jsonb_build_object('active',true,'status',l.status,'plan',l.plan,'domain_limit',l.domain_limit,
 'until',(extract(epoch from l.current_period_end)*1000)::bigint,'grace_until',0,'cancel_at_period_end',l.cancel_at_period_end))
 from l where a.id=l.user_id returning a.id)
select status, current_period_end::date as bis from l""")
    print(f"Freigeschaltet. Status {result[0]['status']}, gültig bis {result[0]['bis']}.")


def main(argv):
    if not argv:
        rows = query(OPEN_SQL.format(filter=""))
        if not rows:
            print("Keine offenen Wise-Zahlungen.")
        for row in rows:
            show(row)
        return
    if len(argv) != 3:
        sys.exit(__doc__)
    try:
        values = parse_args(*argv)
    except ValueError as error:
        sys.exit(str(error))
    confirm(*values)


if __name__ == "__main__":
    main(sys.argv[1:])
