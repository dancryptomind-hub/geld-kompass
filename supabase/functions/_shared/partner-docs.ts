// Belege für Partner: Provisionsabrechnung (PDF), Monatsübersicht (PDF), Export fürs Steuerbüro (CSV) und Partner-Mails.
// Reine Funktionen ohne Datenbankzugriff, damit ein zweiter Prüfer die Ergebnisse unabhängig nachrechnen kann.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";

export type StatementLine = {
  entry_id: string; date: string; kind: string; plan: string; interval: string; customer: string; net_minor: number; rate_bps: number;
  commission_minor: number; provider: string; payment_ref: string | null; fx_asset: string | null; fx_rate_eur: number | string | null; note: string | null;
};
export type StatementDoc = {
  statement_number: string; period_month: string; currency: string; total_minor: number; entry_count: number; carryover_in_minor: number;
  issued_at: string; status: string; payout_status: string; payout_method: string | null; payout_reference: string | null; paid_at: string | null; is_test: boolean;
  payout_currency?: string | null; payout_amount_minor?: number | null; payout_fx_rate?: number | null;
  partner_snapshot: { partner_code: string; display_name: string; kind: string; legal_name: string; company_name: string | null; street: string; postal_code: string; city: string; country: string; tax_id: string | null; vat_registered: boolean; lang: string };
  lines: StatementLine[];
};

export const CURRENCY_SYMBOL: Record<string, string> = { EUR: "€", GBP: "£", CHF: "CHF", USD: "$", CAD: "CA$" };
export function formatMinor(minor: number, currency: string, lang: "de" | "en" = "de"): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minor));
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, lang === "de" ? "." : ",");
  const frac = String(abs % 100).padStart(2, "0");
  const num = `${whole}${lang === "de" ? "," : "."}${frac}`;
  const sym = CURRENCY_SYMBOL[currency] || currency;
  return lang === "de" ? `${sign}${num} ${sym}` : `${sign}${sym === currency ? currency + " " : sym}${num}`;
}
const PLAN_LABEL: Record<string, { de: string; en: string }> = {
  plus: { de: "App-Abo Plus", en: "App plan Plus" }, professional: { de: "White-Label Professional", en: "White-Label Professional" }, business: { de: "White-Label Business", en: "White-Label Business" },
};
const KIND_LABEL = { invoice_commission: { de: "Provision", en: "Commission" }, refund_adjustment: { de: "Korrektur Erstattung", en: "Refund adjustment" }, chargeback_adjustment: { de: "Korrektur Rückbuchung", en: "Chargeback adjustment" } } as Record<string, { de: string; en: string }>;
const pct = (bps: number) => (bps / 100).toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " %";
const MONTHS_DE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function monthLabel(period: string, lang: "de" | "en") { const [y, m] = period.split("-"); return `${(lang === "de" ? MONTHS_DE : MONTHS_EN)[Number(m) - 1]} ${y}`; }

// Summe der Zeilen eines Belegs. Unabhängiger Prüfer: muss immer total_minor entsprechen.
export function sumLines(lines: Pick<StatementLine, "commission_minor">[]): number { return lines.reduce((s, l) => s + l.commission_minor, 0); }

// Standard-PDF-Schrift kennt nur WinAnsi: alles andere durch ? ersetzen, statt abzustürzen.
const safe = (t: string) => String(t ?? "").replace(/[^\x20-\x7E -ÿ€]/g, "?");

