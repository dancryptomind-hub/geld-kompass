import {
  deepStrictEqual,
  equal,
  ok,
  rejects,
  throws,
} from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ClientRequest, IncomingMessage } from "node:http";
import type { RequestOptions } from "node:https";
import {
  createPublicWebsiteFetcher,
  isPublicIp,
  validatePublicWebsiteUrl,
  WEBSITE_MAX_HEADER_BYTES,
  WEBSITE_MAX_HTML_BYTES,
  WEBSITE_TIMEOUT_MS,
  type WebsiteAddress,
} from "./website-fetch.ts";

const publicAddress = { address: "93.184.216.34", family: 4 };
type Reply = {
  status?: number;
  headers?: Record<string, string>;
  rawHeaders?: string[];
  chunks?: Uint8Array[];
  hang?: boolean;
  incomplete?: boolean;
  error?: Error;
  requestError?: Error;
  prematureClose?: boolean;
};
function fixture(
  replies: Reply[] = [{}],
  resolve?: (host: string) => Promise<WebsiteAddress[]>,
  timeoutMs?: number,
) {
  const options: RequestOptions[] = [];
  const requests: Array<EventEmitter & { destroyed: boolean }> = [];
  const responses: PassThrough[] = [];
  const hosts: string[] = [];
  const fetch = createPublicWebsiteFetcher({
    timeoutMs,
    resolve: async (host) => {
      hosts.push(host);
      return resolve ? await resolve(host) : [publicAddress];
    },
    request: (opts, callback) => {
      const reply = replies[options.length];
      if (!reply) throw new Error("Unexpected request");
      options.push(opts);
      const req = Object.assign(new EventEmitter(), {
        destroyed: false,
        destroy() {
          this.destroyed = true;
          return this;
        },
        end() {
          queueMicrotask(() => {
            if (reply.requestError) {
              req.emit("error", reply.requestError);
              return;
            }
            const res = Object.assign(new PassThrough(), {
              statusCode: reply.status ?? 200,
              headers: reply.headers ?? { "content-type": "text/html" },
              rawHeaders: reply.rawHeaders ??
                Object.entries(reply.headers ?? { "content-type": "text/html" })
                  .flat(),
              complete: false,
            });
            responses.push(res);
            callback(res as unknown as IncomingMessage);
            if (res.destroyed || reply.hang) return;
            if (reply.error) {
              res.destroy(reply.error);
              return;
            }
            if (reply.prematureClose) {
              res.destroy();
              return;
            }
            for (
              const chunk of reply.chunks ??
                [new TextEncoder().encode("<html>OK</html>")]
            ) {
              if (res.destroyed) return;
              res.write(chunk);
            }
            res.complete = !reply.incomplete;
            res.end();
          });
          return this;
        },
      });
      requests.push(req);
      return req as unknown as ClientRequest;
    },
  });
  return { fetch, options, hosts, requests, responses };
}

Deno.test("URL validator rejects IP literals, internal names and ambiguous authority", () => {
  const invalid = [
    "http://public.com",
    "ftp://public.com",
    "https://public.com:444/",
    "https://public.com:0443/",
    "https://user:pass@public.com",
    "https://@public.com",
    "https://public.com?",
    "https://public.com#",
    "https://public.com/?q=1",
    "https://public.com/#x",
    "https://127.0.0.1",
    "https://2130706433",
    "https://0x7f000001",
    "https://0177.0.0.1",
    "https://[::1]",
    "https://[2606:4700::1111]",
    "https://8.8.8.8",
    "https://localhost",
    "https://localhost.com",
    "https://foo.localhost",
    "https://metadata.google.internal",
    "https://foo.local",
    "https://foo.home.arpa",
    "https://intranet",
    "https://foo.onion",
    "https://a.test",
    "https://a.invalid",
    "https://a.example",
    "https://foo.com.",
    "https://foo_bar.com",
    "https://-foo.com",
    "https://foo..com",
    " https://public.com",
    "https://public.com\n",
    "https://public.com\\@localhost",
    "https://public.com/" + "a".repeat(2048),
  ];
  for (const input of invalid) {
    throws(() => validatePublicWebsiteUrl(input), input);
  }
  equal(
    validatePublicWebsiteUrl("https://PUBLIC.com:443/a%20b").href,
    "https://public.com/a%20b",
  );
  equal(
    validatePublicWebsiteUrl("https://bücher.de").hostname,
    "xn--bcher-kva.de",
  );
});

