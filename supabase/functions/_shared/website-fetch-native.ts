/** Edge-compatible, pinned-IP HTTPS. TLS always verifies the original DNS name. */
import { isIP } from "node:net";
import {
  isPublicIp,
  validatePublicWebsiteUrl,
  WEBSITE_MAX_HEADER_BYTES,
  WEBSITE_MAX_HTML_BYTES,
  WEBSITE_MAX_REDIRECTS,
  WEBSITE_TIMEOUT_MS,
  type WebsiteAddress,
} from "./website-fetch.ts";

/** Both families must either resolve or explicitly report no DNS records. */
export async function resolveWebsiteAddresses(
  hostname: string,
  resolveDns: (hostname: string, family: "A" | "AAAA") => Promise<string[]> = (
    hostname,
    family,
  ) => Deno.resolveDns(hostname, family),
): Promise<WebsiteAddress[]> {
  const records = await Promise.all(
    (["A", "AAAA"] as const).map(async (type) => {
      try {
        return (await resolveDns(hostname, type)).map((address) => ({
          address,
          family: type === "A" ? 4 : 6,
        }));
      } catch (error) {
        if (error instanceof Deno.errors.NotFound) return [];
        throw error;
      }
    }),
  );
  return records.flat();
}

export interface NativeWebsiteConnection {
  read(buffer: Uint8Array): Promise<number | null>;
  write(buffer: Uint8Array): Promise<number>;
  close(): void;
}
export interface NativeWebsiteDependencies {
  resolve(hostname: string): Promise<WebsiteAddress[]>;
  connect(
    address: string,
    hostname: string,
    signal: AbortSignal,
  ): Promise<NativeWebsiteConnection>;
  timeoutMs?: number;
}
const encoder = new TextEncoder();
const decoder = new TextDecoder();
class Reader {
  private buffer = new Uint8Array(0);
  constructor(
    private conn: NativeWebsiteConnection,
    private signal: AbortSignal,
  ) {}
  private async fill(): Promise<boolean> {
    this.signal.throwIfAborted();
    const next = new Uint8Array(8192);
    const count = await this.conn.read(next);
    this.signal.throwIfAborted();
    if (count === null) return false;
    if (!Number.isInteger(count) || count <= 0 || count > next.length) {
      throw Error("Invalid body chunk");
    }
    const merged = new Uint8Array(this.buffer.length + count);
    merged.set(this.buffer);
    merged.set(next.subarray(0, count), this.buffer.length);
    this.buffer = merged;
    return true;
  }
  async line(limit: number): Promise<string> {
    while (true) {
      for (let i = 0; i + 1 < this.buffer.length; i++) {
        if (this.buffer[i] === 13 && this.buffer[i + 1] === 10) {
          if (i + 2 > limit) throw Error("Response headers too large");
          const line = decoder.decode(this.buffer.subarray(0, i));
          this.buffer = this.buffer.slice(i + 2);
          return line;
        }
      }
      if (this.buffer.length >= limit) {
        throw Error("Response headers too large");
      }
      if (!await this.fill()) throw Error("Incomplete response");
    }
  }
  async exact(length: number): Promise<Uint8Array> {
    const data = new Uint8Array(length);
    let offset = 0;
    while (offset < length) {
      if (!this.buffer.length && !await this.fill()) {
        throw Error("Incomplete response");
      }
      const take = Math.min(length - offset, this.buffer.length);
      data.set(this.buffer.subarray(0, take), offset);
      this.buffer = this.buffer.slice(take);
      offset += take;
    }
    return data;
  }
  async toEnd(): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let size = 0;
    do {
      size += this.buffer.length;
      if (size > WEBSITE_MAX_HTML_BYTES) throw Error("HTML response too large");
      parts.push(this.buffer);
      this.buffer = new Uint8Array(0);
    } while (await this.fill());
    return join(parts, size);
  }
}
function join(parts: Uint8Array[], length: number): Uint8Array {
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
function header(line: string): [string, string] {
  const match = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):([\t\x20-\x7e]*)$/.exec(line);
  if (!match) throw Error("Invalid response header");
  return [match[1].toLowerCase(), match[2].trim()];
}
async function response(
  conn: NativeWebsiteConnection,
  signal: AbortSignal,
): Promise<{ html?: string; location?: string }> {
  const reader = new Reader(conn, signal);
  const statusLine = await reader.line(WEBSITE_MAX_HEADER_BYTES);
  const match = /^HTTP\/1\.[01] ([1-5][0-9]{2})(?: [\x20-\x7e]*)?$/.exec(
    statusLine,
  );
  if (!match) throw Error("Invalid HTTP status");
  let size = statusLine.length + 2, count = 0;
  const headers = new Map<string, string>();
  const critical = new Set([
    "content-type",
    "content-length",
    "transfer-encoding",
    "content-encoding",
    "location",
  ]);
  while (true) {
    const line = await reader.line(WEBSITE_MAX_HEADER_BYTES - size);
    size += line.length + 2;
    if (!line) break;
    if (++count > 100) throw Error("Too many response headers");
    const [name, value] = header(line);
    if (critical.has(name) && headers.has(name)) {
      throw Error("Duplicate response header");
    }
    headers.set(name, value);
  }
  const lengthHeader = headers.get("content-length");
  const transfer = headers.get("transfer-encoding");
  if (
    transfer !== undefined &&
    (transfer.toLowerCase() !== "chunked" || lengthHeader !== undefined)
  ) throw Error("Ambiguous response framing");
  const status = Number(match[1]);
  if ([301, 302, 303, 307, 308].includes(status)) {
    const location = headers.get("location");
    if (!location) throw Error("Missing redirect URL");
    return { location };
  }
  if (status < 200 || status >= 300) {
    throw Error(`Website HTTP error (${status})`);
  }
  const encoding = headers.get("content-encoding");
  if (encoding !== undefined && encoding.toLowerCase() !== "identity") {
    throw Error("Unsupported content encoding");
  }
  if (
    !/^(text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(
      headers.get("content-type") || "",
    )
  ) throw Error("HTML content type required");
  let data: Uint8Array;
  if (transfer !== undefined) {
    const parts: Uint8Array[] = [];
    let total = 0, chunks = 0;
    while (true) {
      const line = await reader.line(128);
      // Conservative: extensions are not needed for website HTML and are rejected.
      if (!/^[0-9a-fA-F]{1,8}$/.test(line)) throw Error("Invalid chunk size");
      const size = parseInt(line, 16);
      if (!size) {
        let trailers = 0, trailerCount = 0;
        while (true) {
          const line = await reader.line(WEBSITE_MAX_HEADER_BYTES - trailers);
          trailers += line.length + 2;
          if (!line) break;
          const [name] = header(line);
          if (++trailerCount > 100 || critical.has(name)) {
            throw Error("Invalid response trailer");
          }
        }
        break;
      }
      total += size;
      if (total > WEBSITE_MAX_HTML_BYTES || ++chunks > 16384) {
        throw Error("HTML response too large");
      }
      parts.push(await reader.exact(size));
      const ending = await reader.exact(2);
      if (ending[0] !== 13 || ending[1] !== 10) {
        throw Error("Invalid chunk ending");
      }
    }
    data = join(parts, total);
  } else if (lengthHeader !== undefined) {
    if (!/^(0|[1-9][0-9]*)$/.test(lengthHeader)) {
      throw Error("Invalid content length");
    }
    const length = Number(lengthHeader);
    if (!Number.isSafeInteger(length) || length > WEBSITE_MAX_HTML_BYTES) {
      throw Error("HTML response too large");
    }
    data = await reader.exact(length);
  } else data = await reader.toEnd();
  return { html: decoder.decode(data) };
}
export function createNativeWebsiteFetcher(deps: NativeWebsiteDependencies) {
  const timeout = deps.timeoutMs ?? WEBSITE_TIMEOUT_MS;
  if (
    !Number.isFinite(timeout) || timeout <= 0 || timeout > WEBSITE_TIMEOUT_MS
  ) throw Error("Invalid deadline");
  return async (input: string): Promise<{ html: string; url: string }> => {
    let url = validatePublicWebsiteUrl(input);
    const controller = new AbortController();
    const { signal } = controller;
    let conn: NativeWebsiteConnection | undefined;
    const close = () => {
      try {
        conn?.close();
      } catch { /* Already closed. */ }
    };
    signal.addEventListener("abort", close, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = Error("Website request timed out");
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
        ) throw Error("DNS returned a non-public or invalid address");
        const opened = await deps.connect(
          addresses[0].address,
          url.hostname,
          signal,
        );
        if (signal.aborted) {
          opened.close();
          signal.throwIfAborted();
        }
        conn = opened;
        try {
          const bytes = encoder.encode(
            `GET ${url.pathname} HTTP/1.1\r\nHost: ${url.hostname}\r\nAccept: text/html, application/xhtml+xml\r\nAccept-Encoding: identity\r\nUser-Agent: Geld-Kompass-Website-Check/1.0\r\nConnection: close\r\n\r\n`,
          );
          let offset = 0;
          while (offset < bytes.length) {
            signal.throwIfAborted();
            const written = await conn.write(bytes.subarray(offset));
            if (
              !Number.isInteger(written) || written <= 0 ||
              written > bytes.length - offset
            ) throw Error("Incomplete request");
            offset += written;
          }
          const result = await response(conn, signal);
          signal.throwIfAborted();
          if (result.html !== undefined) {
            return { html: result.html, url: url.href };
          }
          if (redirects >= WEBSITE_MAX_REDIRECTS) {
            throw Error("Too many redirects");
          }
          const location = result.location!;
          // Validate raw redirect before URL normalization removes invisible characters.
          if (
            // deno-lint-ignore no-control-regex -- Reject invisible redirect characters.
            /[\s\\\u0000-\u001f\u007f]/u.test(location) ||
            location.includes("?") || location.includes("#")
          ) throw Error("Invalid redirect URL");
          if (/^[a-z][a-z0-9+.-]*:/i.test(location)) {
            url = validatePublicWebsiteUrl(location);
          } else if (location.startsWith("//")) {
            url = validatePublicWebsiteUrl("https:" + location);
          } else {
            url = validatePublicWebsiteUrl(new URL(location, url).href);
          }
        } finally {
          close();
          conn = undefined;
        }
      }
    };
    try {
      return await Promise.race([run(), deadline]);
    } finally {
      clearTimeout(timer);
      controller.abort(Error("Website request finished"));
    }
  };
}

