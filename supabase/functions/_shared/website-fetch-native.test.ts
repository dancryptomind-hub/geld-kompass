import { deepStrictEqual, equal, ok, rejects } from "node:assert/strict";
import {
  createNativeWebsiteFetcher,
  resolveWebsiteAddresses,
} from "./website-fetch-native.ts";
import {
  WEBSITE_MAX_HEADER_BYTES,
  WEBSITE_MAX_HTML_BYTES,
  type WebsiteAddress,
} from "./website-fetch.ts";

const encoder = new TextEncoder();
const url = "https://public.com/check";
const publicIp: WebsiteAddress = { address: "93.184.216.34", family: 4 };
type Reply = { wire: string; hang?: boolean; segment?: number };

/** A byte stream, including short reads/writes and close-unblocked reads. */
class FakeConnection {
  closed = false;
  offset = 0;
  written: number[] = [];
  private pending?: (value: number | null) => void;
  private bytes: Uint8Array;
  constructor(private reply: Reply) {
    this.bytes = encoder.encode(reply.wire);
  }
  read(buffer: Uint8Array): Promise<number | null> {
    if (this.closed) return Promise.resolve(null);
    if (this.offset === this.bytes.length) {
      if (this.reply.hang) {
        return new Promise((resolve) => this.pending = resolve);
      }
      return Promise.resolve(null);
    }
    const count = Math.min(
      buffer.length,
      this.reply.segment ?? 7,
      this.bytes.length - this.offset,
    );
    buffer.set(this.bytes.subarray(this.offset, this.offset + count));
    this.offset += count;
    return Promise.resolve(count);
  }
  write(buffer: Uint8Array): Promise<number> {
    if (this.closed) return Promise.reject(new Error("write after close"));
    const count = Math.min(buffer.length, 11);
    this.written.push(...buffer.subarray(0, count));
    return Promise.resolve(count);
  }
  close(): void {
    this.closed = true;
    this.pending?.(null);
    this.pending = undefined;
  }
  get request(): string {
    return new TextDecoder().decode(new Uint8Array(this.written));
  }
}

function response(body = "<html>OK</html>", headers = ""): string {
  return `HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${
    encoder.encode(body).length
  }\r\n${headers}\r\n${body}`;
}
function chunked(body: string): string {
  return `HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nTransfer-Encoding: chunked\r\n\r\n${body}`;
}
function redirect(location: string): string {
  return `HTTP/1.1 302 Found\r\nLocation: ${location}\r\nContent-Length: 0\r\n\r\n`;
}
function fixture(
  replies: Reply[] = [{ wire: response() }],
  options: {
    resolve?: (host: string) => Promise<WebsiteAddress[]>;
    timeoutMs?: number;
    hangConnect?: boolean;
  } = {},
) {
  const connections: FakeConnection[] = [];
  const resolutions: string[] = [];
  const targets: Array<{ address: string; hostname: string }> = [];
  const signals: AbortSignal[] = [];
  const fetchWebsite = createNativeWebsiteFetcher({
    timeoutMs: options.timeoutMs,
    resolve: async (host: string) => {
      resolutions.push(host);
      return options.resolve ? await options.resolve(host) : [publicIp];
    },
    connect: (address: string, hostname: string, signal: AbortSignal) => {
      targets.push({ address, hostname });
      signals.push(signal);
      if (options.hangConnect) {
        return new Promise<FakeConnection>((_, reject) => {
          if (signal.aborted) reject(signal.reason);
          else {signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            });}
        });
      }
      const reply = replies[connections.length];
      if (!reply) throw new Error("Unexpected connection");
      const connection = new FakeConnection(reply);
      connections.push(connection);
      return Promise.resolve(connection);
    },
  });
  return { fetchWebsite, connections, resolutions, targets, signals };
}
async function refused(wire: string): Promise<void> {
  const f = fixture([{ wire, segment: 13 }]);
  await rejects(() => f.fetchWebsite(url));
  equal(f.connections.length, 1);
  equal(f.connections[0].closed, true);
}

Deno.test("native: segmented UTF-8 HTML, partial writes and pinned connect arguments", async () => {
  const body = "<html>Grüße €</html>";
  const f = fixture([{ wire: response(body), segment: 1 }]);
  deepStrictEqual(await f.fetchWebsite(url), { html: body, url });
  deepStrictEqual(f.resolutions, ["public.com"]);
  deepStrictEqual(f.targets, [{
    address: publicIp.address,
    hostname: "public.com",
  }]);
  const request = f.connections[0].request;
  ok(request.startsWith("GET /check HTTP/1.1\r\n"));
  ok(/\r\nhost: public\.com\r\n/i.test(request));
  ok(/\r\naccept-encoding: identity\r\n/i.test(request));
  ok(!/\r\n(?:cookie|authorization|proxy-authorization):/i.test(request));
  equal(f.connections[0].closed, true);
});

