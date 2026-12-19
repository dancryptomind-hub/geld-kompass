// Regeln für Videofortschritt, Gruppen-Modus, Quiz und Abschlussprüfung. Reine Funktionen (Server-Zeit in Millisekunden),
// ohne Datenbank; die Videolänge kommt immer vom Server. Ausgangspunkt: Entwurf der Akademie (partner-akademie/pruefung/ansehen).

export const TEMPO_MAX = 1.5; // schnellstes erlaubtes Abspielen
export const TOLERANZ_S = 3; // Spielraum für Netz-Verzögerung, einmal je Sitzung
export const MAX_LUECKE_S = 30; // längere Funkstille zählt nicht
export const GESEHEN_AB = 0.95;
export const CODE_GUELTIG_S = 120;
export const BESTAETIGEN_INNERHALB_S = 60;
export const MAX_MITGLIEDER = 8;
export const PRUEFUNG_FRAGEN = 30;
export const PRUEFUNG_BESTANDEN_AB = 24;
export const WARTEZEIT_H = 24;
export const QUIZ_BESTANDEN_ANTEIL = 0.8;
export const MODULE = [...Array.from({ length: 16 }, (_, i) => `M${String(i + 1).padStart(2, "0")}`), "P"];

// Vorerst ausgeblendete Module (Dan, 16.12.: "Bezahlte Werbung" auslassen). Der Kursbestand bleibt vollständig in der Datenbank.
// Server-Einstellung COURSE_HIDDEN_MODULES: nicht gesetzt = M12; leer = alles sichtbar. Anzeige-Nummern rücken nach, die Kennungen bleiben.
export const AUSGEBLENDET_STANDARD = "M12";
export const ausgeblendet = (einstellung?: string) => new Set((einstellung ?? AUSGEBLENDET_STANDARD).split(",").map((m) => m.trim()).filter(Boolean));

export type Spanne = [number, number];
export type Sitzung = { start: number; pos: number; zeit: number; spielt: boolean; gutS: number };

// Eine Meldung des Players. Gutgeschrieben wird nur, was in der vergangenen Zeit wirklich laufen konnte.
export function meldung(s: Sitzung, pos: number, spielt: boolean, jetzt: number): { sitzung: Sitzung; neu: Spanne | null } {
  const dt = (jetzt - s.zeit) / 1000;
  const weg = pos - s.pos;
  const seit = (jetzt - s.start) / 1000;
  const budget = seit * TEMPO_MAX + Math.min(TOLERANZ_S, seit); // Spielraum erst mit der Zeit, sonst ließe er sich durch ständiges Neustarten sammeln
  const zaehlt = s.spielt && weg > 0 && dt <= MAX_LUECKE_S && weg <= dt * TEMPO_MAX + TOLERANZ_S && s.gutS + weg <= budget;
  return {
    sitzung: { ...s, pos, spielt, zeit: jetzt, gutS: s.gutS + (zaehlt ? weg : 0) },
    neu: zaehlt ? [s.pos, pos] : null,
  };
}

export function vereine(spannen: Spanne[]): Spanne[] {
  const aus: Spanne[] = [];
  for (const [a, b] of [...spannen].sort((x, y) => x[0] - y[0])) {
    const l = aus[aus.length - 1];
    if (l && a <= l[1]) l[1] = Math.max(l[1], b);
    else aus.push([a, b]);
  }
  return aus;
}

export function gesehen(spannen: Spanne[], dauerS: number): boolean {
  const s = vereine(spannen).reduce((n, [a, b]) => n + Math.max(0, Math.min(b, dauerS) - Math.max(a, 0)), 0);
  return dauerS > 0 && s >= dauerS * GESEHEN_AB;
}

export const fehlt = (noetig: string[], fertig: Set<string>) => noetig.filter((v) => !fertig.has(v));

// Reihenfolge (Dan, 14.12.): Eine Lektion (Abschnitt) öffnet erst, wenn die vorherige abgeschlossen ist: alle Videos gesehen und,
// falls der Abschnitt ein Quiz hat, das Quiz bestanden. Abgeschlossene Lektionen bleiben offen. Es gibt keinen Schalter, der das aufhebt.
export type KursVideo = { id: string; section: string; module: string };
export type Lektion = { id: string; videos: string[] };
const rangAbschnitt = (s: string) => Number(s.split(".")[1] || 0);
export function lektionen(videos: KursVideo[]): Lektion[] {
  const m = new Map<string, { module: string; videos: string[] }>();
  for (const v of videos) {
    if (v.id === "intro" || v.id === "ende") continue;
    const l = m.get(v.section) || { module: v.module, videos: [] };
    l.videos.push(v.id); m.set(v.section, l);
  }
  return [...m.entries()]
    .sort(([a, x], [b, y]) => MODULE.indexOf(x.module) - MODULE.indexOf(y.module) || rangAbschnitt(a) - rangAbschnitt(b))
    .map(([id, l]) => ({ id, videos: l.videos }));
}
export function stand(liste: Lektion[], gesehenV: Set<string>, mitQuiz: Set<string>, bestanden: Set<string>) {
  const offen = new Set<string>(), fertig = new Set<string>();
  let frei = true;
  for (const l of liste) {
    const done = l.videos.every((v) => gesehenV.has(v)) && (!mitQuiz.has(l.id) || bestanden.has(l.id));
    if (done) fertig.add(l.id);
    if (frei || done) offen.add(l.id);
    frei = frei && done;
  }
  // "alles" = jede Lektion abgeschlossen (Abschlussvideo und Prüfung).
  return { offen, fertig, alles: liste.length > 0 && liste.every((l) => fertig.has(l.id)) };
}
export const videoOffen = (videoId: string, section: string, s: { offen: Set<string>; alles: boolean }) =>
  videoId === "intro" || (videoId === "ende" ? s.alles : s.offen.has(section));