/** No DNS lookup occurs after validation; startTls verifies certificate + SNI name. */
async function connectPinned(
  address: string,
  hostname: string,
  signal: AbortSignal,
): Promise<NativeWebsiteConnection> {
  let socket: Deno.Conn | Deno.TlsConn | undefined;
  const close = () => {
    try {
      socket?.close();
    } catch { /* Already closed. */ }
  };
  signal.addEventListener("abort", close, { once: true });
  try {
    socket = await Deno.connect({
      hostname: address,
      port: 443,
      transport: "tcp",
    });
    signal.throwIfAborted();
    socket = await Deno.startTls(socket as Deno.TcpConn, {
      hostname,
      alpnProtocols: ["http/1.1"],
    });
    signal.throwIfAborted();
    await (socket as Deno.TlsConn).handshake();
    signal.throwIfAborted();
    const connected = socket;
    return {
      read: (b) => connected.read(b),
      write: (b) => connected.write(b),
      close: () => {
        signal.removeEventListener("abort", close);
        close();
      },
    };
  } catch (error) {
    close();
    signal.removeEventListener("abort", close);
    throw error;
  }
}
const nativeFetcher = createNativeWebsiteFetcher({
  resolve: resolveWebsiteAddresses,
  connect: connectPinned,
});
export function fetchNativePublicWebsite(
  input: string,
): Promise<{ html: string; url: string }> {
  return nativeFetcher(input);
}