Deno.test("IP validator rejects private, reserved, mapped and transitional ranges", () => {
  for (
    const ip of [
      "",
      "garbage",
      "127.1",
      "0.0.0.0",
      "0.2.3.4",
      "10.255.255.255",
      "127.0.0.1",
      "100.64.0.1",
      "100.127.255.255",
      "169.254.169.254",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.0.1",
      "192.0.0.9",
      "192.0.2.1",
      "192.88.99.1",
      "192.31.196.1",
      "192.52.193.1",
      "192.175.48.1",
      "198.18.0.1",
      "198.19.255.255",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "239.1.2.3",
      "240.1.1.1",
      "255.255.255.255",
      "::",
      "::1",
      "::ffff:127.0.0.1",
      "::ffff:8.8.8.8",
      "::ffff:0808:0808",
      "fc00::1",
      "fd00::1",
      "fe80::1",
      "fe80::1%eth0",
      "ff02::1",
      "64:ff9b::808:808",
      "64:ff9b:1::1",
      "100::1",
      "2001::1",
      "2001:2::1",
      "2001:20::1",
      "2001:db8::1",
      "2002:0808:0808::1",
      "3fff::1",
      "3fff:fff::1",
      "2620:4f:8000::1",
      "4000::1",
      "5f00::1",
    ]
  ) equal(isPublicIp(ip), false, ip);
  for (
    const ip of [
      "8.8.8.8",
      "1.1.1.1",
      "93.184.216.34",
      "100.63.255.255",
      "100.128.0.0",
      "172.15.255.255",
      "172.32.0.0",
      "192.0.3.1",
      "2606:4700:4700::1111",
      "2001:4860:4860::8888",
      "2a00:1450:4001::200e",
    ]
  ) equal(isPublicIp(ip), true, ip);
});

Deno.test("all DNS results must be public and family-consistent; no network on failure", async () => {
  for (
    const addresses of [
      [],
      [publicAddress, { address: "10.0.0.1", family: 4 }],
      [{ address: "::1", family: 6 }, publicAddress],
      [{ address: "8.8.8.8", family: 6 }],
      [{ address: "bad", family: 4 }],
    ]
  ) {
    const f = fixture([], () => Promise.resolve(addresses));
    await rejects(f.fetch("https://public.com"), /DNS/);
    equal(f.options.length, 0);
  }
  const f = fixture([], () => Promise.reject(new Error("DNS failure")));
  await rejects(f.fetch("https://public.com"), /DNS failure/);
  equal(f.options.length, 0);
});

Deno.test("pinned lookup never resolves DNS again; original host and TLS remain mandatory", async () => {
  let resolutions = 0;
  const f = fixture(
    [{}],
    () =>
      Promise.resolve(
        ++resolutions === 1
          ? [publicAddress]
          : [{ address: "127.0.0.1", family: 4 }],
      ),
  );
  deepStrictEqual(await f.fetch("https://public.com/a"), {
    html: "<html>OK</html>",
    url: "https://public.com/a",
  });
  const opts = f.options[0];
  equal(opts.hostname, "public.com");
  equal(opts.servername, "public.com");
  equal(opts.port, 443);
  equal(opts.rejectUnauthorized, true);
  equal(opts.agent, false);
  equal(opts.family, 4);
  equal(
    (opts as RequestOptions & { autoSelectFamily: boolean }).autoSelectFamily,
    false,
  );
  equal(opts.checkServerIdentity, undefined);
  equal(opts.maxHeaderSize, WEBSITE_MAX_HEADER_BYTES);
  equal(opts.insecureHTTPParser, false);
  equal(opts.path, "/a");
  equal(opts.method, "GET");
  const headers = opts.headers as Record<string, string>;
  equal(headers["Accept-Encoding"], "identity");
  equal(headers.Host, "public.com");
  deepStrictEqual(
    Object.keys(headers).sort(),
    ["Accept", "Accept-Encoding", "Connection", "Host", "User-Agent"].sort(),
  );
  // Lookup can be called repeatedly by Node; both callback shapes must return only the snapshot.
  // It is already aborted after success, so capture callback while an actual request is pending below.
  equal(resolutions, 1);
  ok(f.requests[0].destroyed);
  ok(f.responses[0].destroyed);
  const pending = fixture([{ hang: true }], () => {
    resolutions++;
    return Promise.resolve([publicAddress]);
  }, 30);
  const result = pending.fetch("https://public.com");
  await new Promise((r) => setTimeout(r, 0));
  const pin = pending.options[0].lookup!;
  for (const all of [false, true]) {
    pin("public.com", { all }, (err, value, family) => {
      equal(err, null);
      if (all) deepStrictEqual(value, [publicAddress]);
      else {
        equal(value, publicAddress.address);
        equal(family, 4);
      }
    });
  }
  pin("other.com", {}, (err) => ok(err));
  equal(resolutions, 2);
  await rejects(result, /timed out/);
  pin("public.com", {}, (err) => ok(err));
});

