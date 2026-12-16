import { MARKETS } from './whitelabel-policy.mjs';

// Empty, invalid and zero are deliberately distinct. No coercion of booleans,
// hexadecimal, exponent notation or partially numeric strings.
export function parseNonNegativeNumber(value) {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return { status: 'missing', value: null };
  if (typeof value !== 'number' && typeof value !== 'string') return { status: 'invalid', value: null };
  const raw = typeof value === 'string' ? value.trim() : String(value);
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)) return { status: 'invalid', value: null };
  const number = Number(raw.replace(',', '.'));
  return Number.isFinite(number) && number >= 0 ? { status: 'valid', value: number } : { status: 'invalid', value: null };
}

export function recommendPlan({ websiteType, domains, branding, attributionAccepted, resellerRights = false } = {}) {
  const count = parseNonNegativeNumber(domains);
  if (!['own', 'clients'].includes(websiteType) || count.status !== 'valid' || !Number.isSafeInteger(count.value) || count.value < 1 || typeof branding !== 'boolean' || typeof attributionAccepted !== 'boolean' || typeof resellerRights !== 'boolean') {
    return { plan: null, reason: 'invalid', href: null };
  }
  if (websiteType === 'clients' || resellerRights || count.value > 10) return { plan: 'custom', reason: 'agreement', href: '#ebPricing' };
  if (!branding && attributionAccepted) return { plan: 'free', reason: 'attribution', href: '#ebCode' };
  return { plan: count.value <= 3 ? 'professional' : 'business', reason: 'branding', href: '#ebPricing' };
}

// Minor currency units throughout. Comparison is deliberately regular monthly
// pricing x 12, independent of offer windows and annual-prepayment discounts.
export function calculateCostComparison({ developmentHours, hourlyRate, maintenanceHours, plan, currency } = {}) {
  const inputs = [developmentHours, hourlyRate, maintenanceHours].map(parseNonNegativeNumber);
  if (inputs.some(input => input.status === 'invalid')) return { status: 'invalid' };
  if (inputs.some(input => input.status === 'missing')) return { status: 'missing' };
  if (!Object.hasOwn(MARKETS, currency) || !['free', 'professional', 'business', 'custom'].includes(plan)) return { status: 'invalid' };
  const [development, rate, maintenance] = inputs.map(input => input.value);
  const developmentMinor = Math.round(development * rate * 100);
  const maintenanceAnnualMinor = Math.round(maintenance * rate * 12 * 100);
  const ownAnnualMinor = developmentMinor + maintenanceAnnualMinor;
  if (![developmentMinor, maintenanceAnnualMinor, ownAnnualMinor].every(Number.isSafeInteger)) return { status: 'invalid' };
  const licenseAnnualMinor = plan === 'custom' ? null : plan === 'free' ? 0 : MARKETS[currency][plan === 'professional' ? 0 : 1] * 12;
  return { status: 'valid', currency, developmentMinor, maintenanceAnnualMinor, ownAnnualMinor, licenseAnnualMinor };
}

