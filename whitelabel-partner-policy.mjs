// Zentral konfigurierbare Regeln für den einladungsbasierten B2B-White-Label-Partnerpilot.
// Gilt ausschließlich für eigene White-Label-Lizenzen (Professional / Business), nie für Plus, Buch, Broker oder laufende Sub-Affiliate-Provisionen.
// Option B (Partner-Level-Freischaltung): Ein geworbener Partner ab konfiguriertem Kundenlevel schaltet 20 % ausschließlich für EIGENE neue Abschlüsse frei (nie rückwirkend, 0 % auf fremde Verkäufe).
// Alle Geldbeträge werden in kleinsten Währungseinheiten (z. B. Cent / Pence) ohne Gleitkomma-Rundungsdrift gerechnet.

// Wachstumsleiter (Dan, 12.12.2026): Zählt werden bestätigte Neukunden, App-Abo (Plus) und White-Label zusammen.
export const PARTNER_TIERS = Object.freeze([
  Object.freeze({ id: 'tier_1', minCustomers: 1, maxCustomers: 25, rateBps: 1000, percent: 10 }),
  Object.freeze({ id: 'tier_2', minCustomers: 26, maxCustomers: 50, rateBps: 1200, percent: 12 }),
  Object.freeze({ id: 'tier_3', minCustomers: 51, maxCustomers: 100, rateBps: 1500, percent: 15 }),
  Object.freeze({ id: 'tier_4', minCustomers: 101, maxCustomers: 250, rateBps: 1800, percent: 18 }),
  Object.freeze({ id: 'tier_5', minCustomers: 251, maxCustomers: null, rateBps: 2000, percent: 20 }),
]);
// Preise des App-Abos (Geld-Kompass Plus) in Cent; per Test gegen billing-config.js und den Katalog der Kasse geprüft.
export const PLUS_PRICES_EUR = Object.freeze({ month: 599, year: 4900 });
// White-Label darf empfehlen, wer mindestens Stufe 3 erreicht hat oder von Hand freigeschaltet wurde.
export const WHITELABEL_MIN_TIER_INDEX = 3;


/** @type {Readonly<{ enabled: boolean; unlockRateBps: number; minRecruitedQualifiedPartners: number; recruitedPartnerMinConfirmedCustomers: number }>} */
export const PARTNER_REFERRAL_UNLOCK = Object.freeze({
  enabled: true,
  unlockRateBps: 2000,
  minRecruitedQualifiedPartners: 1,
  recruitedPartnerMinConfirmedCustomers: 5,
});

export const PARTNER_TERMS_VERSION = '2026-12-j';
export const PARTNER_TERMS_URLS = Object.freeze({
  de: '/partner-bedingungen/',
  en: '/partner-bedingungen/?lang=en',
});

export const PARTNER_POLICY = Object.freeze({
  version: 2,
  termsVersion: PARTNER_TERMS_VERSION,
  scope: 'whitelabel',
  reviewHoldDays: 30,
  maxPaidBillingMonths: 3,
  // Wie viele bezahlte Rechnungen je Neukunde zählen (Standard): Monatsabo 3 Zahlungen, Jahresabo die erste Jahreszahlung.
  maxPaidPayments: Object.freeze({ month: 3, year: 1, once: 1 }),
  // Jahreszahlung: Provision auf wie viele Monatsanteile der Rechnung (12 = ganze Rechnung, 3 = nur ein Viertel).
  yearlyCommissionBasisMonths: 12,
  allowedPlans: Object.freeze(['plus', 'professional', 'business']),
  whitelabelPlans: Object.freeze(['professional', 'business']),
  allowedCurrencies: Object.freeze(['EUR', 'GBP', 'CHF', 'USD', 'CAD']),
  tiers: PARTNER_TIERS,
  partnerReferralUnlock: PARTNER_REFERRAL_UNLOCK,
});

const FREEMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch',
  'web.de', 't-online.de', 'freenet.de', 'posteo.de', 'mailbox.org',
  'outlook.com', 'outlook.de', 'hotmail.com', 'hotmail.de', 'live.com',
  'icloud.com', 'me.com', 'mac.com', 'yahoo.com', 'yahoo.de',
  'proton.me', 'protonmail.com', 'aol.com', 'bluewin.ch', 'aon.at',
]);

