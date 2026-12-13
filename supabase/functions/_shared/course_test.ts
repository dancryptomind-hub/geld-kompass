// Regeln für Videofortschritt, Gäste, Prüfungsziehung, Bewertung, Wartezeit. Nur erfundene Fragen.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { bewerte, darfSehen, fuerClient, gesehen, meldung, MODULE, pruefungBestanden, wartenBis, zertifikatNummer, ziehe, ziehePruefung, type Frage, type Sitzung, type Spanne } from "./course.ts";

const s0 = (t = 0): Sitzung => ({ start: t, pos: 0, zeit: t, spielt: true, gutS: 0 });

function schaue(dauer: number, schritt: number, abstand: number) {
  let s = s0(), spans: Spanne[] = [];
  for (let t = abstand, p = schritt; p <= dauer + schritt - 1; t += abstand, p += schritt) {
    const r = meldung(s, Math.min(p, dauer), true, t * 1000);
    s = r.sitzung; if (r.neu) spans.push(r.neu);
  }
  return spans;
}

Deno.test("normales und 1,5-faches Abspielen zählt; doppeltes Tempo und Vorspulen nicht", () => {
  assert(gesehen(schaue(300, 10, 10), 300));
  assert(gesehen(schaue(300, 15, 10), 300));
  assert(!gesehen(schaue(300, 20, 10), 300));
  const r = meldung(s0(), 290, true, 10_000);
  assertEquals(r.neu, null);
  assert(!gesehen([[290, 300]], 300));
});

Deno.test("Spielraum lässt sich nicht durch sofortiges Neustarten sammeln", () => {
  assertEquals(meldung(s0(1000), 3, true, 1050).neu, null); // 50 ms nach dem Start
});

Deno.test("Pause, Funkstille und Rückspulen zählen nicht", () => {
  assertEquals(meldung({ ...s0(), spielt: false }, 10, true, 10_000).neu, null);
  assertEquals(meldung(s0(), 40, true, 40_000).neu, null);
  assertEquals(meldung({ ...s0(), pos: 50 }, 10, true, 10_000).neu, null);
});

Deno.test("Gäste: nur Einführung und Modul 1", () => {
  assertEquals(["intro", "M01.1.1", "M01.0", "M02.1.1", "P.1.1"].map((v) => darfSehen(v, false)), [true, true, true, false, false]);
  assert(darfSehen("M16.8.1", true));
  assertEquals([darfSehen("ende", false), darfSehen("ende", true)], [false, true]); // Abschlussvideo nur für Partner
});

const pool: Frage[] = MODULE.flatMap((m) => Array.from({ length: 6 }, (_, i): Frage => ({
  id: `${m}-${i}`, section: `${m}.1`, module: m, kind: (["W", "A", "A", "A", "U", "U"] as const)[i], question: `F ${m} ${i}`, answers: ["richtig", "falsch1", "falsch2"], mandatory: m === "P" && i < 4,
})));

Deno.test("Prüfung: 30 Fragen, alle Pflichtfragen, jedes Modul, Wissen zuerst, 10/12/8", () => {
  for (let n = 0; n < 50; n++) {
    const f = ziehePruefung(pool)!;
    assertEquals(f.length, 30);
    assertEquals(new Set(f.map((x) => x.id)).size, 30);
    for (const m of MODULE) assert(f.some((x) => x.module === m), m);
    for (const p of pool.filter((x) => x.mandatory)) assert(f.some((x) => x.id === p.id));
    assertEquals(["W", "A", "U"].map((k) => f.filter((x) => x.kind === k).length), [10, 12, 8]);
    assertEquals(f.map((x) => x.kind).join(""), "W".repeat(10) + "A".repeat(12) + "U".repeat(8));
  }
  assertEquals(ziehePruefung(pool.filter((x) => x.module !== "M09")), null);
});

Deno.test("Lösungen verlassen den Server nicht; Antworten werden gemischt und richtig bewertet", () => {
  const f = pool[0], g = ziehe(f, () => 0);
  const c = fuerClient(g, f) as Record<string, unknown>;
  assertEquals(Object.keys(c).sort(), ["answers", "id", "kind", "module", "question"]);
  assert(g.order[0] !== 0, "richtige Antwort steht nicht fest an erster Stelle");
  const fragen = new Map(pool.map((x) => [x.id, x]));
  const gez = ziehePruefung(pool)!.map((x) => ziehe(x, Math.random));
  const alle = Object.fromEntries(gez.map((x) => [x.id, x.order.indexOf(0)]));
  assertEquals(bewerte(gez, alle, fragen), { richtig: 30, pflichtFalsch: 0, schwach: [] });
  assertEquals(bewerte(gez, {}, fragen).richtig, 0);
  assertEquals(bewerte(gez, Object.fromEntries(gez.map((x) => [x.id, "0"])), fragen).richtig, 0);
});

Deno.test("Bestehen nur mit 24 von 30 UND allen Pflichtfragen", () => {
  assert(pruefungBestanden(24, 0));
  assert(!pruefungBestanden(23, 0));
  assert(!pruefungBestanden(30, 1));
});

Deno.test("24 Stunden Wartezeit und zufällige Zertifikatsnummer", () => {
  assertEquals(wartenBis(null, 5), 0);
  assert(wartenBis(0, 23 * 3600_000) > 0);
  assertEquals(wartenBis(0, 24 * 3600_000), 0);
  assert(/^GKP-2026-[0-9A-Z]{8}$/.test(zertifikatNummer(2026)));
  assert(zertifikatNummer(2026) !== zertifikatNummer(2026));
});
