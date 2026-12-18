// Krypto-Zahlung → Partnerbuchung. Gleiche Regeln wie bei Kartenzahlung (Satz, Zahlungsnummer, 30-Tage-Prüfung, Nettobetrag);
// nur die Kennungen sind eigene: Rechnung = "crypto:<Bestellung>", Abo = "crypto-sub:<Nutzer>:<Tarif>" (bleibt bei Verlängerung gleich).
import { sql } from "./billing.ts";
import { oneTimeNote, countsForTier } from "../../../whitelabel-partner-policy.mjs";
import { PartnerPilotEngine, isPartnerPilotActive, type PartnerStore } from "./whitelabel-partner.ts";

export type CryptoPaymentRow = {
  reference: string; user_id: string | null; email: string | null; item: string; plan: string | null; interval: string | null;
  amount_cents: number; created_at?: string | Date | null; asset: string; rate_eur: number | string; tx_key: string | null; paid_at: string | null; partner_code: string | null; partner_campaign?: string | null; currency?: string | null; // Währung der Bestellung; rate_eur ist der Kurs in dieser Währung
};

// Provisionspflichtig: Plus-Jahr, White-Label-Laufzeiten und Einmalkäufe (5-/10-Jahres-Pässe, Arbeitsbuch, Freiheits-Report).
export function cryptoPartnerProduct(row: Pick<CryptoPaymentRow, "item" | "plan" | "interval">): { plan: "plus" | "professional" | "business"; interval: "month" | "year" | "once" } | null {
  if (row.plan === "professional" || row.plan === "business") return { plan: row.plan, interval: row.interval === "year" ? "year" : "month" };
  if (row.item === "max_5y" || row.item === "max_10y") return null; // Max-Laufzeiten: Provisionssatz noch nicht beschlossen, bis dahin keine Buchung
  if (row.item === "plus_yearly" || row.item === "max_yearly") return { plan: "plus", interval: "year" };
  if (row.item === "plus_5y" || row.item === "plus_10y" || row.item === "workbook" || row.item === "report") return { plan: "plus", interval: "once" }; // Einmalpaket: eine Provision je Kauf
  return null;
}

export function cryptoPartnerParams(row: CryptoPaymentRow, livemode = true) {
  const product = cryptoPartnerProduct(row);
  if (!product || !row.partner_code || (!row.user_id && !row.email) || !row.tx_key) return null; // Gäste (Arbeitsbuch/Report) haben nur die E-Mail
  const cur = String(row.currency || "eur").toUpperCase();
  const paidAtIso = row.paid_at ? new Date(row.paid_at).toISOString() : new Date().toISOString();
  const base = {
    partnerCodeRaw: row.partner_code,
    // Einmalpakete sind je Kauf eigene Empfehlung (Kennung enthält die Bestellung); Abos und Lizenzen behalten eine feste Kennung je Nutzer.
    stripeSubscriptionId: product.interval === "once" ? `crypto-sub:${row.user_id ?? "guest"}:once:${row.reference}` : `crypto-sub:${row.user_id}:${product.plan}`,
    stripeCustomerId: product.interval === "once" ? `crypto-cust:${row.user_id ?? "guest"}:once:${row.reference}` : `crypto-cust:${row.user_id}:${product.plan}`,
    customerUserId: row.user_id ?? null,
    customerEmail: row.email,
    companyTaxId: null as string | null,
    companyLabel: row.email,
    plan: product.plan,
    interval: product.interval,
    livemode,
    stripeEventId: `crypto:${row.reference}`,
    campaign: row.partner_campaign || null,
    onceNote: oneTimeNote(row.item),
    countsForTier: countsForTier(row.item),
  };
  return {
    currency: cur,
    base,
    invoice: {
      id: `crypto:${row.reference}`, status: "paid", currency: cur, amount_paid: Number(row.amount_cents),
      tax: 0, total_taxes: null, charge: null, created: Math.floor(Date.parse(paidAtIso) / 1000),
    },
    payment: { provider: "crypto" as const, ref: row.tx_key, fxAsset: row.asset, fxRateEur: Number(row.rate_eur) },
    paidAtIso,
    // Die Lizenz dieser Zahlung entsteht kurz nach der Bestellung; nur ältere Lizenzen sind Vorgeschichte.
    ignoreLicensesCreatedAfter: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

export async function bookCryptoPartnerPayment(row: CryptoPaymentRow, store: PartnerStore, allowSandbox = false) {
  const p = cryptoPartnerParams(row);
  if (!p) return { booked: false, reason: "not_partner_eligible" };
  const engine = new PartnerPilotEngine(store, allowSandbox);
  const res = await engine.recordInvoicePaid({ ...p.base, invoice: p.invoice, payment: p.payment, paidAtIso: p.paidAtIso, ignoreLicensesCreatedAfter: p.ignoreLicensesCreatedAfter });
  await engine.confirmLicenseActivation({
    partnerCodeRaw: p.base.partnerCodeRaw, stripeSubscriptionId: p.base.stripeSubscriptionId, stripeCustomerId: p.base.stripeCustomerId,
    licenseId: null, campaign: p.base.campaign, licenseActive: true, customerUserId: p.base.customerUserId, customerEmail: p.base.customerEmail, companyTaxId: null,
    companyLabel: p.base.companyLabel, countsForTier: p.base.countsForTier, plan: p.base.plan, currency: p.currency, interval: p.base.interval, livemode: true, stripeEventId: p.base.stripeEventId,
  });
  return res;
}

// Bezahlte Bestellungen mit Empfehlungscode, die noch nicht gebucht sind (auch nach einem Fehlschlag beim ersten Versuch).
export async function bookOpenCryptoPartnerPayments(store: PartnerStore, limit = 25): Promise<number> {
  if (!await isPartnerPilotActive(store).catch(() => false)) return 0;
  const rows = await sql()`select reference,user_id,email,item,plan,interval,amount_cents,created_at,asset,rate_eur,tx_key,paid_at,partner_code,partner_campaign,currency
    from billing.crypto_payments where status='paid' and partner_code is not null and partner_booked_at is null order by paid_at limit ${limit}`;
  let n = 0;
  for (const r of rows) {
    try {
      const res = await bookCryptoPartnerPayment(r as unknown as CryptoPaymentRow, store);
      await sql()`update billing.crypto_payments set partner_booked_at=now(),partner_result=${res.booked ? "booked" : String(res.reason || "skipped")} where reference=${r.reference as string}`;
      n++;
    } catch (e) {
      console.error("crypto_partner_booking_failed", r.reference, String((e as Error).message || e));
    }
  }
  return n;
}
