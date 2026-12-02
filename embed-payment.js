(function () {
  'use strict';
  var en = document.documentElement.lang === 'en', interval = 'yr';
  var offer = document.getElementById('gk-seasonal-offer');
  if (!offer) return;
  function render() {
    var o=window.__gkOffer||null,active=!!o;
    offer.hidden=!active;
    if (active) {
      document.getElementById('ebOfferTitle').textContent=o.title;
      document.getElementById('ebOfferTerms').textContent=o.wise;
    }
    document.querySelectorAll('[data-ebbill]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.ebbill===interval));});
    document.querySelectorAll('[data-price-mo]').forEach(function(el){el.textContent=el.getAttribute('data-price-'+interval);});
    document.querySelectorAll('[data-period]').forEach(function(el){el.textContent=interval==='yr'?(en?'One payment for 12 months':'Einmalig für 12 Monate'):(en?'Per month · manually recurring payment':'Pro Monat · selbst wiederkehrend zahlen');});
    document.querySelectorAll('[data-wise]').forEach(function(a){
      a.textContent=a.getAttribute('data-label-'+interval);
      // Während einer Aktion gilt für Professional nur der Aktionspreis.
      // .eb-cta setzt display:flex und übergeht das hidden-Attribut.
      a.style.display=a.dataset.wise==='professional'&&!!active?'none':'';
      a.disabled=a.dataset.wise==='offer'&&!active;
    });
  }
  document.querySelectorAll('[data-ebbill]').forEach(function(b){b.addEventListener('click',function(){interval=b.dataset.ebbill;render();});});
  // Recheck expiry even when a page has been left open or restored from browser history.
  if(!(window.GK_BILLING||{}).whitelabelWiseEnabled){var section=document.getElementById('ebWise');if(section)section.hidden=true;}
  window.addEventListener('pageshow',render);document.addEventListener('gk:offer',render);
  render();
})();
