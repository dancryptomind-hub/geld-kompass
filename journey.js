/* Rücklagen und echte Monatsstände. Reine Rechnungen, ohne Kontozugriff. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.GeldJourney=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function money(v){var n=Number(v);if(!Number.isFinite(n))throw Error('Bitte einen gültigen Betrag eintragen.');return n;}
 function month(v){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(v||''))throw Error('Bitte einen gültigen Monat wählen.');return Number(v.slice(0,4))*12+Number(v.slice(5,7));}
 function goal(g,now){var target=money(g.target),current=money(g.current),end=month(g.due),start=month(now);if(target<=0||current<0)throw Error('Zielbetrag muss positiv sein; die Rücklage darf nicht negativ sein.');var remaining=Math.max(0,target-current),months=Math.max(1,end-start+1);return {remaining:remaining,months:months,monthly:Math.ceil(remaining/months*100)/100,overdue:end<start&&remaining>0,progress:Math.min(1,current/target)};}
 function funding(goals,liquid,surplus,now){var assigned=0,monthly=0;goals.forEach(function(g){assigned+=money(g.current);monthly+=goal(g,now).monthly;});var available=Math.max(0,money(surplus));return {assigned:assigned,monthly:monthly,available:available,overassigned:Math.max(0,assigned-Math.max(0,money(liquid))),shortfall:Math.max(0,monthly-available)};}
 function snapshot(list,t,date){if(t.incomplete)throw Error("Ergänze fehlende Kurse vor dem Monatsstand.");month(t.month);var item={month:t.month,at:date,net:money(t.net),liquid:money(t.liquid),debt:money(t.debt),surplus:money(t.surplus),spend:money(t.spend),freedom:t.spend>0?Math.round(money(t.net)/money(t.spend)*300)/10:0};return list.filter(function(x){return x.month!==item.month;}).concat([item]).sort(function(a,b){return a.month.localeCompare(b.month);});}
 function compare(list){if(list.length<2)return null;var a=list[list.length-2],b=list[list.length-1];return {previous:a.month,current:b.month,net:b.net-a.net,debt:b.debt-a.debt,liquid:b.liquid-a.liquid,surplus:b.surplus-a.surplus};}
 function next(t,hasEntries,checks){if(!hasEntries)return {kind:'start',title:'Dein Anfang: die echten Zahlen.',text:'Trage zuerst dein Einkommen und die regelmäßigen Ausgaben ein. Danach kann dein Kompass dir einen passenden nächsten Schritt zeigen.',go:'bookings',button:'Meine Zahlen erfassen'};if(t.surplus<-.005)return {kind:'gap',title:'Erst die monatliche Lücke schließen.',text:'Dein Plan hat einschließlich eingeplanter Sparraten einen Fehlbetrag. Prüfe notwendige Kosten, Raten und Sparaufträge zusammen. Eine zusätzliche Sparrate schließt diese Lücke nicht.',go:'bookings',button:'Monatsbudget prüfen',amount:-t.surplus};if((t.debts||[]).some(function(d){return Number(d.pay)<=Number(d.bal)*Number(d.rate)/1200;}))return {kind:'debt',title:'Eine Rate trägt noch nicht.',text:'Bei mindestens einer Schuld deckt die angegebene Rate die rechnerischen Monatszinsen nicht. Prüfe den Vertrag und einen tragbaren Rückzahlungsplan.',go:'debts',button:'Schulden prüfen'};if(t.spend>0&&t.liquid<t.spend)return {kind:'reserve',title:'Gib deinem Alltag etwas Halt.',text:'Deine erfassten liquiden Mittel decken weniger als einen Monat der erfassten Ausgaben. Lege eine erreichbare Rücklage fest; bereits für andere Ziele reserviertes Geld braucht eine eigene Aufgabe.',go:'reserveCard',button:'Rücklage planen'};var stage=1;while(stage<=7&&checks[stage])stage++;return {kind:'path',title:stage>7?'Dein Baum braucht weiter Pflege.':'Dein nächster Schritt im Geldbaum.',text:stage>7?'Prüfe im Monatsritual, was sich verändert hat. Deine Rücklagen und dein Plan dürfen mit deinem Leben mitwachsen.':'Wähle im Geldbaum die nächste Stufe und arbeite mit deinen Zahlen weiter. Deine Häkchen sind eine Selbsteinschätzung, kein Nachweis finanzieller Sicherheit.',go:stage>7?'ritualCard':'journeyCard',button:stage>7?'Zum Monatsritual':'Meinen Weg ansehen',stage:Math.min(7,stage)};}
 function empty(){return {checks:{},goals:[],snapshots:[],selected:1};}
 function scope(S){if(!S.companion||typeof S.companion!=='object')S.companion={own:empty(),demo:{}};var c=S.companion;if(!c.own)c.own=empty();if(!c.demo)c.demo={};var p=S.mode==='demo'?(c.demo[S.profile]||(c.demo[S.profile]=empty())):c.own;return p;}
 function validDate(v){
  if(typeof v!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v))return false;
  var d=new Date(v+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
 }
 function optionalDate(v){if(v!=null&&v!==''&&!validDate(v))throw Error('Ungültiges Datum in der Sicherung.');}
 function dateRows(rows,fn){if(rows==null)return;if(!Array.isArray(rows)||rows.length>100000||rows.some(function(r){return !r||typeof r!=='object'||Array.isArray(r);}))throw Error('Ungültige Datums-Liste in der Sicherung.');rows.forEach(fn);}
 function clearLocalCopies(storage){
  var ok=true;
  ['geld-kompass-vor-wiederherstellung','geld-kompass-summary','geld-kompass-fxcalc'].forEach(function(k){try{storage.removeItem(k);}catch(e){ok=false;}});
  return ok;
 }
 function validateBackup(d){
  function safe(x,depth){if(depth>40)throw Error('Sicherung ist zu tief verschachtelt.');if(typeof x==='number'&&!Number.isFinite(x))throw Error('Ungültige Zahl in der Sicherung.');if(x&&typeof x==='object')Object.keys(x).forEach(function(k){if(['__proto__','constructor','prototype'].indexOf(k)>=0)throw Error('Ungültiger Sicherungsinhalt.');safe(x[k],depth+1);});}
  if(!d||d.app!=='geld-kompass'||!d.own||typeof d.own!=='object')throw Error('Diese Datei ist keine Geld-Kompass-Sicherung.');safe(d,0);
  if(d.v!=null&&(!Number.isInteger(d.v)||d.v<1||d.v>6))throw Error('Diese Sicherungsversion wird noch nicht unterstützt.');
  ['calc','notes','ritual'].forEach(function(k){if(d[k]!=null&&(typeof d[k]!=='object'||Array.isArray(d[k])))throw Error('Ungültiger Bereich: '+k);});
  if(d.notes&&Object.values(d.notes).some(function(x){return typeof x!=='string';}))throw Error('Ungültige Kapitelnotiz.');

  ['entries','items','hold','debts'].forEach(function(k){if(d.own[k]==null)d.own[k]=[];if(!Array.isArray(d.own[k])||d.own[k].length>100000||d.own[k].some(function(x){return !x||typeof x!=='object'||Array.isArray(x);}))throw Error('Ungültige Liste: '+k);});
  if(d.own.entries.some(function(e){return typeof e.title!=='string'||!Number.isFinite(e.amount)||e.amount<0||!['income','expense','invest','debt'].includes(e.type)||!['once','daily','weekly','monthly','quarterly','yearly'].includes(e.freq);}))throw Error('Eine Buchung enthält ungültige Werte.');
  d.own.items.forEach(function(x){if(typeof x.name!=='string'||!Number.isFinite(x.value))throw Error('Ein Vermögenswert ist unvollständig.');});
  d.own.debts.forEach(function(x){if(!Number.isFinite(x.bal)||x.bal<0||!Number.isFinite(x.pay)||x.pay<0||!Number.isFinite(x.rate)||x.rate<0)throw Error('Eine Schuld enthält ungültige Beträge.');});
  d.own.hold.forEach(function(x){if(typeof x.s!=='string'||!Number.isFinite(x.qty)||x.qty<0||x.buy!=null&&(!Number.isFinite(x.buy)||x.buy<0)||x.price!=null&&(!Number.isFinite(x.price)||x.price<0))throw Error('Eine Anlage enthält ungültige Werte.');});
  d.own.entries.forEach(function(e){optionalDate(e.date);if(e.end!=null&&e.end!=='')month(e.end);});
  d.own.items.concat(d.own.hold).forEach(function(x){dateRows(x.tx,function(t){optionalDate(t.d);});});
  dateRows(d.own.realized,function(x){optionalDate(x.date);});
  dateRows(d.own.stays,function(x){optionalDate(x.d);});
  if(d.companion){if(!d.companion||typeof d.companion!=='object'||Array.isArray(d.companion)||!Array.isArray(d.companion.goals)||!Array.isArray(d.companion.snapshots)||!d.companion.checks)throw Error('Ziele oder Monatsstände sind unvollständig.');d.companion.goals.forEach(function(g){if(typeof g.name!=='string')throw Error('Ein Ziel hat keinen Namen.');goal(g,'2026-01');});if(new Set(d.companion.snapshots.map(function(x){return x.month;})).size!==d.companion.snapshots.length)throw Error('Ein Monat ist mehrfach gespeichert.');d.companion.snapshots.forEach(function(s){month(s.month);['net','liquid','debt','surplus','spend','freedom'].forEach(function(k){money(s[k]);});});}
  return d;
 }
 return {goal:goal,funding:funding,snapshot:snapshot,compare:compare,next:next,empty:empty,scope:scope,validateBackup:validateBackup,validDate:validDate,clearLocalCopies:clearLocalCopies};
});
