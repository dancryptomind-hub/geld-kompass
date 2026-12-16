import test from 'node:test';
import assert from 'node:assert/strict';
import { recommendPlan, calculateCostComparison, parseNonNegativeNumber, mountB2BDecision } from '../b2b-decision.mjs';

const own = { websiteType: 'own', domains: 1, branding: true, attributionAccepted: false };
const cost = { developmentHours: 10, hourlyRate: 100, maintenanceHours: 2, plan: 'professional', currency: 'EUR' };

test('paid own-domain boundaries: 1/3 Professional, 4/10 Business, 11 custom', () => {
  for (const [domains, plan] of [[1, 'professional'], [3, 'professional'], [4, 'business'], [10, 'business'], [11, 'custom'], [Number.MAX_SAFE_INTEGER, 'custom']]) {
    assert.equal(recommendPlan({ ...own, domains }).plan, plan, String(domains));
  }
});

test('Free requires explicit attribution consent and no branding requirement', () => {
  for (const domains of [1, 3, 4, 10]) {
    assert.deepEqual(recommendPlan({ ...own, domains, branding: false, attributionAccepted: true }), { plan: 'free', reason: 'attribution', href: '#ebCode' });
    assert.notEqual(recommendPlan({ ...own, domains, branding: false, attributionAccepted: false }).plan, 'free');
    assert.notEqual(recommendPlan({ ...own, domains, branding: true, attributionAccepted: true }).plan, 'free');
  }
});

test('clients, reseller rights and >10 override Free even with attribution', () => {
  for (const patch of [{ websiteType: 'clients' }, { resellerRights: true }, { domains: 11 }]) {
    for (const branding of [true, false]) {
      const decision = recommendPlan({ ...own, attributionAccepted: true, branding, ...patch });
      assert.deepEqual(decision, { plan: 'custom', reason: 'agreement', href: '#ebPricing' });
    }
  }
});

test('domain count rejects empty, zero, negative, fractional and unsafe values', () => {
  for (const domains of ['', ' ', null, undefined, 0, -1, 1.1, '1.5', '1,5', NaN, Infinity, true, [], '3cats', '0x10', '1e2', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(recommendPlan({ ...own, domains }).plan, null, String(domains));
  }
  assert.equal(recommendPlan({ ...own, domains: ' 3 ' }).plan, 'professional');
  assert.equal(recommendPlan({ ...own, domains: '4.0' }).plan, 'business');
});

test('invalid or incomplete choices never silently become a tariff', () => {
  assert.equal(recommendPlan().plan, null);
  for (const patch of [{ websiteType: '' }, { websiteType: '<img>' }, { branding: '' }, { branding: 'false' }, { branding: undefined }, { attributionAccepted: 'true' }, { attributionAccepted: undefined }, { resellerRights: 'false' }]) {
    assert.equal(recommendPlan({ ...own, ...patch }).plan, null);
  }
});

test('numeric parser distinguishes missing, invalid and an explicit zero', () => {
  for (const value of ['', ' ', null, undefined]) assert.deepEqual(parseNonNegativeNumber(value), { status: 'missing', value: null });
  for (const value of [0, '0', '0.00', '0,00']) assert.deepEqual(parseNonNegativeNumber(value), { status: 'valid', value: 0 });
  for (const value of [-1, '-1', NaN, Infinity, {}, false, [], '0x10', '10 EUR', '1e3', '1,000.00']) assert.equal(parseNonNegativeNumber(value).status, 'invalid');
  assert.equal(parseNonNegativeNumber(' 1,25 ').value, 1.25);
  assert.equal(parseNonNegativeNumber('.5').value, 0.5);
  assert.equal(parseNonNegativeNumber(',5').value, 0.5);
});

test('12-month calculation independently matches known hours, maintenance and regular EUR price', () => {
  assert.deepEqual(calculateCostComparison(cost), {
    status: 'valid', currency: 'EUR', developmentMinor: 100000,
    maintenanceAnnualMinor: 240000, ownAnnualMinor: 340000, licenseAnnualMinor: 94800
  });
});

test('all fixed markets use regular prices for both plans, not EUR offer or conversion', () => {
  const expected = { EUR: [94800, 238800], GBP: [94800, 238800], CHF: [94800, 238800], USD: [106800, 262800], CAD: [142800, 358800] };
  for (const [currency, [professional, business]] of Object.entries(expected)) {
    assert.equal(calculateCostComparison({ ...cost, currency }).licenseAnnualMinor, professional);
    assert.equal(calculateCostComparison({ ...cost, currency, plan: 'business' }).licenseAnnualMinor, business);
  }
});

test('no invented cost defaults; every missing field prevents a number', () => {
  assert.deepEqual(calculateCostComparison(), { status: 'missing' });
  for (const field of ['developmentHours', 'hourlyRate', 'maintenanceHours']) {
    for (const value of ['', null, undefined, ' ']) assert.deepEqual(calculateCostComparison({ ...cost, [field]: value }), { status: 'missing' });
  }
});

test('real zero hours or rate are valid, including all-zero inputs', () => {
  assert.equal(calculateCostComparison({ ...cost, developmentHours: 0 }).ownAnnualMinor, 240000);
  assert.equal(calculateCostComparison({ ...cost, maintenanceHours: 0 }).ownAnnualMinor, 100000);
  assert.equal(calculateCostComparison({ ...cost, hourlyRate: 0 }).ownAnnualMinor, 0);
  const zero = calculateCostComparison({ ...cost, developmentHours: '0', hourlyRate: '0', maintenanceHours: '0' });
  assert.equal(zero.status, 'valid'); assert.equal(zero.ownAnnualMinor, 0); assert.equal(zero.licenseAnnualMinor, 94800);
});

test('Free is zero, individual agreement has no invented licence amount', () => {
  assert.equal(calculateCostComparison({ ...cost, plan: 'free' }).licenseAnnualMinor, 0);
  const custom = calculateCostComparison({ ...cost, plan: 'custom' });
  assert.equal(custom.status, 'valid'); assert.equal(custom.ownAnnualMinor, 340000); assert.equal(custom.licenseAnnualMinor, null);
});

test('invalid prices, plans, negative numbers and overflow cannot produce a comparison', () => {
  for (const patch of [{ currency: 'JPY' }, { currency: '__proto__' }, { plan: 'agency' }, { plan: undefined }, { developmentHours: -1 }, { hourlyRate: Infinity }, { maintenanceHours: 'no' }, { hourlyRate: Number.MAX_VALUE }, { developmentHours: Number.MAX_SAFE_INTEGER, hourlyRate: 1000 }]) {
    assert.deepEqual(calculateCostComparison({ ...cost, ...patch }), { status: 'invalid' });
  }
});

test('decimal hours and comma notation are calculated in minor units', () => {
  const actual = calculateCostComparison({ ...cost, developmentHours: '1,5', hourlyRate: '80,25', maintenanceHours: '0,5' });
  assert.equal(actual.developmentMinor, 12038);
  assert.equal(actual.maintenanceAnnualMinor, 48150);
  assert.equal(actual.ownAnnualMinor, 60188);
});

test('mount is harmless in Node and on pages without its target', () => {
  assert.equal(mountB2BDecision(), null);
  assert.equal(mountB2BDecision({ getElementById: () => null }), null);
});
