// Partner-Bewerbung: Eingaben prüfen, Mails bauen, Partnercode aus dem Namen ableiten. Reine Funktionen (ohne Datenbank), damit sie sich testen lassen.
export const CHANNELS = ["instagram", "tiktok", "youtube", "facebook", "x", "linkedin", "telegram", "whatsapp", "blog", "newsletter", "friends", "clients", "other"] as const;
export type Channel = typeof CHANNELS[number];
export const CHANNEL_LABEL: Record<Channel, { de: string; en: string }> = {
  instagram: { de: "Instagram", en: "Instagram" }, tiktok: { de: "TikTok", en: "TikTok" }, youtube: { de: "YouTube", en: "YouTube" }, facebook: { de: "Facebook", en: "Facebook" },
  x: { de: "X (Twitter)", en: "X (Twitter)" }, linkedin: { de: "LinkedIn", en: "LinkedIn" }, telegram: { de: "Telegram", en: "Telegram" }, whatsapp: { de: "WhatsApp-Gruppe", en: "WhatsApp group" },
  blog: { de: "Blog oder Webseite", en: "Blog or website" }, newsletter: { de: "Newsletter", en: "Newsletter" }, friends: { de: "Freunde und Bekannte", en: "Friends and family" },
  clients: { de: "Beratung und Kundengespräche", en: "Advice and client conversations" }, other: { de: "Anderes", en: "Other" },
};
export type ApplicationInput = { name: string; email: string; country: string; lang: "de" | "en" | "ru"; ui_lang: "de" | "en"; channels: Channel[]; social_links: string | null; website: string | null; pitch: string | null };
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, max);
const BAD_SCHEME = /\b(javascript|data|vbscript):/i;

export type ApplyResult = { ok: true; value: ApplicationInput } | { ok: false; error: string; silent?: boolean };
// Honeypot und Zeitfalle melden "silent": der Aufrufer antwortet wie bei Erfolg, speichert aber nichts.
export function validateApplication(raw: Record<string, unknown>, nowMs = Date.now()): ApplyResult {
  if (clean(raw.homepage_url, 200) !== "") return { ok: false, error: "honeypot", silent: true };
  const opened = Number(raw.opened_at);
  if (Number.isFinite(opened) && nowMs - opened < 3000) return { ok: false, error: "too_fast", silent: true };
  const name = clean(raw.name, 120), email = clean(raw.email, 200).toLowerCase(), country = clean(raw.country, 10).toUpperCase();
  if (name.length < 2) return { ok: false, error: "invalid_name" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "invalid_email" };
  if (!/^[A-Z]{2}$/.test(country)) return { ok: false, error: "invalid_country" };
  const lang = raw.lang === "en" ? "en" : raw.lang === "ru" ? "ru" : raw.lang === "de" ? "de" : null;
  if (!lang) return { ok: false, error: "invalid_language" };
  const ch = Array.isArray(raw.channels) ? raw.channels.map(String) : [];
  const channels = [...new Set(ch)].filter((c): c is Channel => (CHANNELS as readonly string[]).includes(c));
  if (!channels.length || channels.length !== new Set(ch).size) return { ok: false, error: "invalid_channels" };
  const social = clean(raw.social_links, 1000) || null, website = clean(raw.website, 300) || null, pitch = clean(raw.pitch, 1500) || null;
  if ((social && BAD_SCHEME.test(social)) || (website && BAD_SCHEME.test(website)) || (pitch && BAD_SCHEME.test(pitch))) return { ok: false, error: "invalid_link" };
  if ((!social || social.length < 4) && (!website || website.length < 4)) return { ok: false, error: "profile_or_website_required" };
  if (website && !/^(https?:\/\/)?[^\s\/]+\.[^\s\/]{2,}(\/\S*)?$/i.test(website)) return { ok: false, error: "invalid_website" };
  if (raw.consent !== true) return { ok: false, error: "consent_required" };
  return { ok: true, value: { name, email, country, lang, ui_lang: raw.ui_lang === "en" ? "en" : "de", channels, social_links: social, website, pitch } };
}

// Partnercode: kleingeschrieben, nur a-z 0-9 - _, 3 bis 32 Zeichen. Mit Suffix gegen doppelte Codes.
export function partnerCodeFromName(name: string, suffix = ""): string {
  const base = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 22) || "partner";
  const code = (base + (suffix ? "-" + suffix : "")).slice(0, 32).replace(/-+$/g, "");
  return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(code) ? code : ("partner-" + (suffix || "x1z")).slice(0, 32);
}

const site = (s?: string) => (s || "https://geld-kompass.com").replace(/\/+$/, "");
// Mails an den Bewerber. Russisch: bis die russischen Texte freigegeben sind, geht die englische Fassung raus.
export function applicantMail(kind: "received" | "needs_account", lang: "de" | "en" | "ru", name: string, s?: string) {
  const de = lang === "de"; const url = site(s); const hi = de ? `Hallo ${name},` : `Hello ${name},`; const bye = de ? "Viele Grüße\nGeld-Kompass" : "Kind regards\nMoney Compass";
  if (kind === "received") return {
    subject: de ? "Deine Bewerbung als Geld-Kompass-Partner ist angekommen" : "We received your Money Compass partner application",
    text: de ? `${hi}\n\nvielen Dank für deine Bewerbung. Sie ist bei uns angekommen. Wir schauen sie uns an und melden uns in der Regel innerhalb weniger Tage bei dir.\n\nDu brauchst keine Vorkenntnisse. Wenn du Fragen hast, antworte einfach auf diese E-Mail.\n\n${bye}`
      : `${hi}\n\nthank you for applying. We have received your application and will get back to you, usually within a few days.\n\nYou do not need any experience. If you have questions, simply reply to this email.\n\n${bye}`,
  };
  const acc = `${url}/konto/?lang=${de ? "de" : "en"}`;
  return {
    subject: de ? "Deine Bewerbung ist angenommen: bitte lege dein Konto an" : "Your application is accepted: please create your account",
    text: de ? `${hi}\n\ndeine Bewerbung ist angenommen. Für den nächsten Schritt brauchst du ein kostenloses Geld-Kompass-Konto mit genau dieser E-Mail-Adresse: ${acc}\n\nSobald du dein Konto angelegt und die E-Mail bestätigt hast, schalten wir deinen Partnerbereich frei und du bekommst die Einladung.\n\n${bye}`
      : `${hi}\n\nyour application is accepted. For the next step you need a free Money Compass account with exactly this email address: ${acc}\n\nAs soon as you have created your account and confirmed your email, we will unlock your partner area and send you the invitation.\n\n${bye}`,
  };
}
export function notifyMail(a: ApplicationInput, id: string) {
  const labels = a.channels.map((c) => CHANNEL_LABEL[c].de).join(", ");
  return {
    subject: `Neue Partner-Bewerbung: ${a.name} (${a.country})`,
    text: [`Neue Bewerbung (${id})`, "", `Name: ${a.name}`, `E-Mail: ${a.email}`, `Land: ${a.country}`, `Sprache: ${a.lang} (Seite: ${a.ui_lang})`, `Kanäle: ${labels}`, `Social-Profile: ${a.social_links || "-"}`, `Webseite: ${a.website || "-"}`, "", `Wie will die Person Kunden gewinnen:`, a.pitch || "-", "", "Annehmen oder ablehnen: Konto → Admin → Bewerbungen."].join("\n"),
  };
}