export async function statementPdf(s: StatementDoc): Promise<Uint8Array> {
  const lang: "de" | "en" = s.partner_snapshot.lang === "en" ? "en" : "de";
  const de = lang === "de";
  const doc = await PDFDocument.create();
  doc.setTitle(safe(s.statement_number)); doc.setProducer("Geld-Kompass"); doc.setCreator("Geld-Kompass");
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 48;
  let page: PDFPage = doc.addPage([W, H]); let y = H - M;
  const ink = rgb(0.1, 0.12, 0.2), grey = rgb(0.4, 0.42, 0.5);
  const text = (t: string, x: number, yy: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(safe(t), { x, y: yy, size: o.size ?? 10, font: o.f ?? font, color: o.color ?? ink });
  const right = (t: string, xr: number, yy: number, o: { f?: PDFFont; size?: number } = {}) => { const f = o.f ?? font, sz = o.size ?? 10; text(t, xr - f.widthOfTextAtSize(safe(t), sz), yy, o); };
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };

  text("Geld-Kompass", M, y, { f: bold, size: 16 }); y -= 14;
  text("FreedomByDan LLC, 30 N Gould St, Ste N, Sheridan, WY 82801, USA", M, y, { size: 8, color: grey }); y -= 11;
  text("kontakt@geld-kompass.com", M, y, { size: 8, color: grey }); y -= 28;
  text(de ? "Provisionsabrechnung (Gutschrift)" : "Commission statement (credit note)", M, y, { f: bold, size: 15 }); y -= 20;
  if (s.is_test) { text(de ? "TESTBELEG - ohne Rechtswirkung" : "TEST DOCUMENT - no legal effect", M, y, { f: bold, size: 10, color: rgb(0.7, 0.1, 0.1) }); y -= 16; }
  const p = s.partner_snapshot;
  const meta: [string, string][] = [
    [de ? "Belegnummer" : "Statement no.", s.statement_number],
    [de ? "Abrechnungsmonat" : "Period", monthLabel(s.period_month, lang)],
    [de ? "Ausgestellt am" : "Issued on", s.issued_at.slice(0, 10)],
    [de ? "Währung" : "Currency", s.currency],
  ];
  const addr = [p.kind === "company" ? p.company_name : p.legal_name, p.kind === "company" ? p.legal_name : null, p.street, `${p.postal_code} ${p.city}`, p.country, p.tax_id ? `${p.kind === "company" ? (de ? "USt-IdNr./Steuernr." : "VAT/Tax no.") : (de ? "Steuer-ID" : "Tax ID")}: ${p.tax_id}` : null].filter(Boolean) as string[];
  text(de ? "Partner" : "Partner", M, y, { f: bold, size: 9, color: grey }); text(de ? "Beleg" : "Document", 330, y, { f: bold, size: 9, color: grey }); y -= 13;
  let ya = y, yb = y;
  for (const a of addr) { text(a, M, ya); ya -= 12; }
  for (const [k, v] of meta) { text(k, 330, yb, { color: grey }); text(v, 430, yb); yb -= 12; }
  y = Math.min(ya, yb) - 16;

  const cols = { date: M, what: M + 62, cust: M + 232, net: 405, rate: 452, comm: W - M };
  const head = () => {
    text(de ? "Datum" : "Date", cols.date, y, { f: bold, size: 8.5, color: grey }); text(de ? "Leistung" : "Item", cols.what, y, { f: bold, size: 8.5, color: grey });
    text(de ? "Kunde" : "Customer", cols.cust, y, { f: bold, size: 8.5, color: grey }); right(de ? "Netto" : "Net", cols.net + 38, y, { f: bold, size: 8.5 });
    right(de ? "Satz" : "Rate", cols.rate + 28, y, { f: bold, size: 8.5 }); right(de ? "Provision" : "Commission", cols.comm, y, { f: bold, size: 8.5 });
    y -= 4; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: grey }); y -= 12;
  };
  head();
  for (const l of s.lines) {
    if (y < 120) { newPage(); head(); }
    const what = `${(KIND_LABEL[l.kind] || KIND_LABEL.invoice_commission)[lang]} ${PLAN_LABEL[l.plan]?.[lang] || l.plan}${l.interval === "year" ? (de ? " (Jahr)" : " (year)") : ""}`;
    text(l.date, cols.date, y, { size: 8.5 }); text(what, cols.what, y, { size: 8.5 }); text(l.customer, cols.cust, y, { size: 8.5 });
    right(formatMinor(l.net_minor, s.currency, lang), cols.net + 38, y, { size: 8.5 }); right(pct(l.rate_bps), cols.rate + 28, y, { size: 8.5 });
    right(formatMinor(l.commission_minor, s.currency, lang), cols.comm, y, { size: 8.5 }); y -= 11;
    if (l.provider === "crypto") {
      text(`${de ? "Zahlung per Krypto" : "Paid in crypto"} ${l.fx_asset || ""}, ${de ? "Kurs" : "rate"} ${l.fx_rate_eur ?? ""} ${s.currency}, Tx ${String(l.payment_ref || "").slice(0, 34)}`, cols.what, y, { size: 7, color: grey }); y -= 10;
    }
  }
  y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: grey }); y -= 16;
  if (y < 120) { newPage(); }
  if (s.carryover_in_minor > 0) { text(de ? "davon Übertrag aus früheren Monaten" : "of which carried over from earlier months", M, y, { size: 9, color: grey }); right(formatMinor(s.carryover_in_minor, s.currency, lang), cols.comm, y, { size: 9 }); y -= 14; }
  text(de ? "Auszahlungsbetrag" : "Payout amount", M, y, { f: bold, size: 12 }); right(formatMinor(s.total_minor, s.currency, lang), cols.comm, y, { f: bold, size: 12 }); y -= 22;
  const conv = s.payout_currency && s.payout_currency !== s.currency && s.payout_amount_minor != null
    ? (de ? `Auszahlung in ${s.payout_currency}: ${formatMinor(s.payout_amount_minor, s.payout_currency, lang)} zum Kurs 1 ${s.currency} = ${Number(s.payout_fx_rate).toFixed(4)} ${s.payout_currency} (Kurs bei Auszahlung festgehalten)`
         : `Payout in ${s.payout_currency}: ${formatMinor(s.payout_amount_minor, s.payout_currency, lang)} at 1 ${s.currency} = ${Number(s.payout_fx_rate).toFixed(4)} ${s.payout_currency} (rate fixed at payout)`) : null;
  const notes = (conv ? [conv] : []).concat(de
    ? ["Bemessungsgrundlage: tatsächlich bezahlter Nettobetrag ohne Umsatzsteuer, nach Rabatten und Erstattungen.",
       "Erstattungen und Rückbuchungen sind als Korrekturzeilen verrechnet. Kleine Beträge unter dem Mindestbetrag werden in den nächsten Monat übertragen.",
       "Dieser Beleg weist keine Umsatzsteuer aus. Steuerliche Behandlung bitte mit der eigenen Steuerberatung klären."]
    : ["Basis: net amount actually paid, excluding VAT, after discounts and refunds.",
       "Refunds and chargebacks are netted as correction lines. Amounts below the minimum payout are carried over to the next month.",
       "This document shows no VAT. Please clarify the tax treatment with your own tax adviser."]);
  const wrap = (t: string, size: number, max: number) => { const out: string[] = []; let cur = ""; for (const w of safe(t).split(" ")) { const next = cur ? cur + " " + w : w; if (font.widthOfTextAtSize(next, size) > max && cur) { out.push(cur); cur = w; } else cur = next; } if (cur) out.push(cur); return out; };
  for (const n of notes) for (const ln of wrap(n, 8, W - 2 * M)) { if (y < 50) { newPage(); } text(ln, M, y, { size: 8, color: grey }); y -= 11; }
  const total = doc.getPageCount();
  doc.getPages().forEach((pg, i) => pg.drawText(safe(`${s.statement_number} - ${de ? "Seite" : "Page"} ${i + 1}/${total}`), { x: M, y: 24, size: 7.5, font, color: grey }));
  return await doc.save();
}