Deno.test("IPv6 DNS is pinned with family 6", async () => {
  const f = fixture(
    [{}],
    () => Promise.resolve([{ address: "2606:4700::1111", family: 6 }]),
  );
  await f.fetch("https://public.com");
  equal(f.options[0].family, 6);
});

Deno.test("redirect targets reject private DNS and unsafe URLs before connecting", async () => {
  for (
    const location of [
      "https://127.0.0.1/",
      "https://[::1]/",
      "http://public.com/",
      "https://foo.internal/",
      "https://public.com/?x",
      "/?",
      "/#",
      "https://user@public.com/",
      "https://public.com:444/",
      "https://@public.com/",
      "//public.com:0443/",
      "https://public.com\\@localhost/",
    ]
  ) {
    const f = fixture([{ status: 302, headers: { location } }]);
    await rejects(f.fetch("https://public.com"));
    equal(f.options.length, 1, location);
    ok(f.responses[0].destroyed);
  }
  const f = fixture(
    [{ status: 302, headers: { location: "https://private.com/" } }],
    (host) =>
      Promise.resolve(
        host === "public.com"
          ? [publicAddress]
          : [{ address: "169.254.169.254", family: 4 }],
      ),
  );
  await rejects(f.fetch("https://public.com"), /DNS/);
  deepStrictEqual(f.hosts, ["public.com", "private.com"]);
  equal(f.options.length, 1);
});

Deno.test("same-host redirect re-resolves DNS and rejects rebinding", async () => {
  let count = 0;
  const f = fixture(
    [{ status: 302, headers: { location: "/next" } }],
    () =>
      Promise.resolve(
        ++count === 1 ? [publicAddress] : [{ address: "10.0.0.1", family: 4 }],
      ),
  );
  await rejects(f.fetch("https://public.com"), /DNS/);
  equal(f.options.length, 1);
  equal(count, 2);
});

Deno.test("three redirects succeed; fourth redirect is refused and never followed", async () => {
  const chain = [301, 307, 308].map((status, i) => ({
    status,
    headers: { location: `/step${i}` },
  }));
  const f = fixture([...chain, {}]);
  equal((await f.fetch("https://public.com")).url, "https://public.com/step2");
  equal(f.options.length, 4);
  equal(f.hosts.length, 4);
  const loop = fixture([...chain, {
    status: 302,
    headers: { location: "/again" },
  }]);
  await rejects(loop.fetch("https://public.com"), /Redirect limit/);
  equal(loop.options.length, 4);
  await rejects(
    fixture([{ status: 303, headers: {} }]).fetch("https://public.com"),
    /missing location/,
  );
});

Deno.test("HTML MIME only; compressed responses, invalid lengths and HTTP errors refused", async () => {
  for (
    const headers of [
      {},
      { "content-type": "application/json" },
      { "content-type": "text/html-bad" },
      { "content-type": "image/svg+xml" },
      { "content-type": "text/html", "content-encoding": "gzip" },
      { "content-type": "text/html", "content-encoding": "br" },
      { "content-type": "text/html", "content-encoding": "identity, gzip" },
      { "content-type": "text/html", "content-encoding": "" },
      { "content-type": "text/html", "content-length": "NaN" },
      { "content-type": "text/html", "content-length": "-1" },
      {
        "content-type": "text/html",
        "content-length": String(WEBSITE_MAX_HTML_BYTES + 1),
      },
    ] as Record<string, string>[]
  ) {
    const f = fixture([{ headers }]);
    await rejects(f.fetch("https://public.com"));
    ok(f.responses[0].destroyed);
  }
  for (const status of [101, 300, 304, 400, 401, 500]) {
    await rejects(fixture([{ status }]).fetch("https://public.com"), /HTTP/);
  }
  const f = fixture([{
    headers: {
      "content-type": "Application/XHTML+XML; charset=utf-8",
      "content-encoding": "identity",
    },
  }]);
  equal((await f.fetch("https://public.com")).html, "<html>OK</html>");
});

