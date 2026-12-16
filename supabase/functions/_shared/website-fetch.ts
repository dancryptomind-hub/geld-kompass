/** Public HTML only. Caller owns authorization/rate limiting; never execute returned HTML.
 * Node APIs documented at https://docs.deno.com/api/node/https/ and /dns/promises/.
 * No fetch/proxy fallback: runtimes must support HTTPS lookup and TLS verification.
 */
import { lookup } from "node:dns/promises";
import { request, type RequestOptions } from "node:https";
import type { ClientRequest, IncomingMessage } from "node:http";
import { isIP } from "node:net";

export const WEBSITE_TIMEOUT_MS = 8_000;
export const WEBSITE_MAX_HTML_BYTES = 1024 * 1024;
export const WEBSITE_MAX_HEADER_BYTES = 16 * 1024;
export const WEBSITE_MAX_REDIRECTS = 3;

/** Deliberately conservative: special-purpose ranges are not website targets. */
export function isPublicIp(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) ||
        (b === 31 && c === 196) || (b === 52 && c === 193) ||
        (b === 175 && c === 48) || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113));
  }
  // Only global unicast 2000::/3; no mapped, translated, scoped or tunneled IPs.
  if (family !== 6 || address.includes("%") || address.includes(".")) {
    return false;
  }
  const parts = address.toLowerCase().split(":");
  const first = parseInt(parts[0], 16);
  const second = parseInt(parts[1] || "0", 16);
  if (!Number.isInteger(first) || first < 0x2000 || first > 0x3fff) {
    return false;
  }
  if (first === 0x2001 && second <= 0x1ff) return false; // IETF protocols
  if (first === 0x2001 && second === 0xdb8) return false; // documentation
  if (first === 0x2002) return false; // 6to4
  if (first === 0x3fff && second <= 0xfff) return false; // documentation /20
  if (first === 0x2620 && second === 0x4f && parts[2] === "8000") return false;
  return true;
}

export function validatePublicWebsiteUrl(input: string): URL {
  if (
    typeof input !== "string" || input.length > 2048 ||
    // deno-lint-ignore no-control-regex -- Deliberately reject invisible URL characters.
    /[\s\\\u0000-\u001f\u007f]/u.test(input) || !/^https:\/\//i.test(input) ||
    input.includes("?") || input.includes("#")
  ) throw new Error("Invalid website URL");
  const url = new URL(input);
  // Check raw authority too: URL normalizes empty credentials and default ports.
  const authority = input.slice(8).split("/")[0];
  if (
    url.protocol !== "https:" || url.port || authority.includes("@") ||
    url.username || url.password || url.search || url.hash ||
    (authority.includes(":") && !/:443$/.test(authority))
  ) {
    throw new Error(
      "Only HTTPS port 443 without credentials/query/fragment is allowed",
    );
  }
  const host = url.hostname.toLowerCase();
  const labels = host.split(".");
  const internal = new Set([
    "localhost",
    "local",
    "localdomain",
    "internal",
    "intranet",
    "lan",
    "home",
    "corp",
    "private",
    "test",
    "invalid",
    "example",
    "onion",
    "arpa",
  ]);
  if (
    isIP(host) || host.startsWith("[") || host.length > 253 ||
    labels.length < 2 ||
    labels.some((l) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) ||
    labels.some((l) => l === "localhost") || internal.has(labels.at(-1)!) ||
    /^\d+$/.test(labels.at(-1)!)
  ) throw new Error("Public DNS hostname required");
  return url;
}

export type WebsiteAddress = { address: string; family: number };
export interface WebsiteFetchDependencies {
  resolve: (hostname: string) => Promise<WebsiteAddress[]>;
  request: (
    options: RequestOptions,
    callback: (res: IncomingMessage) => void,
  ) => ClientRequest;
  /** Tests may shorten, never extend the production deadline. */
  timeoutMs?: number;
}

