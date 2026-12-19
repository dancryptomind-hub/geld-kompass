// Partnerzuordnung beim Kauf von Einmalprodukten (Pässe, Arbeitsbuch, Freiheits-Report).
// Regel (First-Touch): Hat der angemeldete Käufer schon eine laufende oder bestätigte Empfehlung, gilt deren Partner; der Code aus dem Browser
// überschreibt nie. Sonst gilt der Code aus dem Link. Alles läuft über dieselbe Prüfung wie sonst (aktiver Partner, keine Selbstempfehlung).
import { sql } from "./billing.ts";
import { PartnerPilotEngine, isPartnerPilotActive, isPartnerSandboxAllowed } from "./whitelabel-partner.ts";
import { pgPartnerStore } from "./whitelabel-partner-db.ts";

export async function resolveOneTimePartner(
  rawCode: unknown,
  buyer: { id: string; email?: string | null } | null,
): Promise<string | null> {
  const store = pgPartnerStore();
  if (!await isPartnerPilotActive(store).catch(() => false)) return null;
  const engine = new PartnerPilotEngine(store, isPartnerSandboxAllowed());
  if (buyer) {
    const rows = await sql()`select r.partner_code from billing.whitelabel_partner_referrals r
      join billing.whitelabel_partners p on p.id = r.partner_id
      where r.customer_user_id = ${buyer.id}::uuid and r.status in ('pending_review','confirmed') and p.status = 'active'
      order by r.created_at asc limit 1`.catch(() => []);
    if (rows[0]?.partner_code) {
      const existing = await engine.validateCheckoutReferral({ rawPartnerCode: rows[0].partner_code, buyerUser: buyer, plan: "plus" }).catch(() => null);
      if (existing) return existing.partnerCode;
    }
  }
  if (!rawCode) return null;
  const v = await engine.validateCheckoutReferral({ rawPartnerCode: rawCode, buyerUser: buyer, plan: "plus" }).catch(() => null);
  return v ? v.partnerCode : null;
}