Deno.test("native: chunk framing split at every byte decodes HTML", async () => {
  const body = "<html>OK</html>";
  const f = fixture([{
    wire: chunked("6\r\n<html>\r\n9\r\nOK</html>\r\n0\r\n\r\n"),
    segment: 1,
  }]);
  deepStrictEqual(await f.fetchWebsite(url), { html: body, url });
  equal(f.connections[0].closed, true);
});

Deno.test("native: malformed chunk sizes and delimiters are rejected", async () => {
  for (
    const body of [
      "Z\r\nabc\r\n0\r\n\r\n",
      "+3\r\nabc\r\n0\r\n\r\n",
      "-1\r\nx\r\n0\r\n\r\n",
      "3junk\r\nabc\r\n0\r\n\r\n",
      "3\r\nabcXX0\r\n\r\n",
      "3\nabc\n0\n\n",
    ]
  ) await refused(chunked(body));
});

Deno.test("native: truncated chunks and absent terminal chunk are rejected", async () => {
  for (const body of ["5\r\nabc", "3\r\nabc\r\n", "0\r\n"]) {
    await refused(chunked(body));
  }
});

Deno.test("native: Transfer-Encoding plus Content-Length is ambiguous", async () => {
  await refused(
    chunked("0\r\n\r\n").replace(
      "Transfer-Encoding: chunked\r\n",
      "Transfer-Encoding: chunked\r\nContent-Length: 5\r\n",
    ),
  );
});

Deno.test("native: duplicate framing headers and unsupported transfer codings fail", async () => {
  for (
    const headers of [
      "Content-Length: 14\r\n",
      "content-length: 99\r\n",
      "Transfer-Encoding: chunked\r\nTransfer-Encoding: chunked\r\n",
    ]
  ) await refused(response("<html>OK</html>", headers));
  for (const coding of ["gzip", "gzip, chunked", "chunked, chunked"]) {
    await refused(chunked("0\r\n\r\n").replace("chunked\r\n", `${coding}\r\n`));
  }
});

Deno.test("native: invalid Content-Length syntax fails closed", async () => {
  for (const length of ["-1", "+14", "14x", "14, 14", "9007199254740993"]) {
    await refused(
      response().replace("Content-Length: 15", `Content-Length: ${length}`),
    );
  }
});

Deno.test("native: EOF before declared Content-Length is rejected", async () => {
  await refused(response().replace("Content-Length: 15", "Content-Length: 20"));
});

Deno.test("native: oversized headers, malformed status and folded headers fail", async () => {
  await refused(
    response("ok", `X-Large: ${"x".repeat(WEBSITE_MAX_HEADER_BYTES)}\r\n`),
  );
  await refused(
    response().replace("HTTP/1.1 200 OK", "HTTP/1.1 twohundred OK"),
  );
  await refused(response("ok", "X-One: safe\r\n Content-Length: 2\r\n"));
});

Deno.test("native: declared, EOF-delimited and chunked bodies obey byte limit", async () => {
  await refused(
    response().replace(
      "Content-Length: 15",
      `Content-Length: ${WEBSITE_MAX_HTML_BYTES + 1}`,
    ),
  );
  const body = "x".repeat(WEBSITE_MAX_HTML_BYTES + 1);
  const wires = [
    `HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n${body}`,
    chunked(`${body.length.toString(16)}\r\n${body}\r\n0\r\n\r\n`),
  ];
  for (const wire of wires) {
    const f = fixture([{ wire, segment: 16384 }]);
    await rejects(() => f.fetchWebsite(url));
    equal(f.connections[0].closed, true);
  }
});

Deno.test("native: non-HTML and compressed or duplicate content metadata fail", async () => {
  await refused(
    response().replace("text/html; charset=utf-8", "application/json"),
  );
  await refused(response("ok", "Content-Encoding: gzip\r\n"));
  await refused(response("ok", "Content-Type: application/json\r\n"));
  await refused(
    response("ok", "Content-Encoding: identity\r\nContent-Encoding: gzip\r\n"),
  );
});

Deno.test("native: every DNS address is checked before connecting", async () => {
  for (
    const address of [
      "127.0.0.1",
      "10.0.0.1",
      "169.254.169.254",
      "::",
      "::1",
      "fc00::1",
      "::ffff:127.0.0.1",
    ]
  ) {
    const f = fixture([], {
      resolve: () =>
        Promise.resolve([publicIp, {
          address,
          family: address.includes(":") ? 6 : 4,
        }]),
    });
    await rejects(() => f.fetchWebsite(url));
    equal(f.targets.length, 0);
  }
});

Deno.test("native: empty DNS answers and mismatched address family fail", async () => {
  for (const addresses of [[], [{ address: publicIp.address, family: 6 }]]) {
    const f = fixture([], { resolve: () => Promise.resolve(addresses) });
    await rejects(() => f.fetchWebsite(url));
    equal(f.targets.length, 0);
  }
});

