// Monthly fixed-rate annuity model. Money is calculated in integer cents.
(function (root) {
  'use strict';
  const MAX_MONEY = 1000000000;
  const PAYOFF_LIMIT_MONTHS = 1200;
  const keys = ['price','equity','buyCosts','annualRate','initialRepayment','years',
    'rent','rentStart','ownerCosts','propertyTax','rentTax','stressRate','stressDelay'];
  function check(x) {
    const bad = keys.filter(k => !Number.isFinite(x[k]) || x[k] < 0);
    if (x.price <= 0) bad.push('price');
    for (const k of ['price','equity','buyCosts','rent','ownerCosts','propertyTax','rentTax'])
      if (x[k] > MAX_MONEY) bad.push(k);
    for (const k of ['annualRate','initialRepayment','stressRate'])
      if (x[k] > 100) bad.push(k);
    if (!Number.isInteger(x.years) || x.years < 1 || x.years > 40) bad.push('years');
    for (const k of ['rentStart','stressDelay'])
      if (!Number.isInteger(x[k]) || x[k] > 480) bad.push(k);
    if (bad.length) throw new RangeError([...new Set(bad)].join(','));
  }
  const c = x => Math.round(x * 100);
  function scenario(x, loan, rate, start) {
    let balance = loan;
    const monthlyRate = rate / 1200;
    // Initial repayment is the nominal annual percentage of original principal.
    // Never round the scheduled payment below the first month's interest.
    const contractPayment = Math.max(Math.round(loan * monthlyRate),
      Math.round(loan * ((rate + x.initialRepayment) / 1200)));
    const entry = [];
    let firstYear = 0, totalInterest = 0;
    let payoffMonth = loan === 0 ? 0 : null;
    const canRepay = contractPayment > Math.round(loan * monthlyRate);
    const projectionMonths = x.years * 12;
    for (let m = 1; m <= projectionMonths || (canRepay && payoffMonth === null && m <= PAYOFF_LIMIT_MONTHS); ++m) {
      const interest = Math.round(balance * monthlyRate);
      const payment = Math.min(contractPayment, balance + interest);
      const principal = payment - interest;
      balance -= principal;
      if (balance === 0 && payoffMonth === null) payoffMonth = m;
      if (m > projectionMonths) continue;
      const rent = start > 0 && m >= start ? c(x.rent) : 0;
      const costs = c(x.ownerCosts) + c(x.propertyTax);
      const rentTax = rent > 0 ? c(x.rentTax) : 0;
      const net = rent - payment - costs - rentTax;
      if (m <= 12) firstYear += net;
      totalInterest += interest;
      entry.push({m, rent:rent/100, payment:payment/100, interest:interest/100,
        principal:principal/100, balance:balance/100, net:net/100});
    }
    const last = entry[entry.length - 1];
    const payoffStatus = !loan ? 'no-debt' : !canRepay ? 'no-amortization' : payoffMonth === null ? 'not-reached' : 'paid';
    return {entry, payoffMonth, payoffStatus, scheduledPayment:Math.min(contractPayment,loan+Math.round(loan*monthlyRate))/100,
      remaining:last.balance, totalInterest:totalInterest/100, firstYear:firstYear/100,
      firstRented: x.rent > 0 && start > 0 ? entry[start-1] ?? null : null};
  }
  function calculate(x) {
    check(x);
    const acquisition = c(x.price) + c(x.buyCosts);
    const usedEquity = Math.min(acquisition,c(x.equity));
    const loan = acquisition - usedEquity;
    const base = scenario(x,loan,x.annualRate,x.rentStart);
    const stress = scenario(x,loan,x.annualRate+x.stressRate,x.rentStart > 0 ? x.rentStart+x.stressDelay : 0);
    return {acquisition:acquisition/100, usedEquity:usedEquity/100, loan:loan/100, base, stress};
  }
  const api = {calculate, keys, PAYOFF_LIMIT_MONTHS};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GKPropertyFinance = api;
})(typeof globalThis === 'object' ? globalThis : this);