export function validatePartnerTiers(tiers = PARTNER_TIERS) {
  if (!Array.isArray(tiers) || tiers.length === 0) throw new Error('invalid_tiers');
  let expectedMin = 1;
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (!Number.isInteger(t.minCustomers) || t.minCustomers !== expectedMin) throw new Error('non_contiguous_tier_range');
    if (!Number.isInteger(t.rateBps) || t.rateBps <= 0 || t.rateBps > 5000) throw new Error('invalid_tier_rate');
    const isLast = i === tiers.length - 1;
    if (isLast) {
      if (t.maxCustomers !== null) throw new Error('last_tier_must_be_open');
    } else {
      if (!Number.isInteger(t.maxCustomers) || t.maxCustomers < t.minCustomers) throw new Error('invalid_tier_max');
      expectedMin = t.maxCustomers + 1;
    }
  }
  return true;
}

/**
 * Liefert die Staffel für den N-ten bestätigten Neukunden (rank >= 1).
 * Höhere Sätze gelten ausschließlich für neue Abschlüsse, niemals rückwirkend.
 */
export function tierForCustomerRank(rank, tiers = PARTNER_TIERS) {
  const n = Number(rank);
  if (!Number.isInteger(n) || n < 1) throw new Error('invalid_customer_rank');
  validatePartnerTiers(tiers);
  const found = tiers.find((t) => n >= t.minCustomers && (t.maxCustomers === null || n <= t.maxCustomers));
  if (!found) throw new Error('tier_not_found');
  return found;
}

/**
 * Ermittelt die effektive Provisionsstufe für einen NEUEN eigenen Abschluss (nie rückwirkend):
 * Entweder über die eigene Kundenstaffel oder über Option B (Freischaltung auf 20 %, sobald mindestens
 * minRecruitedQualifiedPartners geworbene Partner selbst das konfigurierte Kundenlevel erreicht haben).
 */
export function effectiveTierForPartnerDeal({
  customerRank,
  qualifiedRecruitedPartners = 0,
  tiers = PARTNER_TIERS,
  unlockPolicy = PARTNER_REFERRAL_UNLOCK,
}) {
  const baseTier = tierForCustomerRank(customerRank, tiers);
  const qualified = Math.max(0, Math.floor(Number(qualifiedRecruitedPartners) || 0));
  const unlockOn = !!(
    unlockPolicy &&
    unlockPolicy.enabled === true &&
    qualified >= (Number(unlockPolicy.minRecruitedQualifiedPartners) || 1) &&
    Number(unlockPolicy.unlockRateBps) > baseTier.rateBps
  );
  if (!unlockOn) return { ...baseTier, unlockedByPartnerReferral: false };
  const topTier = tiers[tiers.length - 1];
  const rateBps = Math.trunc(Number(unlockPolicy.unlockRateBps));
  return {
    id: topTier && topTier.rateBps === rateBps ? topTier.id : 'tier_partner_unlock',
    minCustomers: topTier ? topTier.minCustomers : baseTier.minCustomers,
    maxCustomers: null,
    rateBps,
    percent: rateBps / 100,
    unlockedByPartnerReferral: true,
  };
}

/**
 * Partner-Statusanzeige aus Anzahl bisher bestätigter Neukunden und optionaler Partner-Level-Freischaltung (Option B).
 * - activeTier: Stufe, die für den nächsten eigenen bestätigten Abschluss gilt (nie rückwirkend).
 * - achievedTier: zuletzt erreichte Stufe der bisherigen Abschlüsse (bei 0 -> Stufe 1 als Einstiegsstufe).
 * - nextTier / customersUntilNextTier: nächste höhere Stufe bzw. null, wenn Höchststufe (oder Option-B-20 %) aktiv ist.
 */