Deno.test("native: redirect to private DNS or IP literal never opens second connection", async () => {
  for (
    const target of [
      "https://private.com/",
      "https://127.0.0.1/",
      "https://[::1]/",
    ]
  ) {
    const f = fixture([{ wire: redirect(target) }], {
      resolve: (host) =>
        Promise.resolve(
          host === "public.com"
            ? [publicIp]
            : [{ address: "10.0.0.1", family: 4 }],
        ),
    });
    await rejects(() => f.fetchWebsite(url));
    equal(f.targets.length, 1);
    equal(f.connections[0].closed, true);
  }
});

Deno.test("native: relative redirect re-resolves same host and refuses rebinding", async () => {
  let calls = 0;
  const f = fixture([{ wire: redirect("/next") }], {
    resolve: () =>
      Promise.resolve(
        ++calls === 1 ? [publicIp] : [{ address: "::", family: 6 }],
      ),
  });
  await rejects(() => f.fetchWebsite(url));
  deepStrictEqual(f.resolutions, ["public.com", "public.com"]);
  equal(f.targets.length, 1);
});

Deno.test("native: three redirects succeed; a fourth redirect is rejected", async () => {
  const replies = [1, 2, 3].map((n) => ({ wire: redirect(`/step${n}`) }));
  const good = fixture([...replies, { wire: response() }]);
  deepStrictEqual(await good.fetchWebsite(url), {
    html: "<html>OK</html>",
    url: "https://public.com/step3",
  });
  equal(good.resolutions.length, 4);
  ok(good.connections.every((connection) => connection.closed));
  const bad = fixture([...replies, { wire: redirect("/step4") }]);
  await rejects(() => bad.fetchWebsite(url));
  equal(bad.targets.length, 4);
  ok(bad.connections.every((connection) => connection.closed));
});

Deno.test("native: stalled DNS is bounded by overall deadline", async () => {
  const f = fixture([], {
    timeoutMs: 25,
    resolve: () => new Promise(() => {}),
  });
  await rejects(() => f.fetchWebsite(url));
  equal(f.targets.length, 0);
});

Deno.test("native: stalled connect receives aborted deadline signal", async () => {
  const f = fixture([], { timeoutMs: 25, hangConnect: true });
  await rejects(() => f.fetchWebsite(url));
  equal(f.signals.length, 1);
  equal(f.signals[0].aborted, true);
});

Deno.test("native: stalled headers or body time out and close connection", async () => {
  for (
    const wire of ["HTTP/1.1 200", response().slice(0, -5), chunked("3\r\nab")]
  ) {
    const f = fixture([{ wire, hang: true }], { timeoutMs: 25 });
    await rejects(() => f.fetchWebsite(url));
    equal(f.connections[0].closed, true);
  }
});

Deno.test("native: invalid input and unsafe redirect schemes fail before connecting", async () => {
  for (
    const input of [
      "https://public.com/?q=1",
      "https://u:p@public.com/",
      "https://public.com/#x",
      "http://public.com/",
      "https://public.com:444/",
      "https://localhost/",
    ]
  ) {
    const f = fixture([]);
    await rejects(() => f.fetchWebsite(input));
    equal(f.resolutions.length, 0);
    equal(f.targets.length, 0);
  }
  for (
    const target of [
      "http://public.com/",
      "https://public.com/?q=1",
      "https://u:p@public.com/",
    ]
  ) {
    const f = fixture([{ wire: redirect(target) }]);
    await rejects(() => f.fetchWebsite(url));
    equal(f.targets.length, 1);
  }
});

Deno.test("native DNS: both address families are returned", async () => {
  deepStrictEqual(
    await resolveWebsiteAddresses(
      "public.com",
      (_host, type) =>
        Promise.resolve(type === "A" ? ["8.8.8.8"] : ["2606:4700:4700::1111"]),
    ),
    [{ address: "8.8.8.8", family: 4 }, {
      address: "2606:4700:4700::1111",
      family: 6,
    }],
  );
});
Deno.test("native DNS: explicit no-record family is allowed", async () => {
  deepStrictEqual(
    await resolveWebsiteAddresses(
      "public.com",
      (_host, type) =>
        type === "A"
          ? Promise.resolve(["8.8.8.8"])
          : Promise.reject(new Deno.errors.NotFound()),
    ),
    [{ address: "8.8.8.8", family: 4 }],
  );
});
Deno.test("native DNS: a partial transient failure aborts", async () => {
  for (const failed of ["A", "AAAA"]) {
    await rejects(
      () =>
        resolveWebsiteAddresses(
          "public.com",
          (_host, type) =>
            type === failed
              ? Promise.reject(Error("DNS timeout"))
              : Promise.resolve(["8.8.8.8"]),
        ),
      /DNS timeout/,
    );
  }
});
Deno.test("native redirects: raw empty credentials and noncanonical ports are rejected", async () => {
  for (
    const location of [
      "https://@public.com/",
      "//public.com:0443/",
      "https://public.com:0443/",
    ]
  ) {
    const f = fixture([{ wire: redirect(location) }]);
    await rejects(() => f.fetchWebsite(url));
    equal(f.connections.length, 1);
    ok(f.connections[0].closed);
  }
});