Deno.test("body limit is bytes, with and without declared length; boundary accepted", async () => {
  for (
    const headers of [{ "content-type": "text/html" }, {
      "content-type": "text/html",
      "content-length": "10",
    }] as Record<string, string>[]
  ) {
    const f = fixture([{
      headers,
      chunks: [new Uint8Array(WEBSITE_MAX_HTML_BYTES), new Uint8Array(1)],
    }]);
    await rejects(f.fetch("https://public.com"), /size limit/);
    ok(f.responses[0].destroyed);
  }
  const f = fixture([{
    chunks: [new Uint8Array(WEBSITE_MAX_HTML_BYTES).fill(65)],
  }]);
  equal(
    (await f.fetch("https://public.com")).html.length,
    WEBSITE_MAX_HTML_BYTES,
  );
  const bytes = new TextEncoder().encode("ä");
  equal(
    (await fixture([{ chunks: [bytes.slice(0, 1), bytes.slice(1)] }]).fetch(
      "https://public.com",
    )).html,
    "ä",
  );
});

Deno.test("header bytes, header count and duplicate security headers are bounded", async () => {
  for (
    const rawHeaders of [
      [
        "content-type",
        "text/html",
        "x-long",
        "a".repeat(WEBSITE_MAX_HEADER_BYTES),
      ],
      Array.from({ length: 101 }, (_, i) => [`x-${i}`, "v"]).flat(),
      ["content-type", "text/html", "Content-Type", "application/json"],
      ["content-length", "1", "Content-Length", "2"],
      ["location", "/", "Location", "/other"],
      ["content-encoding", "identity", "Content-Encoding", "gzip"],
      ["odd"],
    ]
  ) {
    await rejects(
      fixture([{ rawHeaders }]).fetch("https://public.com"),
      /header/i,
    );
  }
});

Deno.test("request/TLS failures and truncated bodies fail closed without fallback", async () => {
  for (
    const reply of [
      { requestError: new Error("certificate invalid") },
      { error: new Error("body failure") },
      { incomplete: true },
      { prematureClose: true },
      { headers: { "content-type": "text/html", "content-length": "100" } },
    ]
  ) {
    const f = fixture([reply]);
    await rejects(f.fetch("https://public.com"));
    equal(f.options.length, 1);
  }
});

Deno.test("total deadline covers hanging DNS, headers and body and cancels resources", async () => {
  equal(WEBSITE_TIMEOUT_MS, 8000);
  const f = fixture([{ hang: true }], undefined, 20);
  await rejects(f.fetch("https://public.com"), /timed out/);
  ok(f.requests[0].destroyed);
  ok(f.responses[0].destroyed);
  let release!: (addresses: WebsiteAddress[]) => void;
  const dns = fixture([], () =>
    new Promise((resolve) => {
      release = resolve;
    }), 20);
  await rejects(dns.fetch("https://public.com"), /timed out/);
  release([publicAddress]);
  await new Promise((r) => setTimeout(r, 0));
  equal(dns.options.length, 0);
  const headers = createPublicWebsiteFetcher({
    timeoutMs: 20,
    resolve: () => Promise.resolve([publicAddress]),
    request: () => {
      const req = Object.assign(new EventEmitter(), {
        end() {},
        destroy() {
          return this;
        },
      });
      return req as unknown as ClientRequest;
    },
  });
  await rejects(headers("https://public.com"), /timed out/);
});

Deno.test("redirects share one deadline rather than resetting it per hop", async () => {
  let count = 0;
  const f = fixture(
    [{ status: 302, headers: { location: "/next" } }, {}],
    async () => {
      if (++count === 2) await new Promise((r) => setTimeout(r, 40));
      return [publicAddress];
    },
    15,
  );
  await rejects(f.fetch("https://public.com"), /timed out/);
  await new Promise((r) => setTimeout(r, 45));
  equal(f.options.length, 1);
});

Deno.test("dependency configuration cannot extend security deadline", () => {
  for (const timeoutMs of [0, -1, Infinity, NaN, WEBSITE_TIMEOUT_MS + 1]) {
    throws(() =>
      createPublicWebsiteFetcher({
        timeoutMs,
        resolve: () => Promise.resolve([]),
        request: () => {
          throw new Error();
        },
      })
    );
  }
});
