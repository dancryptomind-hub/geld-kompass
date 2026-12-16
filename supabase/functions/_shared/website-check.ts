/** Static HTML hints, not a browser, quality rating or proof of functionality.
 * All returned text is untrusted plain text: render with textContent, never innerHTML.
 * No fetch, DOM, script execution, storage, database or external dependencies.
 */
export type WebsiteEvidenceKind =
  | "calculator-link"
  | "calculator-controls"
  | "calculator-iframe"
  | "geld-kompass-iframe"
  | "other-iframe";

export interface WebsiteHtmlAnalysis {
  title: string | null;
  viewport: boolean;
  calculatorEvidence: boolean;
  /** True only for a Geld-Kompass calculator iframe, not any iframe. */
  embedEvidence: boolean;
  recommendations: string[];
  inputStatus: "html" | "not-html" | "too-large";
  evidence: { kind: WebsiteEvidenceKind; target?: string }[];
  iframeCount: number;
  limitations: string[];
}

const MAX_BYTES = 1_048_576;
const MAX_EVIDENCE = 50;
const CALCULATOR = /\b(?:[a-zäöüß-]*rechner|[a-z-]*calculator|calculators)\b/i;
const LIMIT =
  "Geprüft wird nur das gelieferte HTML. Sichtbarkeit, Bedienbarkeit, Rechenergebnisse und nachträglich per JavaScript geladene Inhalte sind nicht geprüft.";

function decode(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    nbsp: " ",
    auml: "ä",
    ouml: "ö",
    uuml: "ü",
    szlig: "ß",
  };
  return value.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/gi,
    (whole, name: string) => {
      if (name[0] !== "#") return named[name.toLowerCase()] ?? whole;
      const point = name[1].toLowerCase() === "x"
        ? parseInt(name.slice(2), 16)
        : parseInt(name.slice(1), 10);
      return point > 0 && point <= 0x10ffff &&
          !(point >= 0xd800 && point <= 0xdfff)
        ? String.fromCodePoint(point)
        : "\ufffd";
    },
  );
}