export function partnerTierProgress(
  confirmedCount,
  tiers = PARTNER_TIERS,
  {
    qualifiedRecruitedPartners = 0,
    recruitedPartnersTotal = 0,
    unlockPolicy = PARTNER_REFERRAL_UNLOCK,
  } = {},
) {
  const count = Math.max(0, Math.floor(Number(confirmedCount) || 0));
  validatePartnerTiers(tiers);
  const nextDealRank = count + 1;
  const qualified = Math.max(0, Math.floor(Number(qualifiedRecruitedPartners) || 0));
  const recruitedTotal = Math.max(qualified, Math.floor(Number(recruitedPartnersTotal) || 0));
  const activeTier = effectiveTierForPartnerDeal({
    customerRank: nextDealRank,
    qualifiedRecruitedPartners: qualified,
    tiers,
    unlockPolicy,
  });
  const achievedTier = count > 0 ? tierForCustomerRank(count, tiers) : tiers[0];
  const idx = tiers.findIndex((t) => t.id === activeTier.id);
  const nextTier = activeTier.unlockedByPartnerReferral ? null : (idx >= 0 && idx + 1 < tiers.length ? tiers[idx + 1] : null);
  const remainingToNext = nextTier ? Math.max(0, nextTier.minCustomers - nextDealRank) : 0;
  const minPartners = Math.max(1, Math.floor(Number(unlockPolicy?.minRecruitedQualifiedPartners) || 1));
  const minChildCustomers = Math.max(1, Math.floor(Number(unlockPolicy?.recruitedPartnerMinConfirmedCustomers) || 5));
  const unlockRateBps = Math.trunc(Number(unlockPolicy?.unlockRateBps) || 2000);
  return {
    confirmedCount: count,
    nextDealRank,
    activeTier,
    achievedTier,
    nextTier,
    // Anzahl zusätzlicher bestätigter Neukunden ab aktuellem Stand, bis die nächste Stufe greift (z. B. bei 3 bestätigten -> noch 2 bis #5 = 12 %).
    customersUntilNextTier: nextTier ? Math.max(0, nextTier.minCustomers - count) : 0,
    remainingAtCurrentTier: remainingToNext,
    partnerUnlock: {
      enabled: !!unlockPolicy?.enabled,
      unlocked: !!(unlockPolicy?.enabled && qualified >= minPartners),
      unlockRateBps,
      minRecruitedQualifiedPartners: minPartners,
      recruitedPartnerMinConfirmedCustomers: minChildCustomers,
      recruitedPartnersTotal: recruitedTotal,
      qualifiedRecruitedPartners: qualified,
    },
  };
}

export function normalizePartnerCode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(s) ? s : null;
}

export function partnerDemoLink(partnerCode, lang = 'de', site = 'https://geld-kompass.com') {
  const code = normalizePartnerCode(partnerCode);
  if (!code) throw new Error('invalid_partner_code');
  const base = String(site || 'https://geld-kompass.com').replace(/\/+$/, '');
  const path = lang === 'en' ? '/en/embed/' : '/einbinden/';
  return `${base}${path}?ref=${encodeURIComponent(code)}`;
}

/** Währungen, für die eine automatische Auszahlung eingerichtet ist (Verfügbarkeit bestätigt Stripe; öffentliche Texte sagen dazu nichts Festes zu). */
export const PAYOUT_CURRENCIES = Object.freeze(['EUR', 'GBP', 'USD']);

/**
 * Länder, in die Stripe Connect von einer US-Plattform auszahlen kann (grenzüberschreitende Auszahlungen: US, UK, EWR, CA, CH).
 * Alle anderen Länder: keine automatische Auszahlung; freigegebene Beträge bleiben als Guthaben stehen.
 */
export const CONNECT_COUNTRIES = Object.freeze([
  'US', 'CA', 'GB', 'CH',
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'IS', 'LI', 'NO',
]);
export function payoutRoute(countryRaw) {
  const c = String(countryRaw || '').trim().toUpperCase();
  return CONNECT_COUNTRIES.includes(c) ? 'connect' : 'manual';
}

/** Kampagnenname eines Partner-Links: klein geschrieben, nur a-z 0-9 _ -, höchstens 32 Zeichen; sonst null. */
export function normalizeCampaign(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(s) ? s : null;
}

/**
 * Empfehlungslink mit Kampagne. product: 'plus' (App) oder 'whitelabel' (Einbinden-Seite).
 * @param {string} partnerCode
 * @param {string} [product]
 * @param {string|null} [campaign]
 * @param {string} [lang]
 * @param {string} [site]
 */
