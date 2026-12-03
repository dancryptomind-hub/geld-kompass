/* Zeigt in der Kopfzeile jeder Seite sofort, ob man angemeldet ist (liest nur die gespeicherte Sitzung, kein Netzwerk). */
(function () {
  var p = location.pathname;
  if (/^\/(app|konto)(\/|$)/.test(p)) return;
  var mail = '';
  try {
    var s = JSON.parse(localStorage.getItem('gk.account.v1') || 'null'), u = s && (s.currentSession || s), exp = u && u.expires_at;
    if (u && u.user && u.user.email && !u.user.is_anonymous && u.user.email_confirmed_at && (!exp || exp * 1000 > Date.now() - 7 * 864e5)) mail = u.user.email;
  } catch (e) {}
  function run() {
  var nav = document.querySelector('header.top nav');
  if (!nav || nav.querySelector('.gk-acct')) return;
  var en = document.documentElement.lang === 'en' || p.indexOf('/en/') === 0;
  var lang = en ? 'en' : 'de', a = document.createElement('a');
  a.className = 'gk-acct';
  a.href = '/konto/?lang=' + lang;
  if (mail) {
    var at = mail.indexOf('@'), short = mail.length > 22 ? mail.slice(0, 1) + '…' + mail.slice(at) : mail;
    a.innerHTML = '<i aria-hidden="true"></i><span><b>' + (en ? 'Signed in' : 'Angemeldet') + '</b><small></small></span>';
    a.querySelector('small').textContent = short;
    a.title = (en ? 'Your account: ' : 'Dein Konto: ') + mail;
    a.classList.add('in');
  } else {
    a.textContent = en ? 'Sign in' : 'Anmelden';
  }
  var css = document.createElement('style');
  css.textContent = '.gk-acct,.gk-acct:visited{display:inline-flex;align-items:center;gap:8px;text-decoration:none;font:600 14px/1.15 Figtree,system-ui,sans-serif;color:var(--gk-muted,var(--muted,#a9b0bd));padding:9px 10px;border-radius:10px;margin-left:auto;margin-right:2px;white-space:nowrap}.gk-acct:hover{color:var(--gk-gold,var(--gold,#e3b55a));background:rgba(227,181,90,.08)}.gk-acct.in,.gk-acct.in:visited{color:var(--gk-ink,var(--ink,#eef1f6))}.gk-acct.in{padding:5px 12px;border:1px solid rgba(46,204,113,.55);border-radius:999px;background:rgba(46,204,113,.12)}.gk-acct i{width:9px;height:9px;border-radius:50%;background:#2ecc71;box-shadow:0 0 0 3px rgba(46,204,113,.25)}.gk-acct span{display:flex;flex-direction:column;line-height:1.15;text-align:left}.gk-acct b{font-size:12px}.gk-acct small{font-size:11px;opacity:.85;font-weight:500}@media (max-width:560px){.gk-acct{font-size:12px}.gk-acct.in small{display:none}.gk-acct.in{padding:5px 9px}.gk-acct{margin-right:0}}';
  document.head.appendChild(css);
  // In der Logo-Zeile vor dem Menü: auf schmalen Handys rutscht das Menü in eine eigene Zeile, der Status bleibt oben sichtbar.
  nav.parentNode.insertBefore(a, nav);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
