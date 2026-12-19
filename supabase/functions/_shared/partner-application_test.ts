import { assert, assertEquals } from "jsr:@std/assert@1";
import { applicantMail, notifyMail, partnerCodeFromName, validateApplication } from "./partner-application.ts";

const ok = { name: "Max Müller", email: "Max@Example.COM", country: "de", lang: "de", ui_lang: "de", channels: ["instagram", "friends"], social_links: "https://instagram.com/max", website: "", pitch: "", consent: true, homepage_url: "", opened_at: 0 };

Deno.test("Bewerbung: gültige Eingabe wird bereinigt (E-Mail klein, Land groß)", () => {
  const r = validateApplication(ok, 10_000); assert(r.ok); if (r.ok) { assertEquals(r.value.email, "max@example.com"); assertEquals(r.value.country, "DE"); assertEquals(r.value.website, null); assertEquals(r.value.pitch, null); }
});
Deno.test("Bewerbung: Anfänger ohne Webseite und ohne Text sind willkommen, ein Weg zum Profil genügt", () => {
  assert(validateApplication({ ...ok, social_links: "", website: "meinblog.de" }, 10_000).ok);
  assert(validateApplication({ ...ok, social_links: "@max_finanzen", website: "" }, 10_000).ok);
});
Deno.test("Bewerbung: Pflichtfelder fehlen → klarer Fehlercode (je Fall)", () => {
  const e = (o: Record<string, unknown>) => { const r = validateApplication({ ...ok, ...o }, 10_000); return r.ok ? "ok" : r.error; };
  assertEquals(e({ name: "M" }), "invalid_name");
  assertEquals(e({ email: "kaputt" }), "invalid_email");
  assertEquals(e({ country: "DEU" }), "invalid_country");
  assertEquals(e({ lang: "fr" }), "invalid_language");
  assertEquals(e({ channels: [] }), "invalid_channels");
  assertEquals(e({ channels: ["instagram", "gibtsnicht"] }), "invalid_channels");
  assertEquals(e({ channels: ["blog", "blog"] }), "ok"); // Doppelte werden zusammengefasst
  assertEquals(e({ social_links: "", website: "" }), "profile_or_website_required");
  assertEquals(e({ social_links: "ab", website: "" }), "profile_or_website_required");
  assertEquals(e({ consent: false }), "consent_required");
  assertEquals(e({ consent: "true" }), "consent_required");
  assertEquals(e({ social_links: "javascript:alert(1)" }), "invalid_link");
  assertEquals(e({ website: "keine url" }), "invalid_website");
});
Deno.test("Bewerbung: Honeypot und Zeitfalle melden still (nichts speichern, aber Erfolg zeigen)", () => {
  const h = validateApplication({ ...ok, homepage_url: "http://spam.example" }, 10_000); assert(!h.ok && h.silent === true);
  const t = validateApplication({ ...ok, opened_at: 9_000 }, 10_000); assert(!t.ok && t.silent === true);
  assert(validateApplication({ ...ok, opened_at: 6_000 }, 10_000).ok);
});
Deno.test("Bewerbung: Steuerzeichen und Überlänge werden gekappt", () => {
  const r = validateApplication({ ...ok, pitch: "a".repeat(5000) + "\u0000", name: "Max\u0007 Müller" }, 10_000); assert(r.ok); if (r.ok) { assertEquals(r.value.pitch!.length, 1500); assertEquals(r.value.name, "Max Müller"); }
});
Deno.test("Partnercode aus dem Namen: gültig, ohne Umlaute, mit Suffix", () => {
  assertEquals(partnerCodeFromName("Max Müller"), "max-muller");
  assertEquals(partnerCodeFromName("Straße & Co"), "strasse-co");
  assertEquals(partnerCodeFromName("Łukasz"), "ukasz");
  assertEquals(partnerCodeFromName("Иван Петров"), "partner");
  assertEquals(partnerCodeFromName("Max Müller", "ab1"), "max-muller-ab1");
  for (const n of ["x", "日本", "a".repeat(80), "---"]) assert(/^[a-z0-9][a-z0-9_-]{2,31}$/.test(partnerCodeFromName(n)), n);
});
Deno.test("Mails: Bestätigung DE/EN, Konto-Hinweis, interne Mail enthält alle Angaben", () => {
  assert(applicantMail("received", "de", "Max").text.includes("Hallo Max") && applicantMail("received", "en", "Max").text.includes("Hello Max"));
  assert(applicantMail("needs_account", "de", "Max").text.includes("/konto/?lang=de"));
  const a = validateApplication(ok, 10_000); assert(a.ok);
  if (a.ok) { const n = notifyMail(a.value, "id-1"); assert(n.subject.includes("Max Müller") && n.text.includes("max@example.com") && n.text.includes("Instagram, Freunde und Bekannte") && n.text.includes("instagram.com/max")); }
  for (const k of ["received", "needs_account"] as const) for (const l of ["de", "en", "ru"] as const) assert(!/undefined|NaN/.test(applicantMail(k, l, "A").text + applicantMail(k, l, "A").subject));
});