export function partnerCampaignLink(partnerCode, product = 'plus', campaign = null, lang = 'de', site = 'https://geld-kompass.com') {
  const code = normalizePartnerCode(partnerCode);
  if (!code) throw new Error('invalid_partner_code');
  const camp = campaign ? normalizeCampaign(campaign) : null;
  if (campaign && !camp) throw new Error('invalid_campaign');
  const base = String(site || 'https://geld-kompass.com').replace(/\/+$/, '');
  const path = product === 'whitelabel' ? (lang === 'en' ? '/en/embed/' : '/einbinden/') : '/app/';
  const q = [];
  if (product !== 'whitelabel' && lang === 'en') q.push('lang=en');
  q.push('ref=' + encodeURIComponent(code));
  if (camp) q.push('c=' + encodeURIComponent(camp));
  return `${base}${path}?${q.join('&')}`;
}

/** Empfehlungslink für das App-Abo (Geld-Kompass Plus). */
export function partnerAppLink(partnerCode, lang = 'de', site = 'https://geld-kompass.com') {
  const code = normalizePartnerCode(partnerCode);
  if (!code) throw new Error('invalid_partner_code');
  const base = String(site || 'https://geld-kompass.com').replace(/\/+$/, '');
  return `${base}/app/?${lang === 'en' ? 'lang=en&' : ''}ref=${encodeURIComponent(code)}`;
}

export function normalizeEmail(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : null;
}

export function emailDomain(raw) {
  const mail = normalizeEmail(raw);
  if (!mail) return null;
  return mail.slice(mail.indexOf('@') + 1);
}

/**
 * Verhindert Selbstempfehlungen über Nutzer-ID, E-Mail-Adresse, Stripe-Kunden-ID
 * oder identische Unternehmens-E-Mail-Domain (Freemail-Anbieter ausgenommen).
 */
export function isSelfReferral({
  partnerUserId,
  partnerEmail,
  partnerStripeCustomerId,
  customerUserId,
  customerEmail,
  customerStripeCustomerId,
}) {
  if (partnerUserId && customerUserId && String(partnerUserId) === String(customerUserId)) return true;
  if (partnerStripeCustomerId && customerStripeCustomerId && String(partnerStripeCustomerId) === String(customerStripeCustomerId)) return true;
  const pMail = normalizeEmail(partnerEmail);
  const cMail = normalizeEmail(customerEmail);
  if (pMail && cMail && pMail === cMail) return true;
  const pDom = emailDomain(pMail);
  const cDom = emailDomain(cMail);
  if (pDom && cDom && pDom === cDom && !FREEMAIL_DOMAINS.has(pDom)) return true;
  return false;
}

/**
 * Berechnet den provisionsfähigen Nettoerlös einer bezahlten Stripe-Rechnung in kleinsten Währungseinheiten:
 * Tatsächlich bezahlter Betrag nach Rabatten, abzüglich Umsatzsteuer.
 * Unbezahlte Rechnungen oder 0-Beträge ergeben immer 0.
 */
export function extractInvoiceNetMinor(invoice) {
  if (!invoice || invoice.status !== 'paid') return { eligible: false, reason: 'invoice_not_paid', grossMinor: 0, taxMinor: 0, netMinor: 0 };
  const grossMinor = Number.isInteger(invoice.amount_paid) ? invoice.amount_paid : 0;
  if (grossMinor <= 0) return { eligible: false, reason: 'zero_amount_paid', grossMinor: 0, taxMinor: 0, netMinor: 0 };
  let taxMinor = 0;
  if (Array.isArray(invoice.total_taxes) && invoice.total_taxes.length > 0) {
    taxMinor = invoice.total_taxes.reduce((sum, entry) => sum + (Number.isInteger(entry?.amount) && entry.amount > 0 ? entry.amount : 0), 0);
  } else if (Number.isInteger(invoice.tax) && invoice.tax > 0) {
    taxMinor = invoice.tax;
  }
  const clampedTax = Math.min(grossMinor, Math.max(0, taxMinor));
  const netMinor = Math.max(0, grossMinor - clampedTax);
  return { eligible: netMinor > 0, reason: netMinor > 0 ? null : 'zero_net_revenue', grossMinor, taxMinor: clampedTax, netMinor };
}

