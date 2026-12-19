(function () {
  'use strict';
  const G=window.GKR, {calculate, keys}=window.GKPropertyFinance;
  const $=id=>document.getElementById(id);
  const en=G.EN;
  const payoffLimitYears=window.GKPropertyFinance.PAYOFF_LIMIT_MONTHS/12;
  function payoffText(s) {
    if(s.payoffStatus==='no-debt') return en?'No mortgage':'Kein Darlehen';
    if(s.payoffStatus==='no-amortization') return en?'No principal repayment':'Keine Tilgung';
    if(s.payoffStatus==='not-reached') return en?'Not repaid within '+payoffLimitYears+' years':'Nicht innerhalb von '+payoffLimitYears+' Jahren getilgt';
    const y=Math.floor(s.payoffMonth/12),m=s.payoffMonth%12;
    return en?y+(y===1?' year, ':' years, ')+m+(m===1?' month':' months'):y+(y===1?' Jahr, ':' Jahre, ')+m+(m===1?' Monat':' Monate');
  }
  function num(k) {
    const v=$(k).value.trim();
    // Ungrouped entries: either comma or dot for a decimal, no partial reads.
    return /^\d+(?:[.,]\d{1,2})?$/.test(v) ? Number(v.replace(',','.')) : NaN;
  }
  function cash(id, value, fmt, color=false) {
    const e=$(id);
    e.textContent=value === null ? '–' : fmt.format(value);
    e.classList.toggle('pos', color && value > 0);
    e.classList.toggle('neg', color && value < 0);
  }
  function render() {
    let o;
    try { o=calculate(Object.fromEntries(keys.map(k=>[k,num(k)]))); }
    catch (error) {
      $('property-results').hidden=true;
      for (const k of keys) $(k).removeAttribute('aria-invalid');
      for (const k of error.message.split(',')) if (keys.includes(k)) $(k).setAttribute('aria-invalid','true');
      $('property-error').hidden=false;
      return;
    }
    for (const k of keys) $(k).removeAttribute('aria-invalid');
    $('property-error').hidden=true;
    $('property-results').hidden=false;
    const currency=$('gkCur').value;
    const fmt=new Intl.NumberFormat(en?'en-GB':'de-DE',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2});
    const b=o.base, s=o.stress, one=b.entry[0];
    $('payoff-base').textContent=payoffText(b);
    $('payoff-stress').textContent=payoffText(s);
    for (const [id,val,color] of [
      ['capital',o.acquisition],['equity-used',o.usedEquity],['loan',o.loan],
      ['payment',one.payment],['interest',one.interest],['principal',one.principal],
      ['cash1',one.net,true],['remaining',b.remaining],['year1',b.firstYear,true],
      ['interest-total',b.totalInterest],['cash-rented',b.firstRented?.net ?? null,true],
      ['stress-payment',s.scheduledPayment],['stress-rented',s.firstRented?.net ?? null,true],
      ['stress-year1',s.firstYear,true],['stress-remaining',s.remaining]
    ]) cash(id,val,fmt,color);
    $('rent-month').textContent=b.firstRented ? String(b.firstRented.m) : '–';
    $('stress-month').textContent=s.firstRented ? String(s.firstRented.m) : '–';
    const selected=[1,12,b.entry.length];
    for (const row of [b.firstRented,s.firstRented]) if (row) selected.push(row.m,Math.max(1,row.m-1));
    if (b.payoffMonth && b.payoffMonth <= b.entry.length) selected.push(b.payoffMonth);
    if (s.payoffMonth && s.payoffMonth <= s.entry.length) selected.push(s.payoffMonth);
    const rows=[...new Set(selected)].sort((a,b)=>a-b).map(m=>{
      const line = b.entry[m-1], stress = s.entry[m-1], tr=document.createElement('tr');
      [m,line.rent,line.payment,line.interest,line.principal,line.balance,line.net,stress.net]
        .forEach((value,i)=>{
          const cell=document.createElement(i===0?'th':'td');
          if (i===0) cell.scope='row';
          cell.textContent=i===0?String(value):fmt.format(value);
          tr.append(cell);
        });
      return tr;
    });
    $('property-rows').replaceChildren(...rows);
  }
  G.bind(keys,render);
})();
