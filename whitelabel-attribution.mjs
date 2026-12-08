// Coarse, cookie-free attribution for the two White-Label offer pages.
// Keep these enumerations small: no visitor IDs, raw URLs or arbitrary campaign values.
const CAMPAIGNS = Object.freeze({
  uk_white_label_outreach: 'email',
  de_white_label_outreach: 'email',
  youtube_white_label: 'social',
  instagram_white_label: 'social',
});
const MEDIA = Object.freeze({
  email: 'email',
  social: 'organic_social',
  search: 'organic_search',
  referral: 'referral',
  internal: 'internal',
  unclassified: 'unclassified',
});
const SOCIAL = ['youtube.com','youtu.be','instagram.com','facebook.com','tiktok.com','linkedin.com','pinterest.com','reddit.com','x.com','twitter.com'];
const SEARCH = ['google.com','google.co.uk','google.de','google.at','google.ch','google.ca','google.com.au','bing.com','duckduckgo.com','search.yahoo.com','ecosia.org','brave.com'];
const has = (set, key) => typeof key === 'string' && Object.hasOwn(set, key);
const inDomain = (host, domain) => host === domain || host.endsWith('.'+domain);

/** Use locally from the landing page. The resulting object never includes URLs. */
export function whiteLabelLandingSignal(pathname, search, referrer, optedOut = false) {
  if(optedOut || !['/en/embed/','/en/embed','/einbinden/','/einbinden'].includes(pathname)) return null;
  const tags = new URLSearchParams(search).getAll('gk_campaign');
  if(tags.length === 1 && has(CAMPAIGNS,tags[0])) {
    return {source:CAMPAIGNS[tags[0]],campaign:tags[0]};
  }
  if(!referrer) return {source:'unclassified'};
  try {
    const url = new URL(referrer);
    if(!['http:','https:'].includes(url.protocol)) return {source:'unclassified'};
    const host = url.hostname;
    if(inDomain(host,'geld-kompass.com')) return {source:'internal'};
    if(SOCIAL.some(d=>inDomain(host,d))) return {source:'social'};
    if(SEARCH.some(d=>inDomain(host,d))) return {source:'search'};
    return {source:'referral'};
  } catch {
    return {source:'unclassified'};
  }
}

/** Revalidate untrusted request data on the server. Never use for fulfillment. */
export function whiteLabelStripeAttribution(signal, lang) {
  if(!signal || typeof signal !== 'object' || Array.isArray(signal)) return {};
  // Campaign mapping is authoritative; 'email' requires an explicitly approved tag.
  const campaign = has(CAMPAIGNS,signal.campaign) ? signal.campaign : '';
  const source = campaign ? CAMPAIGNS[campaign] :
    (signal.source !== 'email' && has(MEDIA,signal.source) ? signal.source : 'unclassified');
  return {
    gk_wl_landing:lang === 'en' ? 'embed_en' : 'embed_de',
    gk_wl_source:source,
    gk_wl_medium:MEDIA[source],
    ...(campaign ? {gk_wl_campaign:campaign} : {}),
  };
}