/**
 * Exakte Provisionsberechnung in kleinsten Währungseinheiten (kaufmännische Rundung half-up, ohne Float-Drift).
 */
export function calculateCommissionMinor(netMinor, rateBps) {
  const net = Math.trunc(Number(netMinor) || 0);
  const bps = Math.trunc(Number(rateBps) || 0);
  if (net <= 0 || bps <= 0) return 0;
  return Math.floor((net * bps + 5000) / 10000);
}

/**
 * Berechnet die exakte negative Korrekturbuchung in kleinsten Währungseinheiten für Teil-/Vollerstattung oder Chargeback.
 * Invariante: originalCommissionMinor + Summe(adjustments) === calculateCommissionMinor(verbleibenderNettoerlös, rateBps).
 */
export function calculateRefundAdjustmentMinor({
  originalGrossMinor,
  originalNetMinor,
  originalCommissionMinor,
  alreadyRefundedGrossMinor = 0,
  refundDeltaGrossMinor = 0,
  rateBps,
  alreadyAdjustedCommissionMinor = 0,
}) {
  const gross = Math.max(0, Math.trunc(Number(originalGrossMinor) || 0));
  const net = Math.max(0, Math.trunc(Number(originalNetMinor) || 0));
  const origComm = Math.max(0, Math.trunc(Number(originalCommissionMinor) || 0));
  const prevRefund = Math.max(0, Math.trunc(Number(alreadyRefundedGrossMinor) || 0));
  const deltaRefund = Math.max(0, Math.trunc(Number(refundDeltaGrossMinor) || 0));
  const prevAdj = Math.min(0, Math.trunc(Number(alreadyAdjustedCommissionMinor) || 0));
  if (gross <= 0 || origComm <= 0 || deltaRefund <= 0) {
    return { adjustmentMinor: 0, remainingGrossMinor: Math.max(0, gross - prevRefund), remainingNetMinor: net, isFullReversal: false };
  }
  const totalRefunded = Math.min(gross, prevRefund + deltaRefund);
  const remainingGrossMinor = Math.max(0, gross - totalRefunded);
  const isFullReversal = remainingGrossMinor === 0;
  const remainingNetMinor = isFullReversal
    ? 0
    : Math.floor((net * remainingGrossMinor + Math.floor(gross / 2)) / gross);
  const targetCommission = isFullReversal ? 0 : calculateCommissionMinor(remainingNetMinor, rateBps);
  const currentNetCommission = Math.max(0, origComm + prevAdj);
  const adjustmentMinor = Math.min(0, targetCommission - currentNetCommission);
  return { adjustmentMinor, remainingGrossMinor, remainingNetMinor, isFullReversal };
}

export function isEligibleBillingMonth(monthIndex, maxMonths = PARTNER_POLICY.maxPaidBillingMonths) {
  const m = Math.trunc(Number(monthIndex) || 0);
  return m >= 1 && m <= maxMonths;
}

/** Stufe (1 bis 5) eines Partners nach bestätigten Neukunden; ohne Kunden gilt Stufe 1. */
export function partnerStageNumber(confirmedCustomers, tiers = PARTNER_TIERS) {
  const n = Math.max(1, Math.floor(Number(confirmedCustomers) || 0));
  const idx = tiers.findIndex((t) => n >= t.minCustomers && (t.maxCustomers === null || n <= t.maxCustomers));
  return idx < 0 ? 1 : idx + 1;
}

/** White-Label empfehlen: ab Stufe 3 oder durch Freischaltung von Hand (Admin). App-Abo (Plus) ist immer erlaubt. */
export function canReferWhiteLabel({ confirmedCustomersCount = 0, adminUnlocked = false } = {}) {
  return adminUnlocked === true || partnerStageNumber(confirmedCustomersCount) >= WHITELABEL_MIN_TIER_INDEX;
}

