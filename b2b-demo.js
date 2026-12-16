/* Guided tour of the existing embed controls. No separate preview or persistence. */
(function () {
  'use strict';

  function init() {
    var mount = document.getElementById('b2bDemo');
    if (!mount || mount.dataset.b2bDemoReady) return;
    var ids = ['ebCalc', 'ebLang', 'ebCur', 'ebTheme'];
    var fields = ids.map(function (id) { return document.getElementById(id); });
    var frame = document.getElementById('ebFrame');
    var code = document.getElementById('ebCode');
    var copy = document.getElementById('ebCopy');
    var box = document.getElementById('ebPrevBox');
    var modes = Array.prototype.slice.call(document.querySelectorAll('[data-ebmode]'));
    if (fields.some(function (el) { return !el; }) || !frame || !code || !copy || !box ||
        !modes.some(function (el) { return el.dataset.ebmode === 'std'; }) ||
        !modes.some(function (el) { return el.dataset.ebmode === 'wl'; })) return;
    mount.dataset.b2bDemoReady = 'true';
    var en = /^en\b/i.test(document.documentElement.lang);
    var t = en ? {
      title: 'Guided demonstration',
      intro: 'Try a real calculator, choose its language and currency, compare the design example and find the right licence. You control each step.',
      start: 'Start guided demonstration', restart: 'Start again', end: 'End and restore my settings',
      prev: 'Back', next: 'Next', progress: 'Demonstration progress', step: 'Step', of: 'of',
      ended: 'Demonstration ended. Your previous selections and preview style have been restored.',
      decision: 'Find the right licence', pricing: 'View plans and prices',
      preview: 'Use the live preview', language: 'Choose language', currency: 'Choose currency',
      light: 'Try light design', dark: 'Try dark design', example: 'Show branding example', standard: 'Show standard embed',
      copy: 'Copy the existing embed code', inspect: 'View embed code',
      steps: [
        ['Try the emergency fund calculator', 'The emergency fund calculator is selected in the existing live preview. Enter your expenses, current savings and monthly savings there, then compare the result. You can use the calculator throughout this demonstration.'],
        ['Choose language and currency', 'Use the language and currency selectors below. Each change updates the same live calculator and its embed code. Try the combination your visitors need.'],
        ['Compare the design example', 'Try light or dark colours and show the branding example around the same calculator. The sample brand is a design example only: it grants no branding or usage rights. The embed code remains the free standard version with attribution; paid white-label branding requires a separate domain licence.'],
        ['Embed and choose your licence', 'Copy the existing standard embed code for free use with attribution. For your own branding on up to 3 own company domains, choose Professional; for up to 10, Business. Client websites require an Agency & Reseller agreement. The sample brand grants no rights. Use the decision guide and current plans to choose your licence.']
      ]
    } : {
      title: 'Geführte Vorführung',
      intro: 'Probiere einen echten Rechner aus, wähle Sprache und Währung, vergleiche das Gestaltungsbeispiel und finde die passende Lizenz. Du bestimmst jeden Schritt.',
      start: 'Geführte Vorführung starten', restart: 'Erneut starten', end: 'Beenden und meine Auswahl wiederherstellen',
      prev: 'Zurück', next: 'Weiter', progress: 'Fortschritt der Vorführung', step: 'Schritt', of: 'von',
      ended: 'Vorführung beendet. Deine vorherige Auswahl und Vorschau-Ansicht sind wiederhergestellt.',
      decision: 'Passende Lizenz finden', pricing: 'Tarife und Preise ansehen',
      preview: 'Live-Vorschau bedienen', language: 'Sprache auswählen', currency: 'Währung auswählen',
      light: 'Helle Farben ausprobieren', dark: 'Dunkle Farben ausprobieren', example: 'Markenbeispiel zeigen', standard: 'Standard-Einbettung zeigen',
      copy: 'Vorhandenen Einbettungscode kopieren', inspect: 'Einbettungscode ansehen',
      steps: [
        ['Notgroschen-Rechner ausprobieren', 'In der bestehenden Live-Vorschau ist der Notgroschen-Rechner ausgewählt. Gib dort deine Ausgaben, vorhandene Rücklagen und monatliche Sparrate ein und vergleiche das Ergebnis. Du kannst den Rechner während der gesamten Vorführung bedienen.'],
        ['Sprache und Währung wählen', 'Nutze die Auswahlfelder für Sprache und Währung weiter unten. Jede Änderung aktualisiert denselben echten Rechner und seinen Einbettungscode. Probiere die Kombination aus, die deine Besucher brauchen.'],
        ['Gestaltungsbeispiel vergleichen', 'Probiere helle oder dunkle Farben und zeige das Markenbeispiel um denselben Rechner. Die Beispielmarke zeigt nur die Gestaltung und verleiht keine Marken- oder Nutzungsrechte. Der Einbettungscode bleibt die kostenlose Standardversion mit Anbieterhinweis; eigenes White-Label-Branding erfordert eine gesonderte Domainlizenz.'],
        ['Einbetten und passende Lizenz wählen', 'Kopiere den vorhandenen Standard-Einbettungscode für die kostenlose Nutzung mit Anbieterhinweis. Für eigenes Branding auf bis zu 3 eigenen Unternehmensdomains passt Professional, auf bis zu 10 Business. Kundenwebsites benötigen eine Agency-&-Reseller-Vereinbarung. Die Beispielmarke verleiht keine Rechte. Entscheidungshilfe und aktuelle Tarife führen dich zur passenden Lizenz.']
      ]
    };
    var active = false;
    var step = 0;
    var saved = null;

    function el(tag, cls, text) {
      var node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    }
    function button(text, action, parent) {
      var node = el('button', 'b2b-btn', text);
      node.type = 'button';
      node.addEventListener('click', action);
      parent.appendChild(node);
      return node;
    }
    function link(text, target, parent) {
      var node = el('a', 'b2b-btn', text);
      node.href = target;
      parent.appendChild(node);
    }
    function setValue(field, value) {
      if (field.value === value) return;
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function setMode(mode) {
      var target = modes.find(function (node) { return node.dataset.ebmode === mode; });
      if (target) target.click();
    }
    function notify(action) {
      mount.dispatchEvent(new CustomEvent('b2b:demo-step', {
        bubbles: true,
        detail: {
          action: action, active: active, step: active ? step + 1 : 0, total: 4,
          language: fields[1].value, currency: fields[2].value,
          calculator: fields[0].value, theme: fields[3].value,
          wlMode: box.classList.contains('wl')
        }
      }));
    }

    var panel = el('div', 'b2b-panel b2b-demo');
    var heading = el('h2', 'b2b-title', t.title);
    heading.id = 'b2bDemoTitle';
    panel.setAttribute('aria-labelledby', heading.id);
    panel.appendChild(heading);
    panel.appendChild(el('p', 'b2b-intro', t.intro));
    var controls = el('div', 'b2b-actions');
    var start = button(t.start, function () {
      saved = {
        values: fields.map(function (field) { return field.value; }),
        wlMode: box.classList.contains('wl')
      };
      active = true;
      step = 0;
      setValue(fields[0], '1');
      setMode('std');
      render('start');
      next.focus({ preventScroll: true });
    }, controls);
    var end = button(t.end, function () {
      if (!active || !saved) return;
      // Assign all saved values before notifying the existing code generator.
      fields.forEach(function (field, index) { field.value = saved.values[index]; });
      fields.forEach(function (field) { field.dispatchEvent(new Event('change', { bubbles: true })); });
      setMode(saved.wlMode ? 'wl' : 'std');
      saved = null;
      active = false;
      render('end');
      start.textContent = t.restart;
      status.textContent = t.ended;
      start.focus({ preventScroll: true });
    }, controls);
    panel.appendChild(controls);
    var list = el('ol', 'b2b-steps');
    list.setAttribute('aria-label', t.progress);
    var markers = t.steps.map(function (entry) {
      var item = el('li', 'b2b-step', entry[0]);
      list.appendChild(item);
      return item;
    });
    panel.appendChild(list);
    var content = el('div', 'b2b-demo-content');
    var title = el('h3', 'b2b-step-title');
    var description = el('p', 'b2b-description');
    var actions = el('div', 'b2b-actions');
    content.appendChild(title);
    content.appendChild(description);
    content.appendChild(actions);
    panel.appendChild(content);
    var nav = el('div', 'b2b-actions');
    var back = button(t.prev, function () { move(-1); }, nav);
    var next = button(t.next, function () { move(1); }, nav);
    panel.appendChild(nav);
    var status = el('p', 'b2b-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    panel.appendChild(status);
    mount.appendChild(panel);

    function move(delta) {
      if (!active || step + delta < 0 || step + delta > 3) return;
      step += delta;
      render('step');
      // Avoid leaving keyboard focus on a button that has just become disabled.
      if (next.disabled) back.focus({ preventScroll: true });
      else if (back.disabled) next.focus({ preventScroll: true });
    }
    function render(action) {
      start.hidden = active;
      end.hidden = !active;
      list.hidden = !active;
      content.hidden = !active;
      nav.hidden = !active;
      back.disabled = !active || step === 0;
      next.disabled = !active || step === 3;
      markers.forEach(function (marker, index) {
        if (active && index === step) marker.setAttribute('aria-current', 'step');
        else marker.removeAttribute('aria-current');
      });
      actions.replaceChildren();
      if (active) {
        title.textContent = t.steps[step][0];
        description.textContent = t.steps[step][1];
        if (step === 0) link(t.preview, '#ebFrame', actions);
        if (step === 1) {
          link(t.language, '#ebLang', actions);
          link(t.currency, '#ebCur', actions);
        }
        if (step === 2) {
          button(t.light, function () { setValue(fields[3], 'light'); notify('design'); }, actions);
          button(t.dark, function () { setValue(fields[3], 'dark'); notify('design'); }, actions);
          button(t.example, function () { setMode('wl'); notify('example'); }, actions);
          button(t.standard, function () { setMode('std'); notify('standard'); }, actions);
          link(t.preview, '#ebPrevBox', actions);
        }
        if (step === 3) {
          link(t.inspect, '#ebCode', actions);
          // Delegate to the real copy button: do not claim success before it succeeds.
          button(t.copy, function () { copy.click(); copy.focus({ preventScroll: true }); notify('copy'); }, actions);
          link(t.decision, '#b2bDecision', actions);
          link(t.pricing, '#ebPricing', actions);
        }
        status.textContent = t.step + ' ' + (step + 1) + ' ' + t.of + ' 4: ' + t.steps[step][0];
      }
      if (action) notify(action);
    }
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
}());
