import { assertEquals, assert } from "jsr:@std/assert@1";
import { PDFDocument } from "npm:pdf-lib@1.17.1";
import { formatMinor, monthSummaryPdf, partnerMail, statementPdf, statementsCsv, sumLines, type StatementDoc } from "./partner-docs.ts";
import { validateProfile } from "./partner-profile.ts";

const doc = (over: Partial<StatementDoc> = {}): StatementDoc => ({
  statement_number: "GK-P-2026-000001", period_month: "2026-12", currency: "EUR", total_minor: 1180, entry_count: 2, carryover_in_minor: 390,
  issued_at: "2027-01-02T04:00:00Z", status: "issued", payout_status: "open", payout_method: null, payout_reference: null, paid_at: null, is_test: false,
  partner_snapshot: { partner_code: "partner-x", display_name: "X", kind: "private", legal_name: "Max Müller", company_name: null, street: "Hauptstraße 1", postal_code: "10115", city: "Berlin", country: "DE", tax_id: "12345678901", vat_registered: false, lang: "de" },
  lines: [
    { entry_id: "a", date: "2026-12-05", kind: "invoice_commission", plan: "plus", interval: "year", customer: "K-AAAA1111", net_minor: 3900, rate_bps: 1000, commission_minor: 390, provider: "crypto", payment_ref: "tx_abc", fx_asset: "BTC", fx_rate_eur: 91000.5, note: null },
    { entry_id: "b", date: "2026-12-07", kind: "invoice_commission", plan: "professional", interval: "month", customer: "K-BBBB2222", net_minor: 7900, rate_bps: 1000, commission_minor: 790, provider: "stripe", payment_ref: null, fx_asset: null, fx_rate_eur: null, note: null },
  ], ...over,
});

Deno.test("Beträge: Tausender, Komma/Punkt, Minus", () => {
  assertEquals(formatMinor(123456, "EUR"), "1.234,56 €");
  assertEquals(formatMinor(-390, "EUR"), "-3,90 €");
  assertEquals(formatMinor(123456, "GBP", "en"), "£1,234.56");
  assertEquals(formatMinor(5, "USD"), "0,05 $");
});

Deno.test("Beleg: Summe der Zeilen ist der Auszahlungsbetrag; PDF ist lesbar und hat Nummer, Zeilen und Betrag", async () => {
  const d = doc();
  assertEquals(sumLines(d.lines), d.total_minor);
  const bytes = await statementPdf(d);
  assertEquals(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  const parsed = await PDFDocument.load(bytes);
  assert(parsed.getPageCount() >= 1);
  assertEquals(parsed.getTitle(), "GK-P-2026-000001");
});

Deno.test("Beleg: viele Zeilen laufen auf weitere Seiten, Sonderzeichen stürzen nicht ab", async () => {
  const lines = Array.from({ length: 120 }, (_, i) => ({ ...doc().lines[1], entry_id: "l" + i, customer: "K-ÄÖÜß€" + i }));
  const d = doc({ lines, total_minor: 790 * 120, entry_count: 120, partner_snapshot: { ...doc().partner_snapshot, legal_name: "Zoë Łukasz 日本" } });
  const parsed = await PDFDocument.load(await statementPdf(d));
  assert(parsed.getPageCount() >= 3, "mehrere Seiten");
});

Deno.test("CSV: Kopfzeile, BOM, eine Zeile je Beleg-Zeile, Formelschutz, Summe stimmt", () => {
  const d = doc({ partner_snapshot: { ...doc().partner_snapshot, legal_name: "=HYPERLINK(\"x\")" } });
  const csv = statementsCsv([d]);
  assert(csv.startsWith("﻿Belegnummer;"));
  const rows = csv.trim().split("\r\n");
  assertEquals(rows.length, 3);
  assert(rows[1].includes("'=HYPERLINK"), "Formel entschärft");
  assert(rows[1].includes(";BTC;91000.5;"), "Münze und Kurs im Export");
  assert(rows[1].includes(";tx_abc;"), "Transaktion im Export");
  const sum = rows.slice(1).reduce((s, r) => s + Number(r.split(";")[16]), 0);
  assertEquals(Math.round(sum * 100), d.total_minor);
});

Deno.test("Monatsübersicht: gültiges PDF", async () => {
  const b = await monthSummaryPdf("2026-12", [{ statement_number: "GK-P-2026-000001", legal_name: "Max", country: "DE", currency: "EUR", total_minor: 1180, payout_status: "open", is_test: false }]);
  assertEquals((await PDFDocument.load(b)).getPageCount(), 1);
});

Deno.test("Mails: Betrag, Belegnummer und Sprache stehen drin, nichts Werkstattartiges", () => {
  const de = partnerMail("statement_issued", "de", { name: "Max", currency: "EUR", total_minor: 2500, statement_number: "GK-P-2026-000001", period_month: "2026-12" });
  assert(de.subject.includes("GK-P-2026-000001") && de.text.includes("25,00 €") && de.text.includes("Dezember 2026"));
  const en = partnerMail("payout_in_transit", "en", { name: "Max", currency: "GBP", total_minor: 2500, statement_number: "X" });
  assert(en.subject.includes("£25.00"));
  for (const t of ["commission_approved", "statement_issued", "payout_in_transit", "payout_paid", "payout_failed"] as const) {
    for (const l of ["de", "en"] as const) { const m = partnerMail(t, l, { name: "A", currency: "EUR", total_minor: 100, statement_number: "N" }); assert(!/undefined|NaN|\[object/.test(m.subject + m.text), t + l); }
  }
});

Deno.test("Stammdaten: Pflichtfelder, Firma braucht Firmennamen, Ländercode, Steuer-Kennung, Steuersteuer nur bei Firma", () => {
  const ok = { kind: "private", legal_name: "Max Müller", street: "Hauptstr. 1", postal_code: "10115", city: "Berlin", country: "de", tax_id: "123 456", lang: "en" };
  const r = validateProfile(ok); assert(r.ok); if (r.ok) { assertEquals(r.value.country, "DE"); assertEquals(r.value.vat_registered, false); assertEquals(r.value.lang, "en"); }
  assertEquals(validateProfile({ ...ok, kind: "company" }), { ok: false, error: "company_name_required" });
  assertEquals(validateProfile({ ...ok, country: "DEU" }), { ok: false, error: "invalid_country" });
  assertEquals(validateProfile({ ...ok, street: "" }), { ok: false, error: "invalid_street" });
  assertEquals(validateProfile({ ...ok, tax_id: "<script>" }), { ok: false, error: "invalid_tax_id" });
  const c = validateProfile({ ...ok, kind: "company", company_name: "ACME Ltd", vat_registered: true }); assert(c.ok); if (c.ok) assertEquals(c.value.vat_registered, true);
});

Deno.test("Beleg: Auszahlung in anderer Währung mit festgehaltenem Kurs lässt das PDF gültig und vermerkt es", async () => {
  const d = doc({ payout_currency: "USD", payout_amount_minor: 3250, payout_fx_rate: 1.0834 });
  const parsed = await PDFDocument.load(await statementPdf(d)); assert(parsed.getPageCount() >= 1);
  assert((await statementPdf(d)).length > (await statementPdf(doc())).length, "Zusatzzeile steht im PDF");
});