function validateHeaders(res: IncomingMessage): void {
  const raw = res.rawHeaders;
  let bytes = 2;
  const critical = new Set([
    "content-type",
    "content-length",
    "content-encoding",
    "location",
  ]);
  const seen = new Set<string>();
  if (raw.length > 200 || raw.length % 2) {
    throw new Error("Too many response headers");
  }
  for (let i = 0; i < raw.length; i += 2) {
    bytes +=
      new TextEncoder().encode(raw[i] + ": " + raw[i + 1] + "\r\n").length;
    const name = raw[i].toLowerCase();
    if (critical.has(name) && seen.has(name)) {
      throw new Error("Duplicate response header");
    }
    seen.add(name);
  }
  if (bytes > WEBSITE_MAX_HEADER_BYTES) {
    throw new Error("Response headers too large");
  }
}

/** Dependency injection is for offline tests; application uses fetchPublicWebsite. */
export function createPublicWebsiteFetcher(deps: WebsiteFetchDependencies) {
  const timeout = deps.timeoutMs ?? WEBSITE_TIMEOUT_MS;
  if (
    !Number.isFinite(timeout) || timeout <= 0 || timeout > WEBSITE_TIMEOUT_MS
  ) {
    throw new Error("Invalid deadline");
  }
  return async (input: string): Promise<{ html: string; url: string }> => {
    let url = validatePublicWebsiteUrl(input);
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error("Website request timed out");
        controller.abort(error);
        reject(error);
      }, timeout);
    });
    const run = async () => {
      for (let redirects = 0;; redirects++) {
        signal.throwIfAborted();
        const addresses = await deps.resolve(url.hostname);
        signal.throwIfAborted();
        if (
          !addresses.length ||
          addresses.some((a) =>
            !isPublicIp(a.address) || isIP(a.address) !== a.family
          )
        ) throw new Error("DNS returned a non-public or invalid address");
        // Snapshot primitives: no second DNS resolution, no agent/socket reuse.
        const { address, family } = addresses[0];
        const current = url;
        const result = await new Promise<{ html?: string; location?: string }>(
          (resolve, reject) => {
            let req: ClientRequest | undefined;
            let response: IncomingMessage | undefined;
            let settled = false;
            const finish = (
              error?: Error,
              result?: { html?: string; location?: string },
            ) => {
              if (settled) return;
              settled = true;
              signal.removeEventListener("abort", abort);
              response?.destroy();
              req?.destroy();
              if (error) reject(error);
              else resolve(result!);
            };
            const abort = () => finish(signal.reason);
            signal.addEventListener("abort", abort, { once: true });
            try {
              // Node net supports this option; Deno RequestOptions omits it from its type.
              const options: RequestOptions & { autoSelectFamily: boolean } = {
                protocol: "https:",
                hostname: current.hostname,
                port: 443,
                path: current.pathname,
                method: "GET",
                agent: false,
                servername: current.hostname,
                rejectUnauthorized: true,
                family,
                autoSelectFamily: false,
                lookup: (hostname, options, callback) => {
                  if (signal.aborted || hostname !== current.hostname) {
                    callback(new Error("Pinned lookup refused"), "", family);
                  } else if (typeof options === "object" && options.all) {
                    callback(null, [{ address, family }]);
                  } else callback(null, address, family);
                },
                maxHeaderSize: WEBSITE_MAX_HEADER_BYTES,
                insecureHTTPParser: false,
                headers: {
                  Host: current.hostname,
                  Accept: "text/html, application/xhtml+xml",
                  "Accept-Encoding": "identity",
                  "User-Agent": "Geld-Kompass-Website-Check/1.0",
                  Connection: "close",
                },
              };
              req = deps.request(options, (res) => {
                response = res;
                res.on("error", (error: Error) => finish(error));
                res.on(
                  "aborted",
                  () => finish(new Error("Incomplete response")),
                );
                res.on("close", () => {
                  if (!settled) finish(new Error("Incomplete response"));
                });
                if (settled) {
                  res.destroy();
                  return;
                }
                try {
                  validateHeaders(res);
                  const encoding = res.headers["content-encoding"];
                  if (
                    encoding !== undefined &&
                    encoding.toLowerCase().trim() !== "identity"
                  ) {
                    throw new Error("Unsupported content encoding");
                  }
                  const status = res.statusCode ?? 0;
                  if ([301, 302, 303, 307, 308].includes(status)) {
                    const location = res.headers.location;
                    if (
                      !location || redirects >= WEBSITE_MAX_REDIRECTS
                    ) throw new Error("Redirect limit or missing location");
                    finish(undefined, { location });
                    return;
                  }
                  if (status < 200 || status >= 300) {
                    throw new Error(`Website HTTP error (${status})`);
                  }
                  const type = res.headers["content-type"]?.split(";", 1)[0]
                    .trim().toLowerCase();
                  if (
                    type !== "text/html" && type !== "application/xhtml+xml"
                  ) throw new Error("HTML content type required");
                  const length = res.headers["content-length"];
                  if (
                    length !== undefined &&
                    (!/^\d+$/.test(length) ||
                      Number(length) > WEBSITE_MAX_HTML_BYTES)
                  ) {
                    throw new Error(
                      "HTML exceeds size limit or invalid length",
                    );
                  }
                  const chunks: Uint8Array[] = [];
                  let total = 0;
                  res.on("data", (chunk: Uint8Array) => {
                    if (settled) return;
                    if (!(chunk instanceof Uint8Array)) {
                      finish(new Error("Invalid body chunk"));
                      return;
                    }
                    total += chunk.byteLength;
                    if (total > WEBSITE_MAX_HTML_BYTES) {
                      finish(new Error("HTML exceeds size limit"));
                      return;
                    }
                    chunks.push(chunk.slice());
                  });
                  res.on("end", () => {
                    if (settled) return;
                    if (
                      !res.complete ||
                      (length !== undefined && total !== Number(length))
                    ) {
                      finish(new Error("Incomplete response"));
                      return;
                    }
                    const body = new Uint8Array(total);
                    let offset = 0;
                    for (const chunk of chunks) {
                      body.set(chunk, offset);
                      offset += chunk.byteLength;
                    }
                    finish(undefined, { html: new TextDecoder().decode(body) });
                  });
                } catch (error) {
                  finish(
                    error instanceof Error
                      ? error
                      : new Error("Invalid response"),
                  );
                }
              });
              req.on("error", (error: Error) => finish(error));
              req.on("upgrade", (_res, socket) => {
                socket.destroy();
                finish(new Error("Protocol upgrade refused"));
              });
              if (signal.aborted) abort();
              if (!settled) req.end();
              else req.destroy();
            } catch (error) {
              finish(
                error instanceof Error
                  ? error
                  : new Error("HTTPS request failed"),
              );
            }
          },
        );
        if (result.html !== undefined) {
          return { html: result.html, url: current.href };
        }
        // Relative locations allowed; validation forbids downgrades/IPs/credentials/query/hash.
        const location = result.location!;
        if (
          // deno-lint-ignore no-control-regex -- Apply the same restriction to redirects.
          /[\s\\\u0000-\u001f\u007f]/u.test(location) ||
          location.includes("?") || location.includes("#")
        ) {
          throw new Error("Invalid redirect URL");
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(location)) {
          url = validatePublicWebsiteUrl(location);
        } else if (location.startsWith("//")) {
          url = validatePublicWebsiteUrl("https:" + location);
        } else {
          url = validatePublicWebsiteUrl(new URL(location, current).href);
        }
      }
    };
    try {
      return await Promise.race([run(), deadline]);
    } finally {
      clearTimeout(timer);
      controller.abort(new Error("Website request finished"));
    }
  };
}

const publicFetcher = createPublicWebsiteFetcher({
  resolve: (hostname) => lookup(hostname, { all: true, verbatim: true }),
  request: (options, callback) => request(options, callback),
});

export function fetchPublicWebsite(
  input: string,
): Promise<{ html: string; url: string }> {
  return publicFetcher(input);
}
