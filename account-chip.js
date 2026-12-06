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
  css.textContent =
    '.gk-acct,.gk-acct:visited{display:inline-flex;align-items:center;gap:8px;text-decoration:none;font:600 14px/1 Figtree,system-ui,sans-serif;color:var(--gk-muted,var(--muted,#a9b2c6));padding:9px 10px;border-radius:10px;margin-left:auto;margin-right:0;white-space:nowrap;box-sizing:border-box;transition:color .15s,background .15s,border-color .15s}' +
    '.gk-acct:hover{color:var(--gk-gold,var(--gold,#e3b55a));background:rgba(227,181,90,.08)}' +
    '.gk-acct.in,.gk-acct.in:visited{height:34px;padding:0 11px;border:1px solid rgba(91,199,160,.42);border-radius:10px;background:rgba(91,199,160,.1);color:var(--gk-ink,var(--ink,#f4f1ea))}' +
    '.gk-acct.in:hover{border-color:rgba(227,181,90,.65);background:rgba(227,181,90,.12);color:var(--gk-ink,var(--ink,#f4f1ea))}' +
    '.gk-acct i{width:7px;height:7px;flex:none;border-radius:50%;background:#5bc7a0;box-shadow:0 0 0 3px rgba(91,199,160,.22)}' +
    '.gk-acct span{display:flex;flex-direction:column;justify-content:center;gap:1px;line-height:1;text-align:left;margin:0;padding:0}' +
    '.gk-acct b{display:block;font-size:11.5px;line-height:1.1;font-weight:700;margin:0;padding:0;color:var(--gk-ink,var(--ink,#f4f1ea))}' +
    '.gk-acct small{display:block;font-size:10px;line-height:1.1;font-weight:500;opacity:.8;margin:0!important;padding:0!important;text-align:left!important;color:var(--gk-muted,var(--muted,#a9b2c6))!important}' +
    '@media (max-width:640px){.gk-acct{font-size:12.5px;padding:7px 8px}.gk-acct.in,.gk-acct.in:visited{height:30px;padding:0 9px;gap:6px}}' +
    '@media (max-width:560px){.gk-acct.in small{display:none!important}.gk-acct.in,.gk-acct.in:visited{height:28px;padding:0 9px}}';
  document.head.appendChild(css);
  // In der Logo-Zeile vor dem Menü: auf schmalen Handys rutscht das Menü in eine eigene Zeile, der Status bleibt oben sichtbar.
  nav.parentNode.insertBefore(a, nav);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
