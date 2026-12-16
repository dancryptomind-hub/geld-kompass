import { analyzeWebsiteHtml } from "./website-check.ts";

// No imported test libraries: these tests need neither network nor permissions.
function equal(actual: unknown, expected: unknown, label = "") {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${label}: expected ${JSON.stringify(expected)}, got ${
        JSON.stringify(actual)
      }`,
    );
  }
}
function ok(condition: boolean, label: string) {
  if (!condition) throw new Error(label);
}
const base = "https://beratung.example/services/";

// Fixed reference pages. Expected equipment is written explicitly, independently
// of the analyzer's selectors and patterns. They are fixtures, not live-site claims.
const references = [
  {
    name: "01 German brochure",
    html:
      '<!doctype html><html><head><title>Beratung Nord</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><p>Finanzwissen</p></body></html>',
    expected: ["Beratung Nord", true, false, false, 0],
  },
  {
    name: "02 English calculator link",
    html:
      '<html><title>Tools</title><a href="/tools/emergency-fund-calculator/">Emergency fund</a></html>',
    expected: ["Tools", false, true, false, 0],
  },
  {
    name: "03 German numeric form",
    html:
      '<html><title>Reserve</title><form><h2>Notgroschen-Rechner</h2><label>Ausgaben <input type="number" value="1500"></label><button>Berechnen</button></form></html>',
    expected: ["Reserve", false, true, false, 0],
  },
  {
    name: "04 ordinary contact form",
    html:
      '<html><title>Kontakt</title><form><label>Nachricht <textarea>Text</textarea></label><input type="email"><button>Senden</button></form><p>Unser Rechner folgt später.</p></html>',
    expected: ["Kontakt", false, false, false, 0],
  },
  {
    name: "05 Geld-Kompass calculator embed",
    html:
      '<html><title>Unsere Werkzeuge</title><iframe src="https://geld-kompass.com/rechner/notgroschen-rechner/?embed=1&amp;cur=EUR"></iframe></html>',
    expected: ["Unsere Werkzeuge", false, true, true, 1],
  },
  {
    name: "06 unrelated video iframe",
    html:
      '<html><title>Video</title><iframe src="https://video.example/watch/123" title="calculator training"></iframe></html>',
    expected: ["Video", false, false, false, 1],
  },
  {
    name: "07 third-party calculator iframe",
    html:
      '<html><title>Partner tools</title><iframe src="https://tools.example/savings-calculator/"></iframe></html>',
    expected: ["Partner tools", false, true, false, 1],
  },
  {
    name: "08 responsive viewport and encoded title",
    html:
      '<HTML><TITLE>Plan &amp; Sparen &#x20AC;</TITLE><META CONTENT="initial-scale=1, WIDTH = DEVICE-WIDTH" NAME=VIEWPORT></HTML>',
    expected: ["Plan & Sparen €", true, false, false, 0],
  },
  {
    name: "09 inert calculator documentation",
    html:
      '<html><title>Dokumentation</title><!-- <iframe src="https://geld-kompass.com/rechner/test/"></iframe> --><pre>&lt;input type="number"&gt; Rechner</pre><template><form>Rechner<input type="number"></form></template><noscript><a href="/calculator/">Calculator</a></noscript></html>',
    expected: ["Dokumentation", false, false, false, 0],
  },
  {
    name: "10 named calculator without form",
    html:
      '<html><title>Budget</title><div id="budget-calculator"><div><label>Budget<input type=range></label></div><p>Monatliche Reserve</p></div></html>',
    expected: ["Budget", false, true, false, 0],
  },
];
for (const fixture of references) {
  Deno.test(`reference ${fixture.name}`, () => {
    const r = analyzeWebsiteHtml(fixture.html, base);
    equal(r.inputStatus, "html");
    equal([
      r.title,
      r.viewport,
      r.calculatorEvidence,
      r.embedEvidence,
      r.iframeCount,
    ], fixture.expected);
  });
}

Deno.test("actual width=device-width is required, not a mention or approximate token", () => {
  for (
    const meta of [
      '<meta name="viewport" content="width=1024">',
      '<meta name="description" content="width=device-width">',
      '<meta name="viewport" content="notwidth=device-width">',
      '<meta name="viewport" content="width=device-width-fake">',
      '<meta name="viewport" data-content="width=device-width">',
      '<meta name="viewport" name="description" content="width=900">',
    ]
  ) {
    equal(
      analyzeWebsiteHtml("<html>" + meta + "</html>", base).viewport,
      false,
      meta,
    );
  }
  equal(
    analyzeWebsiteHtml(
      '<html><meta name="viewport" content="width&#61;device-width"></html>',
      base,
    ).viewport,
    true,
  );
});

Deno.test("recognizable link targets and local calculator forms only", () => {
  for (
    const body of [
      "<p>Calculator Rechner</p>",
      '<form>Calculator<input type="email"></form>',
      '<form>Contact<input type="number"></form><h2>Calculator</h2>',
      '<a href="/calculator.pdf">Calculator</a>',
      '<a href="#calculator">Calculator</a>',
      '<a href="javascript:alert(1)">Calculator</a>',
      '<a href="data:text/html,calculator">Calculator</a>',
      '<a href="https://user:pass@tools.example/calculator/">Calculator</a>',
      '<div><h2>Calculator article</h2><form>Age<input type="number"></form></div>',
    ]
  ) {
    equal(
      analyzeWebsiteHtml("<html>" + body + "</html>", base).calculatorEvidence,
      false,
      body,
    );
  }
  const r = analyzeWebsiteHtml(
    '<html><a href="../tools/">Notgroschen-Rechner</a></html>',
    base,
  );
  equal(r.evidence, [{
    kind: "calculator-link",
    target: "https://beratung.example/tools/",
  }]);
});

Deno.test("Geld-Kompass hostname, calculator path and iframe must all match", () => {
  for (
    const src of [
      "https://geld-kompass.com.evil.example/rechner/test/",
      "https://evil.example/rechner/test/?host=geld-kompass.com",
      "https://geld-kompass.com@evil.example/calculator/",
      "https://geld-kompass.com/arbeitsbuch/",
      "https://geld-kompass.com/rechner/test.pdf",
      "javascript:calculator()",
    ]
  ) {
    equal(
      analyzeWebsiteHtml(`<html><iframe src="${src}"></iframe></html>`, base)
        .embedEvidence,
      false,
      src,
    );
  }
  equal(
    analyzeWebsiteHtml(
      '<html><a href="https://geld-kompass.com/rechner/test/">Rechner</a></html>',
      base,
    ).embedEvidence,
    false,
  );
  const r = analyzeWebsiteHtml(
    '<html><iframe src="/en/calculators/savings-plan-calculator/?embed=1"></iframe></html>',
    "https://www.geld-kompass.com/en/embed/",
  );
  equal(r.embedEvidence, true);
  equal(r.evidence.map((e) => e.kind), [
    "calculator-iframe",
    "geld-kompass-iframe",
  ]);
});

Deno.test("comments, executable strings, raw text and inert markup never become evidence", () => {
  const payload =
    '<meta name="viewport" content="width=device-width"><iframe src="https://geld-kompass.com/rechner/test/"></iframe>';
  for (
    const tag of ["script", "style", "textarea", "xmp", "template", "noscript"]
  ) {
    const r = analyzeWebsiteHtml(
      `<html><${tag}>${payload}</${tag}></html>`,
      base,
    );
    equal([r.viewport, r.calculatorEvidence, r.embedEvidence, r.iframeCount], [
      false,
      false,
      false,
      0,
    ], tag);
  }
  equal(analyzeWebsiteHtml("<html><!--" + payload, base).iframeCount, 0);
  const r = analyzeWebsiteHtml(
    '<html><iframe src="https://video.example/">' + payload +
      "</iframe></html>",
    base,
  );
  equal([r.viewport, r.embedEvidence, r.iframeCount], [false, false, 1]);
});

Deno.test("injected attributes, title and srcdoc remain inert untrusted text", () => {
  const r = analyzeWebsiteHtml(
    '<html><title>&lt;img src=x onerror=alert(1)&gt;</title><div data-code=\'<iframe src="https://geld-kompass.com/rechner/test/">\'></div><iframe srcdoc="&lt;iframe src=https://geld-kompass.com/rechner/test/&gt;"></iframe></html>',
    base,
  );
  equal(r.title, "<img src=x onerror=alert(1)>");
  equal([r.calculatorEvidence, r.embedEvidence, r.iframeCount], [
    false,
    false,
    1,
  ]);
  ok(r.limitations.some((s) => s.includes("srcdoc")), "srcdoc limitation");
});

Deno.test("wrong files, empty input, JSON and binary data are not negative website verdicts", () => {
  for (
    const input of [
      "",
      "hello",
      "%PDF-1.7 <html>",
      '{"html":"<html><title>Fake</title>"}',
      '<?xml version="1.0"?><svg></svg>',
      "<html>\u0000</html>",
    ]
  ) {
    const r = analyzeWebsiteHtml(input, base);
    equal(r.inputStatus, "not-html", input);
    equal(r.recommendations, [], "no recommendations from an unreadable file");
    equal(r.evidence, []);
  }
});

Deno.test("byte limit rejects a whole oversized input without a partial verdict", () => {
  for (
    const html of [
      "<html>" + "x".repeat(1_048_576),
      "<html>" + "€".repeat(350_000),
    ]
  ) {
    const r = analyzeWebsiteHtml(html, base);
    equal(r.inputStatus, "too-large");
    equal(r.recommendations, []);
    equal(r.evidence, []);
  }
});

Deno.test("invalid final URL, missing title and JavaScript-only content have explicit limits", () => {
  const r = analyzeWebsiteHtml(
    '<html><div id="app"></div><script>window.loadCalculator()</script><a href="/calculator/">Tools</a></html>',
    "not a URL",
  );
  equal(r.title, null);
  equal(r.calculatorEvidence, false);
  ok(
    r.limitations.some((s) => s.includes("Zieladresse")),
    "invalid URL reported",
  );
  ok(
    r.limitations.some((s) => s.includes("JavaScript")),
    "dynamic content not judged",
  );
  ok(
    r.recommendations.some((s) => s.includes("nicht ausgeschlossen")),
    "no claim of calculator absence",
  );
});

Deno.test("bounded evidence list retains flags and total iframe count; no query secrets returned", () => {
  const html = "<html>" +
    '<iframe src="https://video.example/?secret=private"></iframe>'.repeat(60) +
    '<iframe src="https://geld-kompass.com/rechner/notgroschen-rechner/?token=private"></iframe></html>';
  const r = analyzeWebsiteHtml(html, base);
  equal(r.iframeCount, 61);
  equal(r.evidence.length, 50);
  equal(r.embedEvidence, true);
  equal(r.calculatorEvidence, true);
  ok(!JSON.stringify(r).includes("private"), "query secrets omitted");
  ok(r.limitations.some((s) => s.includes("50")), "truncation reported");
});

Deno.test("deterministic analysis does not mutate inputs or require runtime permissions", () => {
  const fixture = references[4];
  equal(
    analyzeWebsiteHtml(fixture.html, base),
    analyzeWebsiteHtml(fixture.html, base),
  );
  equal(analyzeWebsiteHtml("<html><title> </title></html>", base).title, null);
});

Deno.test("real HTML base changes relative embeds; fake base in scripts does not", () => {
  const r = analyzeWebsiteHtml(
    '<html><iframe src="/rechner/test/"></iframe><base href="https://tools.example/"></html>',
    "https://geld-kompass.com/",
  );
  equal(r.calculatorEvidence, true);
  equal(r.embedEvidence, false);
  equal(r.evidence[0].target, "https://tools.example/rechner/test/");
  const inert = analyzeWebsiteHtml(
    '<html><script>"<base href=\'https://evil.example/\'>"</script><iframe src="/rechner/test/"></iframe></html>',
    "https://geld-kompass.com/",
  );
  equal(inert.embedEvidence, true);
});
