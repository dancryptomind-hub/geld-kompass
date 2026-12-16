// Wise-Zahlung → Partnerbuchung (5-/10-Jahres-Pakete von Plus, Arbeitsbuch, Freiheits-Report). Gleiche Regeln wie Karte und Krypto:
// Staffelsatz × Netto, einmalig je Kauf, 30-Tage-Prüfung, Erstattung = Minusbuchung.
// Wise-Zahlungen laufen ohne Umsatzsteuer und ohne Abzug: Netto = Betrag (wie bei Krypto).
// Kennungen: Rechnung = "wise:<Referenz>", Empfehlung = "wise-sub:<Nutzer|guest>:once:<Referenz>".
import { sql } from "./billing.ts";
import { PartnerPilotEngine, isPartnerPilotActive, type PartnerStore } from "./whitelabel-partner.ts";
import { isOneTimeItem, oneTimeNote, countsForTier } from "../../../whitelabel-partner-policy.mjs";

export type WisePaymentRow = {
  reference: string; user_id: string | null; email: string | null; item: string; amount_cents: number; currency: string;
  wise_transfer_id: string | null; paid_at: string | null; created_at?: string | Date | null; partner_code: string | null; partner_campaign?: string | null;
};

export function wisePartnerParams(row: WisePaymentRow, livemode = true) {
  if (!isOneTimeItem(row.item) || !row.partner_code || (!row.user_id && !row.email) || !row.wise_transfer_id || row.currency !== "EUR") return null;
  const paidAtIso = row.paid_at ? new Date(row.paid_at).toISOString() : new Date().toISOString();
  const base = {
    partnerCodeRaw: row.partner_code,
    stripeSubscriptionId: `wise-sub:${row.user_id ?? "guest"}:once:${row.reference}`,
    stripeCustomerId: `wise-cust:${row.user_id ?? "guest"}:once:${row.reference}`,
    customerUserId: row.user_id ?? null,
    customerEmail: row.email,
    companyTaxId: null as string | null,
    companyLabel: row.email,
    plan: "plus" as const,
    interval: "once" as const,
    livemode,
    stripeEventId: `wise:${row.reference}`,
    campaign: row.partner_campaign || null,
    onceNote: oneTimeNote(row.item),
    countsForTier: countsForTier(row.item),
  };
  return {
    base,
    invoice: { id: `wise:${row.reference}`, status: "paid", currency: "EUR", amount_paid: Number(row.amount_cents), tax: 0, total_taxes: null, charge: null, created: Math.floor(Date.parse(paidAtIso) / 1000) },
    payment: { provider: "wise" as const, ref: row.wise_transfer_id },
    paidAtIso,
    ignoreLicensesCreatedAfter: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

export async function bookWisePartnerPayment(row: WisePaymentRow, store: PartnerStore, allowSandbox = false) {
  const p = wisePartnerParams(row);
  if (!p) return { booked: false, reason: "not_partner_eligible" };
  const engine = new PartnerPilotEngine(store, allowSandbox);
  const res = await engine.recordInvoicePaid({ ...p.base, invoice: p.invoice, payment: p.payment, paidAtIso: p.paidAtIso, ignoreLicensesCreatedAfter: p.ignoreLicensesCreatedAfter });
  await engine.confirmLicenseActivation({
    partnerCodeRaw: p.base.partnerCodeRaw, stripeSubscriptionId: p.base.stripeSubscriptionId, stripeCustomerId: p.base.stripeCustomerId,
    licenseId: null, campaign: p.base.campaign, licenseActive: true, customerUserId: p.base.customerUserId, customerEmail: p.base.customerEmail, companyTaxId: null,
    companyLabel: p.base.companyLabel, countsForTier: p.base.countsForTier, plan: p.base.plan, currency: "EUR", interval: p.base.interval, livemode: true, stripeEventId: p.base.stripeEventId,
  });
  return res;
}

// Erstattung einer Wise-Zahlung: Minusbuchung in Höhe der Erstattung (Teil- oder Vollbetrag), je Erstattung einmalig.
export async function bookWisePartnerRefund(reference: string, refundCents: number, refundKey: string, store: PartnerStore, allowSandbox = false) {
  const engine = new PartnerPilotEngine(store, allowSandbox);
  return engine.recordRefundOrChargeback({
    stripeEventId: `wise-refund:${reference}:${refundKey}`, livemode: true, kind: "refund", stripeInvoiceId: `wise:${reference}`,
    stripeRefundId: `wise-refund:${reference}:${refundKey}`, refundDeltaGrossMinor: refundCents,
  });
}

// Bezahlte Zahlungen mit Empfehlungscode, die noch nicht gebucht sind (auch nach einem Fehlschlag beim ersten Versuch).
export async function bookOpenWisePartnerPayments(store: PartnerStore, limit = 25): Promise<number> {
  if (!await isPartnerPilotActive(store).catch(() => false)) return 0;
  const rows = await sql()`select p.reference,p.user_id,u.email,p.item,p.amount_cents,p.currency,p.wise_transfer_id,p.paid_at,p.created_at,p.partner_code,p.partner_campaign
    from billing.wise_payments p left join auth.users u on u.id=p.user_id
    where p.status='paid' and p.partner_code is not null and p.partner_booked_at is null order by p.paid_at limit ${limit}`;
  let n = 0;
  for (const r of rows) {
    try {
      const res = await bookWisePartnerPayment(r as unknown as WisePaymentRow, store);
      await sql()`update billing.wise_payments set partner_booked_at=now(),partner_result=${res.booked ? "booked" : String(res.reason || "skipped")} where reference=${r.reference as string}`;
      n++;
    } catch (e) {
      console.error("wise_partner_booking_failed", r.reference, String((e as Error).message || e));
    }
  }
  return n;
}
