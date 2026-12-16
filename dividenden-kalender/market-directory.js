(function () {
  'use strict';
  const panel = document.getElementById('marketDirectory');
  const en = document.documentElement.dataset.pageLang === 'en';
  const market = document.getElementById('marketIndex');
  const query = document.getElementById('marketQuery');
  const list = document.getElementById('marketResults');
  const status = document.getElementById('marketStatus');
  const more = document.getElementById('marketMore');
  const source = document.getElementById('marketSource');
  const locale = en ? 'en-GB' : 'de-DE';
  const labels = {
    missing: en ? 'No verified list is available here for this market yet.' : 'Für diesen Markt liegt hier noch keine geprüfte Liste vor.',
    error: en ? 'The directory could not be loaded.' : 'Das Verzeichnis konnte nicht geladen werden.',
    unknown: en ? 'No payout data available in this calendar.' : 'In diesem Kalender liegen keine Ausschüttungsdaten vor.',
    currency: en ? 'per share in the last 12 months' : 'je Anteil in den letzten 12 Monaten'
  };
  const money = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', maximumFractionDigits: 4});
  const month = new Intl.DateTimeFormat(locale, {month: 'short', timeZone: 'UTC'});
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const pageSize = 30;
  let limit = pageSize;
  let directory = {};
  let dividends = {};
  let loading = false;
  let failed = false;

  function render() {
    list.replaceChildren();
    more.hidden = true;
    source.hidden = true;
    const snapshot = directory[market.value];
    if (!snapshot) {
      status.textContent = failed ? labels.error : labels.missing;
      return;
    }
    if (typeof snapshot.source === 'string' && snapshot.source.startsWith('https://')) {
      source.href = snapshot.source;
      source.hidden = false;
    }
    const fund = snapshot.fund;
    const disclaimer = fund
      ? (en ? ` · ${fund} ETF holdings used as a proxy for the index.` : ` · ETF-Bestände von ${fund} als Annäherung an den Index.`)
      : '';
    const terms = normalize(query.value.trim()).split(/\s+/);
    const matches = snapshot.rows.filter(row => {
      const text = normalize([row.s, row.n, row.i || '', row.c || ''].join(' '));
      return terms.every(term => text.includes(term));
    });
    const date = snapshot.asOf
      ? (en ? 'Source date ' : 'Datenstand ') + snapshot.asOf
      : (en ? 'Source retrieved ' : 'Quelle abgerufen am ') + snapshot.retrievedOn;
    status.textContent = en
      ? `${matches.length} of ${snapshot.rows.length} listings · ${date}${disclaimer}`
      : `${matches.length} von ${snapshot.rows.length} Einträgen · ${date}${disclaimer}`;
    for (const row of matches.slice(0, limit)) {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      const detail = document.createElement('p');
      name.textContent = row.n;
      const dividend = row.d && Object.hasOwn(dividends, row.d) ? dividends[row.d] : null;
      const payout = dividend
        ? `${money.format(dividend.dv)} ${labels.currency} · ${dividend.m.map(m => month.format(new Date(Date.UTC(2020, m - 1, 1)))).join(', ')}`
        : labels.unknown;
      detail.textContent = [row.s, row.i, row.c, payout].filter(Boolean).join(' · ');
      item.append(name, detail);
      list.append(item);
    }
    more.hidden = matches.length <= limit;
  }

  async function getJSON(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  panel.addEventListener('toggle', async () => {
    if (!panel.open || loading || Object.keys(directory).length) return;
    loading = true;
    status.textContent = en ? 'Loading directory…' : 'Verzeichnis wird geladen…';
    const [markets, payouts] = await Promise.allSettled([
      getJSON('/dividenden-kalender/market-directory.json'),
      getJSON('/data/dividends.json')
    ]);
    failed = markets.status === 'rejected';
    directory = failed ? {} : markets.value;
    if (payouts.status === 'fulfilled') dividends = payouts.value.d;
    for (const option of market.options) {
      const fund = directory[option.value]?.fund;
      if (fund) option.textContent = option.textContent.split(' · ')[0] + ' · ETF ' + fund;
    }
    loading = false;
    render();
  });
  function reset() {
    limit = pageSize;
    if (!loading) render();
  }
  query.addEventListener('input', reset);
  market.addEventListener('change', reset);
  more.addEventListener('click', () => {
    limit += pageSize;
    render();
  });
})();
