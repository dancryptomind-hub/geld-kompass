'use strict';
const assert = require('node:assert/strict');
const {calculate} = require('../rechner/property-finance-model.js');
const x = {price:280000,equity:70000,buyCosts:30000,annualRate:3.6,initialRepayment:2.4,years:10,
  rent:1650,rentStart:3,ownerCosts:180,propertyTax:40,rentTax:60,stressRate:1,stressDelay:3};
const a = calculate(x);
assert.equal(a.acquisition,310000); assert.equal(a.loan,240000);
assert.deepEqual(a.base.entry[0],{m:1,rent:0,payment:1200,interest:720,principal:480,balance:239520,net:-1420});
assert.equal(a.base.entry[1].net,-1420);
assert.equal(a.base.firstRented.net,170);
assert.equal(a.base.firstYear,-1140);
assert.equal(a.stress.entry[0].payment,1400);
assert.equal(a.stress.firstRented.m,6);
assert.equal(a.stress.firstRented.net,-30);
assert.equal(a.stress.firstYear,-8310);
assert.ok(a.base.remaining > 0 && a.base.remaining < 240000);
for (const s of [a.base,a.stress]) {
  const cents = n => Math.round(n*100);
  const totalPrincipal = s.entry.reduce((v,r) => v+cents(r.principal),0);
  assert.equal(totalPrincipal+cents(s.remaining),cents(a.loan));
  assert.ok(s.entry.every(r => cents(r.payment)===cents(r.interest)+cents(r.principal)));
}
const noRent = calculate({...x,rentStart:0});
assert.equal(noRent.base.firstRented,null); assert.equal(noRent.base.firstYear,-17040);
assert.equal(noRent.stress.firstRented,null);
const delayed = calculate({...x,rentStart:13,years:1});
assert.equal(delayed.base.firstRented,null); assert.equal(delayed.base.firstYear,-17040);
const cash = calculate({...x,equity:350000,rentStart:1});
assert.equal(cash.loan,0); assert.equal(cash.usedEquity,310000);
assert.equal(cash.base.payoffMonth,0); assert.equal(cash.base.firstRented.net,1370);
const zero = calculate({...x,annualRate:0,initialRepayment:100,years:2});
assert.equal(zero.base.payoffMonth,12); assert.equal(zero.base.remaining,0);
assert.equal(zero.base.entry[12].payment,0); assert.equal(zero.base.totalInterest,0);
const end = calculate({...x,price:12001,equity:0,buyCosts:0,annualRate:0,initialRepayment:100,years:2});
assert.equal(end.base.entry[end.base.payoffMonth-1].payment,0.04);
assert.equal(end.base.entry[end.base.payoffMonth].payment,0);
const io = calculate({...x,initialRepayment:0});
assert.equal(io.base.remaining,io.loan); assert.equal(io.base.entry[0].principal,0);
assert.throws(() => calculate({...x,rentStart:1.5}), /rentStart/);
assert.throws(() => calculate({...x,annualRate:Infinity}), /annualRate/);
assert.throws(() => calculate({...x,price:-1}), /price/);
assert.throws(() => calculate({...x,rentTax:-1}), /rentTax/);
const dan = calculate({...x,price:250000,buyCosts:25000,equity:75000,annualRate:4,
  initialRepayment:2,rent:1300,rentStart:3,ownerCosts:200,propertyTax:0,rentTax:100});
assert.equal(dan.loan,200000);
assert.deepEqual(dan.base.entry[0],{m:1,rent:0,payment:1000,interest:666.67,principal:333.33,balance:199666.67,net:-1200});
assert.equal(dan.base.firstRented.net,0);
assert.equal(dan.stress.firstRented.m,6); assert.equal(dan.stress.firstRented.net,-166.67);
// Payoff is independent of the 10-year projection; years/months from origin.
assert.equal(dan.base.entry.length,120);
assert.equal(dan.base.payoffStatus,'paid'); assert.equal(dan.base.payoffMonth,331);
assert.equal(dan.base.remaining,150916.73);
assert.equal(dan.stress.payoffStatus,'paid'); assert.equal(dan.stress.payoffMonth,302);
assert.equal(io.base.payoffStatus,'no-amortization'); assert.equal(io.base.payoffMonth,null);
assert.equal(cash.base.payoffStatus,'no-debt');
const beyond = calculate({...x,annualRate:0,initialRepayment:0.1});
assert.equal(beyond.base.payoffStatus,'not-reached'); assert.equal(beyond.base.payoffMonth,null);
assert.equal(beyond.base.entry.length,120);
console.log('Property finance: cash flow, stress, rent timing, tax, payoff, rounding and validation OK');