/**
 * Zählt diese bezahlte Rechnung für die Provision?
 * Standard begrenzt (Monat: 3 Zahlungen, Jahr: 1 Zahlung). Bei "lebenslang" zählt jede bezahlte Rechnung,
 * solange das Abo zahlt; Erstattung und Chargeback buchen danach zurück.
 */
export function isEligiblePayment({ interval = 'month', paymentNumber = 1, lifetime = false } = {}) {
  if (interval !== 'month' && interval !== 'year' && interval !== 'once') return false;
  const n = Math.trunc(Number(paymentNumber) || 0);
  if (n < 1) return false;
  return lifetime === true || n <= PARTNER_POLICY.maxPaidPayments[interval];
}

/** Einmalpakete (App-Abo Plus, 5/10 Jahre): einmalige Provision auf den Netto-Kaufbetrag. */
/* Max 5/10 Jahre (Dan, 18.12.2026): gleiche Provision wie die Plus-Pässe. */
export const ONE_TIME_PASSES = Object.freeze(['plus_5y', 'plus_10y', 'max_5y', 'max_10y']);
/** Zusatzprodukte (Dan 13.12.2026): Arbeitsbuch und Freiheits-Report bringen dem Partner eine einmalige Provision wie die Pässe. */
export const ADD_ON_ITEMS = Object.freeze(['workbook', 'report']);
export const ONE_TIME_ITEMS = Object.freeze([...ONE_TIME_PASSES, ...ADD_ON_ITEMS]);
export const isOneTimeItem = (item) => ONE_TIME_ITEMS.includes(String(item));
/** Vermerk in der Buchung je Produkt. */
/** Zählt der Kauf für den Stufenaufstieg? Arbeitsbuch und Report: nein (nur Provision). */
export const countsForTier = (item) => !ADD_ON_ITEMS.includes(String(item));
export const oneTimeNote = (item) => (item === 'workbook' ? 'Arbeitsbuch' : item === 'report' ? 'Freiheits-Report' : 'Einmalpaket');

/**
 * Netto eines Einmalkaufs: bezahlter Betrag minus Umsatzsteuer minus Zahlungsgebühr des Anbieters (Stripe), nie unter 0.
 * Krypto hat keine Anbieter-Gebühr und keine berechnete Steuer (fee = 0, tax = 0).
 */
/** @param {{amountMinor?: number, taxMinor?: number, feeMinor?: number}} [p] */
export function oneTimeNetMinor({ amountMinor, taxMinor = 0, feeMinor = 0 } = {}) {
  const gross = Math.trunc(Number(amountMinor) || 0);
  if (gross <= 0) return { eligible: false, reason: 'zero_amount_paid', grossMinor: 0, taxMinor: 0, feeMinor: 0, netMinor: 0 };
  const tax = Math.min(gross, Math.max(0, Math.trunc(Number(taxMinor) || 0)));
  const fee = Math.min(gross - tax, Math.max(0, Math.trunc(Number(feeMinor) || 0)));
  const net = gross - tax - fee;
  return { eligible: net > 0, reason: net > 0 ? null : 'zero_net_revenue', grossMinor: gross, taxMinor: tax, feeMinor: fee, netMinor: net };
}

/** Basis der Provision einer Rechnung: Monat = ganze Netto-Summe, Jahr = Netto-Summe mal Monatsanteil/12. */
export function commissionBasisMinor(netMinor, interval = 'month') {
  const net = Math.max(0, Math.trunc(Number(netMinor) || 0));
  if (interval !== 'year') return net; // Monat und Einmalpaket: ganzer Netto-Betrag
  const months = Math.min(12, Math.max(1, Math.trunc(PARTNER_POLICY.yearlyCommissionBasisMonths)));
  return Math.round((net * months) / 12);
}

export function reviewEligibleAt(firstPaidAtMs, reviewHoldDays = PARTNER_POLICY.reviewHoldDays) {
  const t = Number(firstPaidAtMs);
  if (!Number.isFinite(t)) throw new Error('invalid_timestamp');
  return t + reviewHoldDays * 86400 * 1000;
}

export function isReviewPeriodComplete(firstPaidAtMs, nowMs, reviewHoldDays = PARTNER_POLICY.reviewHoldDays) {
  return Number(nowMs) >= reviewEligibleAt(firstPaidAtMs, reviewHoldDays);
}

