#!/usr/bin/env python3
"""Kursfragen (mit Lösungen) und Videoliste in die Datenbank laden.

Die Lösungen dürfen nie ins öffentliche Repository. Darum liest dieses Skript die Dateien der Akademie von ihrem Platz
außerhalb und schreibt nur SQL auf die Standardausgabe:

  python3 scripts/kurs_import.py --kurs <ordner/de> --laengen <laengen.json> | psql "$DATABASE_URL" -v ON_ERROR_STOP=1

--kurs     Ordner mit fragen.md, m01.md … m16.md, pflicht.md
--laengen  {"M01.1.1": 312.4, …, "intro": 90}: Länge jedes Videos in Sekunden (vom Rendern)
--uebungen optional: uebungen-de.json {"M01.1": {"skript": "", "drill": "", "hausaufgabe": ""}}
--laengen  darf zusätzlich "ende" (Abschlussvideo) enthalten.
--pflicht  optional: Textdatei, je Zeile der Fragetext einer weiteren Pflichtfrage (alle P-Fragen sind immer Pflicht)
"""
import argparse, hashlib, json, re, sys
from pathlib import Path


def q(s):
    return "'" + str(s).replace("'", "''") + "'"


def abschnitt(video_id):
    teile = video_id.split(".")
    return ".".join(teile[:2]) if len(teile) == 3 else video_id


def lies_videos(ordner):
    ids = []
    for f in sorted(ordner.glob("*.md")):
        if re.fullmatch(r"m\d\d\.md|pflicht\.md", f.name):
            modul = "P" if f.name == "pflicht.md" else f.stem.upper()
            gefunden = re.findall(r"(?m)^### ((?:M\d\d|P)(?:\.\d+)+) ·", f.read_text())
            falsch = [v for v in gefunden if v.split(".")[0] != modul]
            if falsch:
                raise SystemExit(f"Fehler: {f.name} enthält Videos eines anderen Moduls: {falsch}")
            ids += gefunden
    if len(ids) != len(set(ids)):
        raise SystemExit("Fehler: doppelte Video-Nummer")
    return ids


def lies_fragen(datei, pflicht):
    fragen, unbenutzt = [], set(pflicht)
    for nr, zeile in enumerate(datei.read_text().split("\n"), 1):
        if not re.match(r"(M\d\d|P)\.\d", zeile):
            continue
        t = [x.strip() for x in zeile.split(" | ")]
        if len(t) != 7 or t[1] not in ("W", "A", "U"):
            raise SystemExit(f"Fehler: fragen.md Zeile {nr} hat nicht 7 Spalten mit Art W/A/U")
        ort, art, frage, antworten = t[0], t[1], t[2], t[3:6]
        unbenutzt.discard(frage)
        fid = ort + "-" + hashlib.sha256(frage.encode()).hexdigest()[:10]
        fragen.append((fid, ort, ort.split(".")[0], art, frage, antworten, ort.startswith("P.") or frage in pflicht))
    if unbenutzt:
        raise SystemExit("Fehler: Pflichtfrage nicht in fragen.md: " + sorted(unbenutzt)[0])
    if len({f[0] for f in fragen}) != len(fragen):
        raise SystemExit("Fehler: doppelte Frage")
    return fragen


def lies_uebungen(datei):
    d = json.loads(datei.read_text())
    out = []
    for sektion, u in d.items():
        if not re.fullmatch(r"(M\d\d|P)\.\d+", sektion) or not all(isinstance(u.get(k, ""), str) for k in ("skript", "drill", "hausaufgabe")):
            raise SystemExit(f"Fehler: Übung {sektion!r} hat eine falsche Form")
        out.append((sektion, u.get("skript", ""), u.get("drill", ""), u.get("hausaufgabe", "")))
    return out


def sql_fuer(kurs, laengen, pflicht, uebungen=None):
    videos = lies_videos(kurs)
    if "intro" in laengen:
        videos = ["intro"] + videos
    if "ende" in laengen:
        videos = videos + ["ende"]
    ohne = [v for v in videos if not isinstance(laengen.get(v), (int, float)) or laengen[v] <= 0]
    if ohne:
        raise SystemExit(f"Fehler: {len(ohne)} Videos ohne Länge, z. B. {ohne[:3]}")
    fragen = lies_fragen(kurs / "fragen.md", pflicht)
    out = ["begin;"]
    out.append("delete from billing.partner_course_videos where video_id not in (" + ",".join(q(v) for v in videos) + ");")
    for v in videos:
        modul = v.split(".")[0]
        out.append(f"insert into billing.partner_course_videos(video_id,section_id,module_id,duration_s) values({q(v)},{q(abschnitt(v))},{q(modul)},{float(laengen[v])}) on conflict(video_id) do update set section_id=excluded.section_id,module_id=excluded.module_id,duration_s=excluded.duration_s;")
    # Alte Fragen bleiben für laufende Versuche erhalten, werden aber nicht mehr gezogen.
    out.append("update billing.partner_course_questions set active=false;")
    for fid, ort, modul, art, frage, antworten, muss in fragen:
        out.append(f"insert into billing.partner_course_questions(question_id,section_id,module_id,kind,question,answers,mandatory) values({q(fid)},{q(ort)},{q(modul)},{q(art)},{q(frage)},{q(json.dumps(antworten, ensure_ascii=False))}::jsonb,{'true' if muss else 'false'}) on conflict(question_id) do update set section_id=excluded.section_id,module_id=excluded.module_id,kind=excluded.kind,answers=excluded.answers,mandatory=excluded.mandatory,active=true;")
    if uebungen is not None:
        out.append("delete from billing.partner_course_exercises;")
        for sektion, skript, drill, haus in uebungen:
            out.append(f"insert into billing.partner_course_exercises(section_id,script,drill,homework) values({q(sektion)},{q(skript)},{q(drill)},{q(haus)});")
    out.append("commit;")
    return "\n".join(out) + "\n"


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--kurs", required=True, type=Path)
    a.add_argument("--laengen", required=True, type=Path)
    a.add_argument("--pflicht", type=Path)
    a.add_argument("--uebungen", type=Path)
    x = a.parse_args()
    pflicht = [z.strip() for z in x.pflicht.read_text().split("\n") if z.strip()] if x.pflicht else []
    sys.stdout.write(sql_fuer(x.kurs, json.loads(x.laengen.read_text()), set(pflicht), lies_uebungen(x.uebungen) if x.uebungen else None))


if __name__ == "__main__":
    main()
