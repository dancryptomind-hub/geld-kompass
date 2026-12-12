// Partner-Stammdaten prüfen. Bankdaten gehören nicht hierher.
export type PartnerProfileInput = { kind: "private" | "company"; legal_name: string; company_name: string | null; street: string; postal_code: string; city: string; country: string; tax_id: string | null; vat_registered: boolean; lang: "de" | "en" };
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export function validateProfile(raw: Record<string, unknown>): { ok: true; value: PartnerProfileInput } | { ok: false; error: string } {
  const kind = raw.kind === "company" ? "company" : raw.kind === "private" ? "private" : null;
  if (!kind) return { ok: false, error: "invalid_kind" };
  const legal = clean(raw.legal_name, 160), company = clean(raw.company_name, 160) || null;
  const street = clean(raw.street, 160), postal = clean(raw.postal_code, 20), city = clean(raw.city, 100), country = clean(raw.country, 10).toUpperCase();
  const tax = clean(raw.tax_id, 40).toUpperCase().replace(/\s+/g, " ") || null;
  if (legal.length < 2) return { ok: false, error: "invalid_name" };
  if (kind === "company" && (!company || company.length < 2)) return { ok: false, error: "company_name_required" };
  if (street.length < 3) return { ok: false, error: "invalid_street" };
  if (postal.length < 2) return { ok: false, error: "invalid_postal_code" };
  if (city.length < 2) return { ok: false, error: "invalid_city" };
  if (!/^[A-Z]{2}$/.test(country)) return { ok: false, error: "invalid_country" };
  if (tax && (tax.length < 3 || !/^[A-Z0-9 ./-]+$/.test(tax))) return { ok: false, error: "invalid_tax_id" };
  return { ok: true, value: { kind, legal_name: legal, company_name: kind === "company" ? company : null, street, postal_code: postal, city, country, tax_id: tax, vat_registered: raw.vat_registered === true && kind === "company", lang: raw.lang === "en" ? "en" : "de" } };
}