export async function monthSummaryPdf(period: string, rows: { statement_number: string; legal_name: string; country: string; currency: string; total_minor: number; payout_status: string; is_test: boolean }[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595.28, 841.89]); let y = 800;
  const t = (s: string, x: number, o: { f?: PDFFont; size?: number } = {}) => page.drawText(safe(s), { x, y, size: o.size ?? 9.5, font: o.f ?? font, color: rgb(0.1, 0.12, 0.2) });
  t(`Provisionsabrechnungen ${monthLabel(period, "de")} - Übersicht fürs Steuerbüro`, 48, { f: bold, size: 13 }); y -= 24;
  const byCur: Record<string, number> = {};
  for (const r of rows) {
    if (y < 80) { page = doc.addPage([595.28, 841.89]); y = 800; }
    t(r.statement_number, 48); t(r.legal_name.slice(0, 30), 160); t(r.country, 330); t(formatMinor(r.total_minor, r.currency), 370); t(r.payout_status + (r.is_test ? " TEST" : ""), 470); y -= 13;
    byCur[r.currency] = (byCur[r.currency] || 0) + r.total_minor;
  }
  y -= 10;
  for (const [c, v] of Object.entries(byCur)) { t(`Summe ${c}: ${formatMinor(v, c)}`, 48, { f: bold }); y -= 14; }
  return await doc.save();
}