const COPY = {
  de: {
    title: 'Welche Einbindung passt zu deinem Unternehmen?', legend: 'Dein Einsatz', choose: 'Bitte wählen',
    websites: 'Wo möchtest du die Rechner einsetzen?', own: 'Eigene Unternehmenswebsites', clients: 'Kundenwebsites', domains: 'Anzahl ganzer Domains (mindestens 1)',
    branding: 'Ist ein eigener Markenauftritt nötig?', yes: 'Ja', no: 'Nein', attribution: 'Ich akzeptiere den sichtbaren Anbieterhinweis.',
    reseller: 'Ich benötige weitergehende Kunden- oder Resellerrechte.',
    incomplete: 'Bitte wähle den Einsatz und den Markenauftritt und gib eine ganze Domainanzahl ab 1 an.',
    free: 'Kostenlos mit Anbieterhinweis', professional: 'Professional', business: 'Business', custom: 'Individuelle Vereinbarung',
    attributionReason: 'Für eigene Unternehmenswebsites mit sichtbarem Anbieterhinweis, ohne weitergehende Kunden- oder Resellerrechte.',
    professionalReason: 'Für bis zu 3 eigene Unternehmensdomains. Kundenwebsites und Resellerrechte sind nicht enthalten.',
    businessReason: 'Für bis zu 10 eigene Unternehmensdomains. Kundenwebsites und Resellerrechte sind nicht enthalten.',
    customReason: 'Für Kundenwebsites, weitergehende Kunden- oder Resellerrechte oder mehr als 10 Domains muss der Umfang individuell vereinbart werden.',
    code: 'Kostenlose Einbindung ansehen', pricing: 'Pakete und Konditionen ansehen', demo: 'Verkaufsvorführung ansehen',
    optional: 'Optional: eigene Entwicklung vergleichen', development: 'Entwicklung (Stunden)', rate: 'Stundensatz', maintenance: 'Wartung (Stunden pro Monat)',
    missing: 'Für den 12-Monatsvergleich alle drei eigenen Kostenangaben ausfüllen. Eine 0 ist gültig.', invalid: 'Bitte gültige, nicht negative Zahlen eingeben.',
    decisionFirst: 'Bitte zuerst den Einsatz vollständig auswählen.', currencyMissing: 'Bitte eine unterstützte Abrechnungswährung wählen.',
    ownCost: 'Eigene Entwicklung und Wartung über 12 Monate', licenseCost: 'Reguläre Lizenzkosten über 12 Monate', individualCost: 'Lizenzkosten: nach individueller Vereinbarung.',
    basis: 'Regulärer Vergleich: 12 Monatszahlungen ohne Aktionsrabatte oder Jahresvorauszahlungsrabatte. Lizenzpreise einschließlich anfallender indirekter Steuern. Eigene Kosten in derselben Währung und auf vergleichbarer Steuer- und Kostenbasis angeben. Berücksichtigt werden nur deine Entwicklungs- und Wartungsstunden zum eingegebenen Stundensatz. Weitere Kosten sind nicht enthalten. Keine Preisgarantie; verbindlich ist das Angebot vor der Bestellung.',
    currencyNote: 'Währung gemäß Abrechnungswährung. Bei einem Wechsel werden deine Eingaben in der gewählten Währung interpretiert, nicht umgerechnet.'
  },
  en: {
    title: 'Which embed fits your business?', legend: 'Your use case', choose: 'Please select',
    websites: 'Where will you use the calculators?', own: 'Your own company websites', clients: 'Client websites', domains: 'Number of whole domains (at least 1)',
    branding: 'Do you need your own branding?', yes: 'Yes', no: 'No', attribution: 'I accept the visible provider attribution.',
    reseller: 'I need additional client or reseller rights.',
    incomplete: 'Please select your use case and branding needs, and enter a whole domain count of at least 1.',
    free: 'Free with provider attribution', professional: 'Professional', business: 'Business', custom: 'Individual agreement',
    attributionReason: 'For your own company websites with visible provider attribution, without additional client or reseller rights.',
    professionalReason: 'For up to 3 of your own company domains. Client websites and reseller rights are not included.',
    businessReason: 'For up to 10 of your own company domains. Client websites and reseller rights are not included.',
    customReason: 'Client websites, additional client or reseller rights, or more than 10 domains require an individually agreed scope.',
    code: 'View free embed', pricing: 'View plans and terms', demo: 'View sales demonstration',
    optional: 'Optional: compare your own development costs', development: 'Development (hours)', rate: 'Hourly rate', maintenance: 'Maintenance (hours per month)',
    missing: 'Complete all three of your own cost inputs for the 12-month comparison. A 0 is valid.', invalid: 'Please enter valid non-negative numbers.',
    decisionFirst: 'Please complete your use case first.', currencyMissing: 'Please select a supported billing currency.',
    ownCost: 'Your development and maintenance over 12 months', licenseCost: 'Regular licence costs over 12 months', individualCost: 'Licence costs: by individual agreement.',
    basis: 'Regular comparison: 12 monthly payments without promotional or annual-prepayment discounts. Licence prices include applicable indirect taxes. Enter your own costs in the same currency and on a comparable tax and cost basis. Only your development and maintenance hours at your entered hourly rate are included. Other costs are excluded. No price guarantee; the offer before ordering is binding.',
    currencyNote: 'Currency follows the billing currency. On a currency change, your inputs are interpreted in the selected currency, not converted.'
  }
};