/**
 * Unverbindliche 12-Monats-Modellrechnung für den Partner-Provisionsrechner (in kleinsten Währungseinheiten).
 * Berücksichtigt exakt:
 * - bestehenden Startstand bestätigter Neukunden (startConfirmedCount)
 * - nicht-rückwirkende Staffel je neuem Abschluss (1–4: 10 %, 5–9: 12 %, 10–19: 15 %, 20–39: 18 %, ab 40: 20 %)
 * - optionale Option-B-Freischaltung (20 % auf eigene neue Abschlüsse)
 * - maximal 3 tatsächlich bezahlte Abrechnungsmonate je Neukunde (maxPaidMonths)
 */
export function simulatePartnerEarnings({
  startConfirmedCount = 0,
  newCustomersPerMonth = 3,
  netMonthlyMinor = 7900,
  months = 12,
  partnerLevelUnlocked = false,
  tiers = PARTNER_TIERS,
  unlockPolicy = PARTNER_REFERRAL_UNLOCK,
  maxPaidMonths = PARTNER_POLICY.maxPaidBillingMonths,
}) {
  validatePartnerTiers(tiers);
  const start = Math.max(0, Math.floor(Number(startConfirmedCount) || 0));
  const perMonth = Math.max(1, Math.min(50, Math.floor(Number(newCustomersPerMonth) || 1)));
  const net = Math.max(0, Math.trunc(Number(netMonthlyMinor) || 0));
  const horizon = Math.max(1, Math.min(24, Math.floor(Number(months) || 12)));
  const cap = Math.max(1, Math.floor(Number(maxPaidMonths) || 3));
  const qualified = partnerLevelUnlocked ? (unlockPolicy?.minRecruitedQualifiedPartners || 1) : 0;

  let rankCursor = start;
  const cohorts = [];
  const schedule = [];
  let cumulativeMinor = 0;

  for (let m = 1; m <= horizon; m++) {
    let cohortMonthlyCommission = 0;
    let lastRateBps = tiers[0].rateBps;
    for (let i = 0; i < perMonth; i++) {
      rankCursor += 1;
      const tier = effectiveTierForPartnerDeal({
        customerRank: rankCursor,
        qualifiedRecruitedPartners: qualified,
        tiers,
        unlockPolicy,
      });
      lastRateBps = tier.rateBps;
      cohortMonthlyCommission += calculateCommissionMinor(net, tier.rateBps);
    }
    cohorts.push({ startMonth: m, count: perMonth, monthlyCommissionMinor: cohortMonthlyCommission });

    let monthPayoutMinor = 0;
    let activePayingCustomers = 0;
    for (const c of cohorts) {
      const age = m - c.startMonth + 1;
      if (age >= 1 && age <= cap) {
        monthPayoutMinor += c.monthlyCommissionMinor;
        activePayingCustomers += c.count;
      }
    }
    cumulativeMinor += monthPayoutMinor;
    schedule.push({
      month: m,
      newCustomers: perMonth,
      totalConfirmed: rankCursor,
      activePayingCustomers,
      latestRateBps: lastRateBps,
      monthlyCommissionMinor: monthPayoutMinor,
      cumulativeCommissionMinor: cumulativeMinor,
    });
  }

  return {
    schedule,
    totalCommissionMinor: cumulativeMinor,
    finalMonthCommissionMinor: schedule[schedule.length - 1]?.monthlyCommissionMinor || 0,
    finalConfirmedCustomers: rankCursor,
    finalRateBps: schedule[schedule.length - 1]?.latestRateBps || tiers[0].rateBps,
  };
}

/**
 * CSV-Zelle nach RFC 4180 inkl. Schutz gegen Tabellenkalkulations-Formelinjektion (OWASP).
 * Numerische Felder (z. B. negative Korrekturbuchungen wie -15.80) bleiben unverfälscht numerisch.
 */