// CSV (UTF-8 mit BOM, Formelschutz): eine Zeile je Beleg-Zeile.
const csvCell = (v: unknown) => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function statementsCsv(statements: StatementDoc[]): string {
  const head = ["Belegnummer", "Abrechnungsmonat", "Ausgestellt", "Partner-Code", "Name", "Firma", "Land", "Steuer-ID/USt-IdNr.", "Waehrung", "Datum", "Art", "Tarif", "Laufzeit", "Kunde", "Netto", "Satz_%", "Provision", "Zahlungsweg", "Zahlungsreferenz", "Muenze", "Kurs", "Beleg_Summe", "Auszahlungsstatus", "Auszahlungsreferenz", "Test"];
  const out = [head.join(";")];
  for (const s of statements) for (const l of s.lines) {
    const p = s.partner_snapshot;
    out.push([s.statement_number, s.period_month, s.issued_at.slice(0, 10), p.partner_code, p.legal_name, p.company_name, p.country, p.tax_id, s.currency, l.date, l.kind, l.plan, l.interval, l.customer,
      (l.net_minor / 100).toFixed(2), (l.rate_bps / 100).toFixed(2), (l.commission_minor / 100).toFixed(2), l.provider, l.payment_ref, l.fx_asset, l.fx_rate_eur, (s.total_minor / 100).toFixed(2),
      s.payout_status, s.payout_reference, s.is_test ? "ja" : "nein"].map(csvCell).join(";"));
  }
  return "﻿" + out.join("\r\n") + "\r\n";
}

export type PartnerMailTemplate = "commission_approved" | "statement_issued" | "payout_in_transit" | "payout_paid" | "payout_failed";
export function partnerMail(template: PartnerMailTemplate, lang: "de" | "en", p: { name: string; currency?: string; total_minor?: number; count?: number; statement_number?: string; period_month?: string; site?: string }) {
  const de = lang !== "en"; const site = (p.site || "https://geld-kompass.com").replace(/\/+$/, "");
  const amount = p.total_minor != null ? formatMinor(p.total_minor, p.currency || "EUR", lang) : "";
  const area = `${site}/konto/?lang=${lang}`;
  const hi = de ? `Hallo ${p.name},` : `Hello ${p.name},`;
  const bye = de ? "Viele Grüße\nGeld-Kompass" : "Kind regards\nGeld-Kompass";
  const map = {
    commission_approved: { s: de ? `Deine Provision ist freigegeben: ${amount}` : `Your commission is approved: ${amount}`,
      b: de ? `${hi}\n\nnach der 30-Tage-Prüfung sind ${p.count || 1} Buchung(en) über insgesamt ${amount} freigegeben. Sie kommen in deine nächste Monatsabrechnung.\n\nDeinen Stand siehst du im Partnerbereich: ${area}\n\n${bye}`
              : `${hi}\n\nafter the 30-day review, ${p.count || 1} booking(s) totalling ${amount} are approved. They will be included in your next monthly statement.\n\nSee your balance in the partner area: ${area}\n\n${bye}` },
    statement_issued: { s: de ? `Deine Provisionsabrechnung ${p.statement_number}` : `Your commission statement ${p.statement_number}`,
      b: de ? `${hi}\n\ndeine Abrechnung ${p.statement_number} für ${p.period_month ? monthLabel(p.period_month, "de") : "den Monat"} über ${amount} ist erstellt. Du findest sie als PDF im Partnerbereich: ${area}\n\n${bye}`
              : `${hi}\n\nyour statement ${p.statement_number} for ${p.period_month ? monthLabel(p.period_month, "en") : "the month"} over ${amount} has been issued. Download the PDF in the partner area: ${area}\n\n${bye}` },
    payout_in_transit: { s: de ? `Deine Auszahlung ist unterwegs: ${amount}` : `Your payout is on its way: ${amount}`,
      b: de ? `${hi}\n\ndie Auszahlung zur Abrechnung ${p.statement_number} über ${amount} wurde angewiesen. Bis sie bei deiner Bank ist, dauert es je nach Land einige Werktage.\n\n${area}\n\n${bye}`
              : `${hi}\n\nthe payout for statement ${p.statement_number} over ${amount} has been sent. It can take a few business days to reach your bank, depending on your country.\n\n${area}\n\n${bye}` },
    payout_paid: { s: de ? `Auszahlung erfolgt: ${amount}` : `Payout completed: ${amount}`,
      b: de ? `${hi}\n\ndie Abrechnung ${p.statement_number} über ${amount} wurde ausgezahlt.\n\n${area}\n\n${bye}` : `${hi}\n\nstatement ${p.statement_number} over ${amount} has been paid out.\n\n${area}\n\n${bye}` },
    payout_failed: { s: de ? `Auszahlung nicht möglich: ${p.statement_number}` : `Payout failed: ${p.statement_number}`,
      b: de ? `${hi}\n\ndie Auszahlung zur Abrechnung ${p.statement_number} konnte nicht abgeschlossen werden. Bitte prüfe deine Auszahlungsdaten im Partnerbereich: ${area}\n\n${bye}`
              : `${hi}\n\nthe payout for statement ${p.statement_number} could not be completed. Please check your payout details in the partner area: ${area}\n\n${bye}` },
  } as const;
  return { subject: map[template].s, text: map[template].b };
}