// Gäste ohne Partnerkonto (Vorgabe Dan, 14.12.): Einführung und Modul 1, ohne Anrechnung.
export const darfSehen = (videoId: string, istPartner: boolean) => istPartner || videoId === "intro" || videoId.startsWith("M01.");

export type Frage = { id: string; section: string; module: string; kind: "W" | "A" | "U"; question: string; answers: string[]; mandatory: boolean };
export type Gezogen = { id: string; order: number[] };

export function mischen<T>(liste: T[], zufall: () => number): T[] {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const zufallSicher = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export const ziehe = (f: Frage, zufall: () => number): Gezogen => ({ id: f.id, order: mischen(f.answers.map((_, i) => i), zufall) });

// 30 Fragen: alle Pflichtfragen, aus jedem Modul mindestens eine, Wissen 10 / Anwenden 12 / Urteilen 8 soweit der Pool reicht.
export function ziehePruefung(pool: Frage[], zufall: () => number = zufallSicher, module: string[] = MODULE): Frage[] | null {
  if (pool.length < PRUEFUNG_FRAGEN) return null;
  if (module.some((m) => !pool.some((f) => f.module === m))) return null;
  const quote: Record<string, number> = { W: 10, A: 12, U: 8 };
  const gewaehlt = new Map<string, Frage>();
  const nimm = (f: Frage) => { gewaehlt.set(f.id, f); quote[f.kind]--; };
  for (const f of pool.filter((x) => x.mandatory)) nimm(f);
  if (gewaehlt.size > PRUEFUNG_FRAGEN) return null;
  const rest = () => mischen(pool.filter((f) => !gewaehlt.has(f.id)), zufall).sort((a, b) => quote[b.kind] - quote[a.kind]);
  for (const m of mischen(module, zufall)) {
    if (![...gewaehlt.values()].some((f) => f.module === m)) {
      const k = rest().find((f) => f.module === m);
      if (k) nimm(k);
    }
  }
  if (gewaehlt.size > PRUEFUNG_FRAGEN) return null;
  while (gewaehlt.size < PRUEFUNG_FRAGEN) nimm(rest()[0]);
  const rang = { W: 0, A: 1, U: 2 };
  return [...gewaehlt.values()].sort((a, b) => rang[a.kind] - rang[b.kind]);
}

// Antworten sind Positionen in der angezeigten Reihenfolge. Die richtige Antwort ist in der Datenbank immer Index 0.
export function bewerte(gezogen: Gezogen[], antworten: Record<string, unknown>, fragen: Map<string, Frage>) {
  let richtig = 0, pflichtFalsch = 0;
  const schwach = new Set<string>();
  for (const g of gezogen) {
    const f = fragen.get(g.id);
    const a = antworten[g.id];
    const ok = f !== undefined && typeof a === "number" && Number.isInteger(a) && g.order[a] === 0;
    if (ok) richtig++;
    else if (f) { schwach.add(f.module); if (f.mandatory) pflichtFalsch++; }
  }
  return { richtig, pflichtFalsch, schwach: [...schwach].sort() };
}

export const pruefungBestanden = (richtig: number, pflichtFalsch: number) => richtig >= PRUEFUNG_BESTANDEN_AB && pflichtFalsch === 0;

// Ohne Lösungen: nur Text und Antworten in gemischter Reihenfolge.
export const fuerClient = (g: Gezogen, f: Frage) => ({ id: f.id, kind: f.kind, module: f.module, question: f.question, answers: g.order.map((i) => f.answers[i]) });

export function wartenBis(letzterStart: number | null, jetzt: number): number {
  return letzterStart === null ? 0 : Math.max(0, letzterStart + WARTEZEIT_H * 3600_000 - jetzt);
}

const ZEICHEN = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function zertifikatNummer(jahr: number, zufall: () => number = zufallSicher) {
  return `GKP-${jahr}-` + Array.from({ length: 8 }, () => ZEICHEN[Math.floor(zufall() * 32)]).join("");
}
