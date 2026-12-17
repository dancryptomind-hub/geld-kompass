import {
  Contact,
  digest,
  NewsletterError,
  NewsletterProvider,
  newsletterService,
  NewsletterStore,
  NewsletterTx,
  Subscriber,
} from "./newsletter.ts";
import { createNewsletterHandler } from "./newsletter-handler.ts";
import { stripeNewsletterProof } from "./newsletter-paid.ts";
import { brevoNewsletter } from "./newsletter-provider.ts";
function assert(value: unknown, message = "assertion failed"): asserts value {
  if (!value) throw Error(message);
}
function equal(a: unknown, b: unknown) {
  assert(
    JSON.stringify(a) === JSON.stringify(b),
    `${JSON.stringify(a)} != ${JSON.stringify(b)}`,
  );
}
async function rejects(fn: () => Promise<unknown>, code: string) {
  try {
    await fn();
  } catch (e) {
    assert(e instanceof NewsletterError);
    equal(e.code, code);
    return;
  }
  throw Error("Expected rejection");
}
function fixture() {
  let time = new Date("2026-12-14T00:00:00Z");
  const rows = new Map<string, Subscriber>(),
    contacts = new Map<string, Contact>(),
    paid = new Set<string>();
  const subscriptions = new Map<string, string[]>();
  const sends: {
      email: string;
      confirm: string;
      unsubscribe: string;
      lang: string;
    }[] = [],
    writes: {
      email: string;
      body: Record<string, unknown>;
      exists: boolean;
    }[] = [];
  let pause = new Date(0), fail = "", allow = true, dbFail = false;
  const calls: string[] = [];
  let tail = Promise.resolve();
  const store: NewsletterStore = {
    async transaction(fn) {
      const previous = tail;
      let release!: () => void;
      tail = new Promise<void>((r) => release = r);
      await previous;
      const before = structuredClone(rows), pauseBefore = pause;
      const tx: NewsletterTx = {
        async get(email) {
          if (dbFail) throw Error();
          return structuredClone(rows.get(email) || null);
        },
        async insert(r) {
          if (rows.has(r.email)) return false;
          rows.set(r.email, structuredClone(r));
          return true;
        },
        async save(r) {
          rows.set(r.email, structuredClone(r));
        },
        async byToken(hash, action) {
          return structuredClone(
            [...rows.values()].find((r) =>
              (action === "confirm" ? r.confirm_hash : r.unsubscribe_hash) ===
                hash
            ) || null,
          );
        },
        async due(email) {
          return structuredClone(
            [...rows.values()].filter((r) =>
              (!email || r.email === email) && r.status !== "pending" &&
              +r.next_attempt_at <= +time
            ).sort((a, b) => +a.next_attempt_at - +b.next_attempt_at)[0] ||
              null,
          );
        },
        async paid(email) {
          return paid.has(email);
        },
        async subscriptions(email) {
          return subscriptions.get(email) || [];
        },
        async limited() {
          if (dbFail) throw Error();
          return allow;
        },
        async pause(until) {
          if (dbFail) throw Error();
          if (until && +until > +pause) pause = until;
          return pause;
        },
      };
      try {
        return await fn(tx);
      } catch (e) {
        rows.clear();
        for (const [k, v] of before) rows.set(k, v);
        pause = pauseBefore;
        throw e;
      } finally {
        release();
      }
    },
  };
  const provider: NewsletterProvider = {
    async contact(email) {
      calls.push("GET");
      if (fail === "get") {
        throw new NewsletterError("provider_unavailable", 503, 7200);
      }
      return structuredClone(contacts.get(email) || null);
    },
    async send(email, lang, confirm, unsubscribe) {
      calls.push("SMTP");
      if (fail === "smtp") throw new NewsletterError("provider_unavailable");
      sends.push({ email, lang, confirm, unsubscribe });
    },
    async update(email, body, exists) {
      calls.push("UPDATE");
      if (fail === "create-timeout" && !exists) {
        contacts.set(email, {
          emailBlacklisted: false,
          listIds: body.listIds as number[],
        });
        throw new NewsletterError("provider_unavailable");
      }
      if (fail === "update") {
        throw new NewsletterError("provider_unavailable", 503, 7200);
      }
      writes.push({ email, body, exists });
      assert(body.emailBlacklisted !== false, "must never clear blacklist");
      const c = contacts.get(email) || { emailBlacklisted: false, listIds: [] };
      if (body.emailBlacklisted === true) c.emailBlacklisted = true;
      c.listIds = [
        ...new Set([...c.listIds, ...(body.listIds as number[] || [])]),
      ].filter((id) => !(body.unlinkListIds as number[] || []).includes(id));
      contacts.set(email, c);
    },
    async check() {
      calls.push("CHECK");
      return { status: 200, listIds: [3, 4] };
    },
  };
  const service = newsletterService(
    store,
    provider,
    () => time,
    (email) => digest("test-only-stable-unsubscribe:" + email),
  );
  return {
    rows,
    contacts,
    paid,
    subscriptions,
    sends,
    writes,
    calls,
    store,
    provider,
    service,
    advance(ms: number) {
      time = new Date(+time + ms);
    },
    setFail(v: string) {
      fail = v;
    },
    setAllow(v: boolean) {
      allow = v;
    },
    setDbFail() {
      dbFail = true;
    },
  };
}
const email = "person@example.test";
Deno.test("newsletter DOI only: no contacts before confirmation, hashed tokens and idempotent parallel subscribe", async () => {
  const f = fixture();
  await Promise.all([
    f.service.subscribe(email, "en"),
    f.service.subscribe(email, "en"),
  ]);
  equal(f.sends.length, 1);
  equal(f.writes.length, 0);
  const r = f.rows.get(email)!;
  equal(r.status, "pending");
  assert(r.confirm_hash !== f.sends[0].confirm);
  equal(r.confirm_hash, await digest(f.sends[0].confirm));
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.rows.get(email)!.status, "confirmed");
  equal(f.contacts.get(email)!.listIds, [3]);
  equal(f.calls.slice(-2), ["GET", "UPDATE"]);
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.writes.length, 1);
});
Deno.test("newsletter expired pending may request one new DOI after 24h, old confirm invalid and old unsubscribe durable", async () => {
  const f = fixture();
  await f.service.subscribe(email, "de");
  const old = f.sends[0];
  f.advance(86400001);
  await rejects(
    () => f.service.act("confirm", old.confirm),
    "invalid_or_expired_token",
  );
  await Promise.all([
    f.service.subscribe(email, "en"),
    f.service.subscribe(email, "en"),
  ]);
  equal(f.sends.length, 2);
  equal(f.sends[1].lang, "de");
  assert(old.confirm !== f.sends[1].confirm);
  equal(old.unsubscribe, f.sends[1].unsubscribe);
  await rejects(
    () => f.service.act("confirm", old.confirm),
    "invalid_or_expired_token",
  );
  f.advance(400 * 86400000);
  await f.service.act("unsubscribe", old.unsubscribe);
  equal(f.rows.get(email)!.status, "unsubscribed");
  await f.service.subscribe(email, "de");
  equal(f.sends.length, 2);
});
Deno.test("newsletter SMTP failure is not success; no immediate retry, fresh DOI after full cooldown", async () => {
  const f = fixture();
  f.setFail("smtp");
  await rejects(() => f.service.subscribe(email, "de"), "unavailable");
  equal(f.rows.get(email)!.status, "pending");
  await rejects(() => f.service.subscribe(email, "de"), "unavailable");
  f.advance(86400001);
  f.setFail("");
  await f.service.subscribe(email, "en");
  equal(f.sends.length, 1);
});
Deno.test("newsletter unsubscribe survives provider failure, sync later blacklists, purchase and signup cannot restore", async () => {
  const f = fixture();
  await f.service.subscribe(email, "en");
  await f.service.act("confirm", f.sends[0].confirm);
  f.setFail("update");
  await f.service.act("unsubscribe", f.sends[0].unsubscribe);
  equal(f.rows.get(email)!.status, "unsubscribed");
  assert(f.rows.get(email)!.attempts > 0);
  f.paid.add(email);
  await f.service.subscribe(email, "de");
  equal(f.sends.length, 1);
  await rejects(
    () => f.service.act("confirm", f.sends[0].confirm),
    "subscription_suppressed",
  );
  f.setFail("");
  f.advance(7200001);
  await f.service.worker();
  equal(f.contacts.get(email)!.emailBlacklisted, true);
  equal(f.contacts.get(email)!.listIds, []);
});
Deno.test("newsletter paid/unpaid transitions update both list memberships in one PUT, preserve unrelated lists", async () => {
  const f = fixture();
  f.contacts.set(email, { emailBlacklisted: false, listIds: [99] });
  await f.service.subscribe(email, "de");
  f.paid.add(email);
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.writes[0], {
    email,
    body: { listIds: [4], unlinkListIds: [3] },
    exists: true,
  });
  equal(f.contacts.get(email)!.listIds, [99, 4]);
  f.paid.delete(email);
  f.advance(300001);
  await f.service.worker();
  equal(f.contacts.get(email)!.listIds, [99, 3]);
});
for (const mode of ["blacklisted", "list-unsubscribed", "deleted", "removed"]) {
  Deno.test("newsletter provider suppression is sticky: " + mode, async () => {
    const f = fixture();
    await f.service.subscribe(email, "en");
    await f.service.act("confirm", f.sends[0].confirm);
    if (mode === "deleted") f.contacts.delete(email);
    if (mode === "removed") {
      f.contacts.set(email, { emailBlacklisted: false, listIds: [99] });
    }
    if (mode === "blacklisted") f.contacts.get(email)!.emailBlacklisted = true;
    if (mode === "list-unsubscribed") {
      f.contacts.get(email)!.listUnsubscribed = [4];
    }
    f.advance(300001);
    await f.service.worker();
    equal(f.rows.get(email)!.status, "unsubscribed");
    f.paid.add(email);
    await f.service.subscribe(email, "de");
    equal(f.sends.length, 1);
    if (mode === "deleted") equal(f.contacts.has(email), false);
  });
}
Deno.test("newsletter existing Brevo block prevents even DOI, without contact mutation", async () => {
  const f = fixture();
  f.contacts.set(email, { emailBlacklisted: true, listIds: [3] });
  await f.service.subscribe(email, "de");
  equal(f.sends.length, 0);
  equal(f.writes.length, 0);
  equal(f.rows.get(email)!.status, "unsubscribed");
});
Deno.test("newsletter provider 429/failure persists global backoff; later runs do not retry immediately", async () => {
  const f = fixture();
  await f.service.subscribe(email, "en");
  f.setFail("get");
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.rows.get(email)!.status, "confirmed");
  const calls = f.calls.length;
  await f.service.worker();
  equal(f.calls.length, calls);
  f.setFail("");
  f.advance(7200001);
  await f.service.worker();
  equal(f.contacts.get(email)!.listIds, [3]);
});
Deno.test("newsletter invalid tokens cause no provider access or DB mutation", async () => {
  const f = fixture();
  await rejects(
    () => f.service.act("confirm", "f".repeat(64)),
    "invalid_or_expired_token",
  );
  await rejects(
    () => f.service.act("unsubscribe", "f".repeat(64)),
    "invalid_or_expired_token",
  );
  equal(f.calls, []);
  equal(f.rows.size, 0);
});
const pub = "sb_publishable_OAzhy63__bAdBHq7H7NqUA_RqxB_qhc";
function handler(f: ReturnType<typeof fixture>) {
  return createNewsletterHandler({
    store: f.store,
    provider: f.provider,
    cronSecret: "test-secret",
    hashSecret: "test-hash",
  });
}
function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://example.test/newsletter", {
    method: "POST",
    headers: {
      origin: "https://geld-kompass.com",
      apikey: pub,
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
Deno.test("newsletter read-only provider-check requires cron secret, no DB, no public action bypass", async () => {
  const f = fixture();
  f.setDbFail();
  const h = handler(f);
  const response = await h(
    request({ action: "provider-check" }, { "x-cron-secret": "test-secret" }),
  );
  equal(response.status, 200);
  equal(await response.json(), { status: 200, listIds: [3, 4] });
  equal(f.calls, ["CHECK"]);
  equal((await h(request({ action: "provider-check" }))).status, 400);
  equal(
    (await h(
      request({ action: "provider-check" }, { "x-cron-secret": "wrong" }),
    )).status,
    401,
  );
  equal(
    (await h(
      new Request("https://example.test/newsletter?action=confirm&token=x"),
    )).status,
    405,
  );
});
Deno.test("newsletter HTTP contract, CORS, explicit consent, fail-closed rates and database", async () => {
  const f = fixture(),
    h = handler(f),
    input = { action: "subscribe", email, lang: "en", consent: true };
  equal((await h(request({ ...input, consent: false }))).status, 400);
  equal((await h(request(input, { origin: "https://evil.test" }))).status, 403);
  equal((await h(request(input, { apikey: "wrong" }))).status, 401);
  f.setAllow(false);
  equal((await h(request(input))).status, 429);
  equal(f.sends.length, 0);
  f.setAllow(true);
  const r = await h(request(input));
  equal(r.status, 200);
  equal(await r.json(), { ok: true });
  f.setDbFail();
  const failed = await h(request(input));
  equal(failed.status, 503);
  equal(await failed.json(), { error: "unavailable" });
});
Deno.test("newsletter request bodies are bounded even without content-length", async () => {
  const f = fixture(), h = handler(f);
  equal((await h(request({ x: "a".repeat(3000) }))).status, 413);
  equal(f.calls, []);
  const req = new Request("https://example.test/newsletter", {
    method: "POST",
    headers: { apikey: pub, origin: "https://geld-kompass.com" },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
      },
    }),
  });
  equal((await h(req)).status, 408);
  equal(f.calls, []);
});
Deno.test("newsletter Brevo adapter sends fragment links, atomic update and never clears blacklist", async () => {
  const calls: {
    url: string;
    method: string;
    body: Record<string, unknown>;
  }[] = [];
  const provider = brevoNewsletter(
    "fake-key",
    "Geld-Kompass <kontakt@example.test>",
    async (input, init) => {
      calls.push({
        url: String(input),
        method: String(init?.method),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      });
      return new Response(null, { status: 204 });
    },
    "contacts-only",
  );
  await provider.send(email, "en", "a".repeat(64), "b".repeat(64));
  assert(
    String(calls[0].body.textContent).includes(
      "#confirm=" + "a".repeat(64) + "&lang=en",
    ),
  );
  assert(
    String(calls[0].body.textContent).includes(
      "#unsubscribe=" + "b".repeat(64) + "&lang=en",
    ),
  );
  await provider.update(email, { listIds: [4], unlinkListIds: [3] }, true);
  equal(calls[1].method, "PUT");
  equal(calls[1].body, { listIds: [4], unlinkListIds: [3] });
});
Deno.test("newsletter provider check exposes only safe list IDs/status/error codes", async () => {
  for (const code of ["permission_denied", "secret contact@example.test"]) {
    const provider = brevoNewsletter(
      "fake",
      "fake",
      async () =>
        Response.json(
          { code, message: "secret key and contact@example.test" },
          { status: 403 },
        ),
      "contacts-only",
    );
    equal(await provider.check(), {
      status: 403,
      listIds: [],
      error: { code: code === "permission_denied" ? code : "provider_error" },
    });
  }
  const p = brevoNewsletter(
    "fake",
    "fake",
    async () =>
      Response.json({
        lists: [{ id: 3, name: "private" }, { id: 4 }, { id: 99 }],
        count: 3,
      }),
    "contacts-only",
  );
  equal(await p.check(), { status: 200, listIds: [3, 4] });
});
Deno.test("newsletter adapter 429 never retries, respects bounded Retry-After, malformed contacts fail closed", async () => {
  let calls = 0;
  const p = brevoNewsletter("fake", "fake", async () => {
    calls++;
    return Response.json({ code: "too_many_requests" }, {
      status: 429,
      headers: { "Retry-After": "7200" },
    });
  }, "contacts-only");
  try {
    await p.contact(email);
    throw Error("expected error");
  } catch (e) {
    assert(e instanceof NewsletterError);
    equal(e.retrySeconds, 7200);
  }
  equal(calls, 1);
  const malformed = brevoNewsletter(
    "fake",
    "fake",
    async () => Response.json({ listIds: [3] }),
    "contacts-only",
  );
  await rejects(() => malformed.contact(email), "provider_unavailable");
});

