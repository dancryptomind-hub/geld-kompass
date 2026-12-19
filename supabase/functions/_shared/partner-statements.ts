// Beleg-Zeilen aus der Datenbank in das Belegformat übersetzen.
import type { StatementDoc } from "./partner-docs.ts";

export const toDoc = (r: Record<string, unknown>): StatementDoc => ({
  statement_number: String(r.statement_number), period_month: String(r.period_month), currency: String(r.currency), total_minor: Number(r.total_minor), entry_count: Number(r.entry_count),
  carryover_in_minor: Number(r.carryover_in_minor) || 0, issued_at: new Date(r.issued_at as string).toISOString(), status: String(r.status), payout_status: String(r.payout_status),
  payout_method: (r.payout_method as string) || null, payout_reference: (r.payout_reference as string) || null, paid_at: r.paid_at ? new Date(r.paid_at as string).toISOString() : null,
  is_test: r.is_test === true, payout_currency: (r.payout_currency as string) || null, payout_amount_minor: r.payout_amount_minor == null ? null : Number(r.payout_amount_minor), payout_fx_rate: r.payout_fx_rate == null ? null : Number(r.payout_fx_rate), partner_snapshot: r.partner_snapshot as StatementDoc["partner_snapshot"], lines: r.lines as StatementDoc["lines"],
});
export const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