function plain(value: string, max = 512): string {
  return decode(value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(
    /\s+/g,
    " ",
  ).trim().slice(0, max);
}

function attributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = Object.create(null);
  const body = tag.replace(/^<\/?[a-z][\w:-]*/i, "").replace(/\/?\s*>$/, "");
  const pattern =
    /([^\s=<>"'`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of body.matchAll(pattern)) {
    const key = match[1].toLowerCase();
    // HTML uses the first occurrence of duplicate attributes.
    if (!(key in attrs)) {
      attrs[key] = decode(match[2] ?? match[3] ?? match[4] ?? "");
    }
  }
  return attrs;
}

function urlOf(value: string | undefined, base: string): URL | null {
  if (!value || /[\u0000-\u0020\u007f]/.test(value.trim())) return null;
  try {
    const url = new URL(value.trim(), base);
    return ["https:", "http:"].includes(url.protocol) && !url.username &&
        !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function calculatorUrl(url: URL): boolean {
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return false;
  }
  // A PDF, image, script or stylesheet mentioning a calculator is not a calculator page.
  if (/\.[a-z0-9]{1,8}$/i.test(path) && !/\.(?:html?|php|aspx?)$/i.test(path)) {
    return false;
  }
  return CALCULATOR.test(path);
}

export function analyzeWebsiteHtml(
  html: string,
  finalUrl: string,
): WebsiteHtmlAnalysis {
  const result: WebsiteHtmlAnalysis = {
    title: null,
    viewport: false,
    calculatorEvidence: false,
    embedEvidence: false,
    recommendations: [],
    inputStatus: "html",
    evidence: [],
    iframeCount: 0,
    limitations: [LIMIT],
  };
  if (
    html.length > MAX_BYTES || new TextEncoder().encode(html).length > MAX_BYTES
  ) {
    result.inputStatus = "too-large";
    result.limitations.push(
      "Das HTML überschreitet die Prüfgrenze von 1 MiB und wurde nicht ausgewertet.",
    );
    return result;
  }
  const beginning = html.replace(/^\ufeff/, "").trimStart();
  if (
    !beginning.startsWith("<") || beginning.startsWith("<?xml") ||
    /\u0000/.test(html) ||
    !/<(?:html|head|body|title|meta|main|div|section|form|a|iframe|p|h[1-6])(?:\s|>)/i
      .test(html)
  ) {
    result.inputStatus = "not-html";
    result.limitations.push(
      "Kein lesbares HTML erkannt; fehlende Merkmale wurden nicht bewertet.",
    );
    return result;
  }
  if (!urlOf(finalUrl, finalUrl)) {
    result.limitations.push(
      "Die Zieladresse ist nicht auswertbar; relative Verweise können unberücksichtigt bleiben.",
    );
  }
  let effectiveBase = finalUrl;
  let baseSeen = false;
  const deferred: (() => void)[] = [];
  const add = (kind: WebsiteEvidenceKind, url?: URL) => {
    // Set flags independently of the bounded evidence list.
    if (kind.startsWith("calculator-")) result.calculatorEvidence = true;
    if (kind === "geld-kompass-iframe") result.embedEvidence = true;
    if (result.evidence.length < MAX_EVIDENCE) {
      result.evidence.push({
        kind,
        ...(url ? { target: url.origin + url.pathname } : {}),
      });
    } else if (
      !result.limitations.includes(
        "Die Belegliste ist auf 50 Einträge begrenzt.",
      )
    ) {
      result.limitations.push("Die Belegliste ist auf 50 Einträge begrenzt.");
    }
  };
  // Quote-aware tokenization: '>' in an attribute does not finish its tag.
  const tokens =
    /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[a-z][\w:-]*(?:\s+(?:[^'"<>]|"[^"]*"|'[^']*')*)?\s*\/?>/gi;
  const contexts: {
    tag: string;
    text: string;
    numeric: boolean;
    hint: boolean;
    eligible: boolean;
    link?: string;
  }[] = [];
  let inert = 0;
  let last = 0;
  let match: RegExpExecArray | null;
  const text = (value: string) => {
    if (inert) return;
    for (const context of contexts) {
      // Bound per-context text; retain a flag so later calculator words aren't lost.
      context.hint ||= CALCULATOR.test(plain(value, 4096));
      if (context.text.length < 4096) context.text += " " + plain(value, 4096);
    }
  };
  const finish = (context: typeof contexts[number]) => {
    if (context.tag === "a" && context.link) {
      deferred.push(() => {
        const url = urlOf(context.link, effectiveBase);
        if (!url || !(calculatorUrl(url) || context.hint)) return;
        // Text alone must not turn a download or a same-page anchor into a calculator link.
        if (
          !/\.[a-z0-9]{1,8}$/i.test(url.pathname) ||
          /\.(?:html?|php|aspx?)$/i.test(url.pathname)
        ) {
          add("calculator-link", url);
        }
      });
    } else if (
      context.numeric && context.eligible &&
      (context.hint || CALCULATOR.test(context.text))
    ) add("calculator-controls");
  };
  while ((match = tokens.exec(html))) {
    text(html.slice(last, match.index));
    const token = match[0];
    last = tokens.lastIndex;
    if (/^<!/.test(token)) continue;
    const tag = /^<\/?([\w:-]+)/.exec(token)![1].toLowerCase();
    const closing = /^<\//.test(token);
    if (tag === "template" || tag === "noscript") {
      inert = closing ? Math.max(0, inert - 1) : inert + 1;
      continue;
    }
    // Raw-text elements may contain fake tags. Never tokenize their contents.
    if (
      !closing &&
      ["script", "style", "textarea", "title", "iframe", "xmp"].includes(tag)
    ) {
      const close = new RegExp("</" + tag + "\\s*>", "ig");
      close.lastIndex = last;
      const end = close.exec(html);
      const raw = html.slice(last, end ? end.index : html.length);
      if (!inert && tag === "title" && result.title === null) {
        result.title = plain(raw) || null;
      }
      tokens.lastIndex = end ? close.lastIndex : html.length;
      last = tokens.lastIndex;
      if (tag !== "iframe" || inert) continue;
    }
    if (inert) continue;
    if (closing) {
      const index = contexts.map((context) => context.tag).lastIndexOf(tag);
      if (index >= 0) contexts.splice(index).forEach(finish);
      continue;
    }
    const attrs = attributes(token);
    if (tag === "base" && attrs.href !== undefined && !baseSeen) {
      baseSeen = true;
      const base = urlOf(attrs.href, finalUrl);
      if (base) effectiveBase = base.href;
      else {
        effectiveBase = "";
        result.limitations.push(
          "Die HTML-Basisadresse ist nicht auswertbar; relative Verweise wurden nicht bewertet.",
        );
      }
    }
    if (
      tag === "meta" && attrs.name?.toLowerCase() === "viewport" &&
      /(?:^|[,;\s])width\s*=\s*device-width(?=$|[,;\s])/i.test(
        attrs.content ?? "",
      )
    ) result.viewport = true;
    if (tag === "iframe") {
      result.iframeCount++;
      deferred.push(() => {
        const url = urlOf(attrs.src, effectiveBase);
        const calculator = !!url && calculatorUrl(url);
        if (calculator) add("calculator-iframe", url!);
        const gk = calculator &&
          ["geld-kompass.com", "www.geld-kompass.com"].includes(url!.hostname);
        add(gk ? "geld-kompass-iframe" : "other-iframe", url ?? undefined);
      });
      if ("srcdoc" in attrs) {
        result.limitations.push(
          "Iframe-srcdoc-Inhalte wurden nicht ausgewertet.",
        );
      }
    }
    if (
      tag === "input" && ["number", "range"].includes(attrs.type?.toLowerCase())
    ) {
      contexts.forEach((context) => {
        if (context.tag !== "a") context.numeric = true;
      });
    }
    if (["a", "form", "fieldset", "div"].includes(tag)) {
      // Depth cap protects against hostile nesting; omitted contexts are explicit.
      if (contexts.length >= 128) {
        if (
          !result.limitations.includes(
            "Sehr tiefe HTML-Verschachtelung wurde nur begrenzt ausgewertet.",
          )
        ) {
          result.limitations.push(
            "Sehr tiefe HTML-Verschachtelung wurde nur begrenzt ausgewertet.",
          );
        }
        continue;
      }
      contexts.push({
        tag,
        text: "",
        numeric: false,
        eligible: tag !== "div" ||
          CALCULATOR.test(
            (attrs.id ?? "") + " " + (attrs.class ?? "") + " " +
              (attrs["aria-label"] ?? ""),
          ),
        hint: CALCULATOR.test(
          (attrs.id ?? "") + " " + (attrs.class ?? "") + " " +
            (attrs["aria-label"] ?? ""),
        ),
        ...(tag === "a" && attrs.href && !attrs.href.trim().startsWith("#")
          ? { link: attrs.href }
          : {}),
      });
    }
  }
  text(html.slice(last));
  contexts.forEach(finish);
  deferred.forEach((analyze) => analyze());
  if (!result.title) {
    result.recommendations.push(
      "Keinen lesbaren Seitentitel im HTML gefunden. Den Titel der veröffentlichten Seite prüfen.",
    );
  }
  if (!result.viewport) {
    result.recommendations.push(
      "Kein Viewport-Meta mit width=device-width gefunden. Die mobile Darstellung im Browser prüfen.",
    );
  }
  if (!result.calculatorEvidence) {
    result.recommendations.push(
      "Keine eindeutigen Rechnerhinweise im gelieferten HTML gefunden. Dynamisch geladene Rechner sind damit nicht ausgeschlossen.",
    );
  }
  if (!result.embedEvidence) {
    result.recommendations.push(
      "Kein Geld-Kompass-Rechner-Iframe im gelieferten HTML gefunden. Allgemeine Iframes belegen keine Geld-Kompass-Einbettung.",
    );
  }
  return result;
}