Deno.test("newsletter ambiguous successful create then deletion never recreates, creation intention commits first", async () => {
  const f = fixture();
  await f.service.subscribe(email, "en");
  f.setFail("create-timeout");
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.rows.get(email)!.create_attempted, true);
  equal(f.rows.get(email)!.synced_at, null);
  assert(f.contacts.has(email));
  f.contacts.delete(email);
  f.advance(7200001);
  f.setFail("");
  await f.service.worker();
  equal(f.rows.get(email)!.status, "unsubscribed");
  equal(f.contacts.has(email), false);
});
Deno.test("newsletter confirm returns suppression after provider check, not a false success", async () => {
  const f = fixture();
  await f.service.subscribe(email, "en");
  f.contacts.set(email, { emailBlacklisted: true, listIds: [] });
  await rejects(
    () => f.service.act("confirm", f.sends[0].confirm),
    "subscription_suppressed",
  );
  equal(f.rows.get(email)!.status, "unsubscribed");
});
Deno.test("newsletter contact key is mandatory and never falls back to SMTP key", async () => {
  const calls: { key: string; path: string }[] = [];
  const transport: typeof fetch = async (input, init) => {
    calls.push({
      key: new Headers(init?.headers).get("api-key") || "",
      path: String(input),
    });
    return Response.json({ emailBlacklisted: false, listIds: [] });
  };
  const missing = brevoNewsletter(
    "SMTP-only",
    "kontakt@example.test",
    transport,
  );
  await rejects(() => missing.contact(email), "unavailable");
  await rejects(() => missing.check(), "unavailable");
  equal(calls.length, 0);
  const provider = brevoNewsletter(
    "SMTP-only",
    "kontakt@example.test",
    transport,
    "CONTACTS-only",
  );
  await provider.contact(email);
  await provider.send(email, "en", "a", "b");
  equal(calls.map((c) => c.key), ["CONTACTS-only", "SMTP-only"]);
});
Deno.test("newsletter recurring paid proof, zero coupon and trial absence; failed invoice read prevents downgrade", async () => {
  const f = fixture();
  f.subscriptions.set(email, ["sub_123"]);
  let paid = true, failed = false;
  f.provider.paidSubscription = async () => {
    if (failed) throw new NewsletterError("payment_proof_unavailable");
    return paid;
  };
  await f.service.subscribe(email, "en");
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.contacts.get(email)!.listIds, [4]);
  failed = true;
  f.advance(300001);
  await rejects(() => f.service.worker(), "provider_unavailable");
  equal(f.contacts.get(email)!.listIds, [4]);
  failed = false;
  paid = false;
  f.advance(3600001);
  await f.service.worker();
  equal(f.contacts.get(email)!.listIds, [3]);
});
Deno.test("newsletter Stripe invoices require matching subscription, actual amount, paid and matching live mode", async () => {
  for (
    const [invoice, expected] of [
      [{
        status: "paid",
        amount_paid: 499,
        livemode: true,
        subscription: "sub_123",
      }, true],
      [{
        status: "paid",
        amount_paid: 499,
        livemode: true,
        parent: { subscription_details: { subscription: "sub_123" } },
      }, true],
      [{
        status: "paid",
        amount_paid: 0,
        livemode: true,
        subscription: "sub_123",
      }, false],
      [{
        status: "open",
        amount_paid: 499,
        livemode: true,
        subscription: "sub_123",
      }, false],
      [{
        status: "paid",
        amount_paid: 499,
        livemode: false,
        subscription: "sub_123",
      }, false],
      [{
        status: "paid",
        amount_paid: 499,
        livemode: true,
        subscription: "sub_other",
      }, false],
    ] as const
  ) {
    const proof = stripeNewsletterProof(
      "rk_live_fake",
      async () => Response.json({ data: [invoice], has_more: false }),
    );
    equal(await proof("sub_123"), expected);
  }
  const forbidden = stripeNewsletterProof(
    "rk_live_fake",
    async () => new Response(null, { status: 403 }),
  );
  await rejects(() => forbidden("sub_123"), "payment_proof_unavailable");
  const truncated = stripeNewsletterProof(
    "rk_live_fake",
    async () => Response.json({ data: [], has_more: true }),
  );
  await rejects(() => truncated("sub_123"), "payment_proof_unavailable");
});

Deno.test("newsletter existing first membership update with ambiguous success cannot restore manual list removal", async () => {
  const f = fixture();
  f.contacts.set(email, { emailBlacklisted: false, listIds: [99] });
  const original = f.provider.update;
  f.provider.update = async (...args) => {
    await original(...args);
    throw new NewsletterError("provider_unavailable");
  };
  await f.service.subscribe(email, "en");
  await f.service.act("confirm", f.sends[0].confirm);
  equal(f.rows.get(email)!.create_attempted, true);
  equal(f.rows.get(email)!.synced_at, null);
  f.contacts.get(email)!.listIds = [99];
  f.provider.update = original;
  f.advance(7200001);
  await f.service.worker();
  equal(f.rows.get(email)!.status, "unsubscribed");
  equal(f.contacts.get(email)!.listIds, [99]);
});
