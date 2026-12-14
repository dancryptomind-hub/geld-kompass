import {
  NewsletterError,
  NewsletterProvider,
  newsletterService,
  NewsletterStore,
  privateHash,
} from "./newsletter.ts";
const SITE = "https://geld-kompass.com";
const KEY = "sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc";
export function createNewsletterHandler(
  deps: {
    store: NewsletterStore;
    provider: NewsletterProvider;
    cronSecret: string;
    hashSecret: string;
  },
) {
  const service = newsletterService(
    deps.store,
    deps.provider,
    () => new Date(),
    (email) => privateHash(deps.hashSecret, "newsletter-unsubscribe:" + email),
  );
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin") || "";
    const headers = {
      "Access-Control-Allow-Origin": origin === "https://www.geld-kompass.com"
        ? origin
        : SITE,
      "Access-Control-Allow-Headers": "apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
      "Vary": "Origin",
    };
    const reply = (body: unknown, status = 200) =>
      Response.json(body, { status, headers });
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (req.method !== "POST") {
      return reply({ error: "method_not_allowed" }, 405);
    }
    const cron = req.headers.get("x-cron-secret");
    const worker = !!deps.cronSecret && !!cron &&
      await privateHash(deps.cronSecret, cron) ===
        await privateHash(deps.cronSecret, deps.cronSecret);
    if (cron && !worker) return reply({ error: "unauthorized" }, 401);
    if (!worker) {
      if (req.headers.get("apikey") !== KEY) {
        return reply({ error: "unauthorized" }, 401);
      }
      if (origin !== SITE && origin !== "https://www.geld-kompass.com") {
        return reply({ error: "origin_not_allowed" }, 403);
      }
    }
    try {
      if (Number(req.headers.get("content-length")) > 2048) {
        return reply({ error: "too_large" }, 413);
      }
      const reader = req.body?.getReader();
      if (!reader) return reply({ error: "invalid_request" }, 400);
      let bytes = new Uint8Array(0), timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        void reader.cancel();
      }, 3000);
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (bytes.length + value.length > 2048) {
            await reader.cancel();
            return reply({ error: "too_large" }, 413);
          }
          const joined = new Uint8Array(bytes.length + value.length);
          joined.set(bytes);
          joined.set(value, bytes.length);
          bytes = joined;
        }
      } finally {
        clearTimeout(timer);
      }
      if (timedOut) return reply({ error: "request_timeout" }, 408);
      const input = JSON.parse(new TextDecoder().decode(bytes));
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return reply({ error: "invalid_request" }, 400);
      }
      if (worker) {
        if (input.action === "provider-check") {
          return reply(await deps.provider.check());
        }
        if (input.action !== undefined && input.action !== "sync") {
          return reply({ error: "invalid_request" }, 400);
        }
        return reply(await service.worker());
      }
      const action = input.action;
      if (!["subscribe", "confirm", "unsubscribe"].includes(action)) {
        return reply({ error: "invalid_request" }, 400);
      }
      let email = "";
      if (action === "subscribe") {
        if (
          typeof input.email !== "string" || input.email.length > 254 ||
          input.consent !== true || !["de", "en"].includes(input.lang)
        ) return reply({ error: "invalid_request" }, 400);
        email = input.email.trim().toLowerCase();
        if (
          !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/
            .test(email)
        ) return reply({ error: "invalid_request" }, 400);
      } else if (
        typeof input.token !== "string" || !/^[a-f0-9]{64}$/.test(input.token)
      ) return reply({ error: "invalid_request" }, 400);
      const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0]
        .trim();
      const ipHash = await privateHash(deps.hashSecret, ip);
      const emailHash = email ? await privateHash(deps.hashSecret, email) : "";
      const allowed = await deps.store.transaction(async (tx) => {
        if (
          !await tx.limited(
            "newsletter:" + action + ":ip:" + ipHash,
            3600,
            action === "subscribe" ? 5 : 60,
          )
        ) return false;
        if (
          !await tx.limited(
            "newsletter:" + action + ":hour",
            3600,
            action === "subscribe" ? 60 : 1000,
          )
        ) return false;
        if (
          !await tx.limited(
            "newsletter:" + action + ":day",
            86400,
            action === "subscribe" ? 500 : 10000,
          )
        ) return false;
        if (
          emailHash &&
          !await tx.limited("newsletter:email:" + emailHash, 86400, 3)
        ) return false;
        return true;
      });
      if (!allowed) return reply({ error: "rate_limited" }, 429);
      if (action === "subscribe") await service.subscribe(email, input.lang);
      else await service.act(action, input.token);
      return reply({ ok: true });
    } catch (e) {
      if (e instanceof SyntaxError) {
        return reply({ error: "invalid_request" }, 400);
      }
      if (e instanceof NewsletterError) {
        return reply({ error: e.code }, e.status);
      }
      return reply({ error: "unavailable" }, 503);
    }
  };
}