export function mountB2BDecision(doc = globalThis.document) {
  const root = doc?.getElementById('b2bDecision');
  if (!root || root.dataset.b2bMounted === 'true') return null;
  const en = doc.documentElement.lang.toLowerCase().split('-')[0] === 'en';
  const t = COPY[en ? 'en' : 'de'];
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    node.className = `b2b-${className}`;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const field = (parent, key, title, options) => {
    const label = make('label', 'field', title);
    const control = make(options ? 'select' : 'input', 'input');
    control.id = `b2b-${key}`;
    control.name = key;
    label.htmlFor = control.id;
    if (options) for (const [value, text] of [['', t.choose], ...options]) {
      const option = make('option', 'option', text); option.value = value; control.append(option);
    }
    else { control.type = 'number'; control.min = '0'; control.step = 'any'; control.inputMode = 'decimal'; }
    label.append(control); parent.append(label); return control;
  };
  const checkbox = (parent, key, text) => {
    const label = make('label', 'check');
    const input = make('input', 'checkbox'); input.type = 'checkbox'; input.id = `b2b-${key}`; input.name = key;
    label.htmlFor = input.id; label.append(input, doc.createTextNode(text)); parent.append(label); return input;
  };
  const heading = make('h2', 'title', t.title);
  const form = make('form', 'form');
  form.addEventListener('submit', event => event.preventDefault());
  const usage = make('fieldset', 'fieldset'); usage.append(make('legend', 'legend', t.legend));
  const websites = field(usage, 'websites', t.websites, [['own', t.own], ['clients', t.clients]]);
  const domains = field(usage, 'domains', t.domains); domains.min = '1'; domains.step = '1'; domains.inputMode = 'numeric';
  const branding = field(usage, 'branding', t.branding, [['yes', t.yes], ['no', t.no]]);
  websites.required = domains.required = branding.required = true;
  const attribution = checkbox(usage, 'attribution', t.attribution);
  const reseller = checkbox(usage, 'reseller', t.reseller);
  const result = make('div', 'result'); result.setAttribute('aria-live', 'polite'); result.setAttribute('aria-atomic', 'true');
  const costs = make('fieldset', 'fieldset'); costs.append(make('legend', 'legend', t.optional));
  const development = field(costs, 'development', t.development);
  const rate = field(costs, 'rate', t.rate);
  const maintenance = field(costs, 'maintenance', t.maintenance);
  const currencyNote = make('p', 'note', t.currencyNote); currencyNote.id = 'b2b-currency-note'; costs.append(currencyNote);
  for (const input of [development, rate, maintenance]) input.setAttribute('aria-describedby', currencyNote.id);
  const comparison = make('div', 'comparison'); comparison.setAttribute('aria-live', 'polite'); comparison.setAttribute('aria-atomic', 'true');
  costs.append(comparison, make('p', 'note', t.basis));
  const demo = make('a', 'demo', t.demo); demo.href = '#b2bDemo';
  form.append(usage, result, costs); root.append(heading, form, demo);
  root.dataset.b2bMounted = 'true';
  const update = () => {
    const decision = recommendPlan({ websiteType: websites.value, domains: domains.value, branding: branding.value === '' ? null : branding.value === 'yes', attributionAccepted: attribution.checked, resellerRights: reseller.checked });
    result.replaceChildren();
    if (!decision.plan) result.append(make('p', 'message', t.incomplete));
    else {
      const reason = decision.plan === 'free' ? t.attributionReason : t[`${decision.plan}Reason`];
      const link = make('a', 'cta', decision.plan === 'free' ? t.code : t.pricing); link.href = decision.href;
      result.append(make('h3', 'recommendation', t[decision.plan]), make('p', 'reason', reason), link);
    }
    const currency = doc.getElementById('wlCurrency')?.value;
    rate.parentElement.firstChild.textContent = `${t.rate}${Object.hasOwn(MARKETS, currency) ? ` (${currency})` : ''}`;
    comparison.replaceChildren();
    const quote = calculateCostComparison({ developmentHours: development.value, hourlyRate: rate.value, maintenanceHours: maintenance.value, plan: decision.plan, currency });
    let message = quote.status === 'missing' ? t.missing : quote.status === 'invalid' ? t.invalid : null;
    if (quote.status !== 'missing' && !decision.plan) message = t.decisionFirst;
    else if (quote.status !== 'missing' && !Object.hasOwn(MARKETS, currency)) message = t.currencyMissing;
    if (message) { comparison.append(make('p', 'message', message)); return; }
    const money = minor => new Intl.NumberFormat(en ? 'en-GB' : 'de-DE', { style: 'currency', currency }).format(minor / 100);
    comparison.append(make('p', 'own-cost', `${t.ownCost}: ${money(quote.ownAnnualMinor)}`));
    comparison.append(make('p', 'license-cost', quote.licenseAnnualMinor === null ? t.individualCost : `${t.licenseCost}: ${money(quote.licenseAnnualMinor)}`));
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  // Delegation also handles a selector mounted later by the pricing module.
  const onCurrency = event => { if (event.target?.id === 'wlCurrency') update(); };
  doc.addEventListener('change', onCurrency);
  update();
  return { update };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountB2BDecision(), { once: true });
  else mountB2BDecision();
}