export function escapeCsvCell(value, { numeric = false } = {}) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (!numeric && /^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  if (/[",\r\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function minorToDecimal(minor) {
  return (Math.trunc(Number(minor) || 0) / 100).toFixed(2);
}

/**
 * Erstellt eine Buchhaltungs-CSV (UTF-8 mit BOM) für Partner-Provisionsbuchungen nach optionalem Monat (YYYY-MM) und Währung.
 */
export function buildPartnerLedgerCsv({ ledger = [], partners = [], periodMonth = '', currency = '' } = {}) {
  const byPartner = new Map(partners.map((p) => [p.id, p]));
  const monthFilter = String(periodMonth || '').trim();
  const curFilter = String(currency || '').trim().toUpperCase();
  const header = [
    'date_utc', 'period_month', 'partner_code', 'partner_name', 'partner_email',
    'entry_type', 'billing_month', 'stripe_invoice_id', 'currency',
    'net_amount', 'net_minor', 'rate_percent', 'commission_amount', 'commission_minor',
    'status', 'payout_id', 'note',
  ];
  const rows = [header.join(',')];
  for (const e of ledger) {
    const created = String(e.createdAt || '');
    const ym = created.slice(0, 7);
    const cur = String(e.currency || '').toUpperCase();
    if (monthFilter && ym !== monthFilter) continue;
    if (curFilter && curFilter !== 'ALL' && cur !== curFilter) continue;
    const p = byPartner.get(e.partnerId);
    rows.push([
      escapeCsvCell(created),
      escapeCsvCell(ym),
      escapeCsvCell(p?.partnerCode || ''),
      escapeCsvCell(p?.displayName || ''),
      escapeCsvCell(p?.contactEmail || ''),
      escapeCsvCell(e.entryType || ''),
      escapeCsvCell(e.billingMonthIndex ?? '', { numeric: true }),
      escapeCsvCell(e.stripeInvoiceId || ''),
      escapeCsvCell(cur),
      escapeCsvCell(minorToDecimal(e.netMinor), { numeric: true }),
      escapeCsvCell(Math.trunc(Number(e.netMinor) || 0), { numeric: true }),
      escapeCsvCell(((Number(e.rateBps) || 0) / 100).toFixed(2), { numeric: true }),
      escapeCsvCell(minorToDecimal(e.commissionMinor), { numeric: true }),
      escapeCsvCell(Math.trunc(Number(e.commissionMinor) || 0), { numeric: true }),
      escapeCsvCell(e.status || ''),
      escapeCsvCell(e.payoutId || ''),
      escapeCsvCell(e.note || ''),
    ].join(','));
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}

/**
 * Erstellt eine Buchhaltungs-CSV (UTF-8 mit BOM) für erfasste monatliche manuelle Auszahlungen nach Monat & Währung.
 */
export function buildPartnerPayoutsCsv({ payouts = [], partners = [], periodMonth = '', currency = '' } = {}) {
  const byPartner = new Map(partners.map((p) => [p.id, p]));
  const monthFilter = String(periodMonth || '').trim();
  const curFilter = String(currency || '').trim().toUpperCase();
  const header = [
    'period_month', 'paid_at_utc', 'partner_code', 'partner_name', 'partner_email',
    'currency', 'entry_count', 'total_amount', 'total_minor', 'payment_reference', 'note',
  ];
  const rows = [header.join(',')];
  for (const po of payouts) {
    const ym = String(po.periodMonth || '');
    const cur = String(po.currency || '').toUpperCase();
    if (monthFilter && ym !== monthFilter) continue;
    if (curFilter && curFilter !== 'ALL' && cur !== curFilter) continue;
    const p = byPartner.get(po.partnerId);
    rows.push([
      escapeCsvCell(ym),
      escapeCsvCell(po.paidAt || ''),
      escapeCsvCell(p?.partnerCode || ''),
      escapeCsvCell(p?.displayName || ''),
      escapeCsvCell(p?.contactEmail || ''),
      escapeCsvCell(cur),
      escapeCsvCell(Math.trunc(Number(po.entryCount) || 0), { numeric: true }),
      escapeCsvCell(minorToDecimal(po.totalMinor), { numeric: true }),
      escapeCsvCell(Math.trunc(Number(po.totalMinor) || 0), { numeric: true }),
      escapeCsvCell(po.paymentReference || ''),
      escapeCsvCell(po.note || ''),
    ].join(','));
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
