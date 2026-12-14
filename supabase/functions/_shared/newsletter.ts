/** Private consent state. No provider operation may turn a suppression off. */
export type Subscriber = {
  email: string;
  lang: "de" | "en";
  status: "pending" | "confirmed" | "unsubscribed";
  confirm_hash: string;
  unsubscribe_hash: string;
  confirm_until: Date;
  unsubscribe_until: Date | null;
  create_attempted: boolean;
  confirmed_at: Date | null;
  synced_at: Date | null;
  next_attempt_at: Date;
  attempts: number;
};
export interface NewsletterTx {
  get(email: string): Promise<Subscriber | null>;
  insert(row: Subscriber): Promise<boolean>;
  save(row: Subscriber): Promise<void>;
  byToken(
    hash: string,
    action: "confirm" | "unsubscribe",
  ): Promise<Subscriber | null>;
  due(email?: string): Promise<Subscriber | null>;
  paid(email: string): Promise<boolean>;
  subscriptions(email: string): Promise<string[]>;
  limited(key: string, seconds: number, maximum: number): Promise<boolean>;
  pause(until?: Date): Promise<Date>;
}
export interface NewsletterStore {
  transaction<T>(fn: (tx: NewsletterTx) => Promise<T>): Promise<T>;
}
export type Contact = {
  emailBlacklisted: boolean;
  listIds: number[];
  listUnsubscribed?: number[];
};
export interface NewsletterProvider {
  contact(email: string): Promise<Contact | null>;
  send(
    email: string,
    lang: "de" | "en",
    confirm: string,
    unsubscribe: string,
  ): Promise<void>;
  update(
    email: string,
    body: Record<string, unknown>,
    exists: boolean,
  ): Promise<void>;
  paidSubscription?(id: string): Promise<boolean>;
  check(): Promise<
    { status: number; listIds: number[]; error?: { code: string } }
  >;
}
export class NewsletterError extends Error {
  constructor(
    public code: string,
    public status = 503,
    public retrySeconds = 3600,
  ) {
    super(code);
  }
}
export async function digest(value: string): Promise<string> {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function privateHash(
  secret: string,
  value: string,
): Promise<string> {
  if (!secret) throw new NewsletterError("unavailable");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
function token(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(32)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export function suppressed(c: Contact): boolean {
  return c.emailBlacklisted ||
    !!c.listUnsubscribed?.some((id) => id === 3 || id === 4);
}
export function newsletterService(
  store: NewsletterStore,
  provider: NewsletterProvider,
  now: () => Date,
  unsubscribeToken: (email: string) => Promise<string>,
) {
  async function subscribe(email: string, lang: "de" | "en") {
    const confirm = token(),
      unsubscribe = await unsubscribeToken(email),
      time = now();
    const row: Subscriber = {
      email,
      lang,
      status: "pending",
      confirm_hash: await digest(confirm),
      unsubscribe_hash: await digest(unsubscribe),
      confirm_until: new Date(+time + 86400000),
      unsubscribe_until: null,
      create_attempted: false,
      confirmed_at: null,
      synced_at: null,
      next_attempt_at: time,
      attempts: 0,
    };
    // Reserve BEFORE SMTP: duplicate requests and ambiguous timeouts never resend.
    // Pending reservations can only be renewed after their full 24h expiry.
    const reserved = await store.transaction(async (tx) => {
      const paused = +await tx.pause() > +time;
      const existing = await tx.get(email);
      if (!existing) {
        if (paused) throw new NewsletterError("unavailable");
        return await tx.insert(row);
      }
      if (existing.status !== "pending") return false;
      if (+existing.confirm_until > +time) {
        if (existing.attempts > 0) throw new NewsletterError("unavailable");
        return false;
      }
      // At most one fresh DOI per address per 24h. Row lock makes replacement
      // atomic. Never replace a confirmed consent or a suppression tombstone.
      // Keep every previously issued unsubscribe link valid on pending renewal.
      // Old unsubscribe URLs remain valid even if infrastructure credentials rotate.
      // Do not send a new DOI with an unresolvable unsubscribe token after rotation.
      if (row.unsubscribe_hash !== existing.unsubscribe_hash) {
        throw new NewsletterError("unavailable");
      }
      row.unsubscribe_hash = existing.unsubscribe_hash;
      row.lang = existing.lang; // Original immutable consent language/text.
      if (paused) throw new NewsletterError("unavailable");
      await tx.save(row);
      return true;
    });
    if (!reserved) return;
    try {
      const existing = await provider.contact(email);
      if (existing && suppressed(existing)) {
        await store.transaction(async (tx) => {
          const r = await tx.get(email);
          if (r) {
            r.status = "unsubscribed";
            await tx.save(r);
          }
        });
        return;
      }
      await store.transaction(async (tx) => {
        const current = await tx.get(email);
        if (
          !current || current.status !== "pending" ||
          current.confirm_hash !== row.confirm_hash
        ) return;
        await provider.send(email, row.lang, confirm, unsubscribe);
      });
    } catch (e) {
      await store.transaction(async (tx) => {
        await tx.pause(
          new Date(
            +time +
              (e instanceof NewsletterError ? e.retrySeconds : 3600) * 1000,
          ),
        );
        const r = await tx.get(email);
        if (r) {
          r.attempts++;
          r.next_attempt_at = new Date(+time + 86400000);
          await tx.save(r);
        }
      });
      throw new NewsletterError("unavailable");
    }
  }
  async function act(action: "confirm" | "unsubscribe", raw: string) {
    const hash = await digest(raw), time = now();
    const email = await store.transaction(async (tx) => {
      const r = await tx.byToken(hash, action);
      if (!r || (action === "confirm" && +r.confirm_until <= +time)) {
        throw new NewsletterError("invalid_or_expired_token", 400);
      }
      if (action === "unsubscribe") {
        r.status = "unsubscribed";
        r.next_attempt_at = time;
      } else if (r.status === "unsubscribed") {
        throw new NewsletterError("subscription_suppressed", 409);
      } else {
        r.status = "confirmed";
        r.confirmed_at ??= time;
        r.next_attempt_at = time;
      }
      await tx.save(r);
      return r.email;
    });
    // Consent commits first. Provider failure must never roll back an unsubscribe.
    try {
      await worker(email);
    } catch { /* durable due row remains queued */ }
    if (action === "confirm") {
      const r = await store.transaction((tx) => tx.get(email));
      if (r?.status === "unsubscribed") {
        throw new NewsletterError("subscription_suppressed", 409);
      }
    }
  }
  async function worker(email?: string) {
    let processed = 0;
    const started = Date.now();
    type Result = "done" | "stop" | "failed" | { create: string };
    async function process(
      tx: NewsletterTx,
      r: Subscriber,
      allowCreate = false,
    ): Promise<Result> {
      const time = now();
      try {
        const c = await provider.contact(r.email);
        if (
          (c && suppressed(c)) ||
          (!c && (r.synced_at || (r.create_attempted && !allowCreate))) ||
          ((r.synced_at || (r.create_attempted && !allowCreate)) && c &&
            !c.listIds.includes(3) && !c.listIds.includes(4))
        ) r.status = "unsubscribed";
        if (r.status === "unsubscribed") {
          if (c) {
            await provider.update(r.email, {
              emailBlacklisted: true,
              unlinkListIds: [3, 4],
            }, true);
          }
        } else {
          if (!r.synced_at && !r.create_attempted && !allowCreate) {
            // Commit the first membership intention BEFORE any remote activation.
            // After a crash or timeout, a missing contact/membership suppresses.
            r.create_attempted = true;
            r.next_attempt_at = new Date(+time + 600000);
            await tx.save(r);
            return { create: r.email };
          }
          let paid = await tx.paid(r.email);
          if (!paid) {
            const subscriptions = await tx.subscriptions(r.email);
            if (subscriptions.length && !provider.paidSubscription) {
              throw new NewsletterError("payment_proof_unavailable");
            }
            for (const id of subscriptions) {
              if (await provider.paidSubscription!(id)) {
                paid = true;
                break;
              }
            }
          }
          const target = paid ? 4 : 3;
          if (!c) {
            await provider.update(r.email, {
              email: r.email,
              listIds: [target],
              updateEnabled: false,
            }, false);
          } else if (
            !c.listIds.includes(target) ||
            c.listIds.includes(target === 3 ? 4 : 3)
          ) {
            await provider.update(r.email, {
              listIds: [target],
              unlinkListIds: [target === 3 ? 4 : 3],
            }, true);
          }
        }
        r.synced_at = time;
        r.attempts = 0;
        r.next_attempt_at = new Date(
          +time + (r.status === "unsubscribed" ? 86400000 : 300000),
        );
        await tx.save(r);
        return "done";
      } catch (e) {
        r.attempts = Math.min(r.attempts + 1, 20);
        const seconds = Math.max(
          e instanceof NewsletterError ? e.retrySeconds : 3600,
          Math.min(86400, 300 * 2 ** Math.min(r.attempts, 8)),
        );
        r.next_attempt_at = new Date(+time + seconds * 1000);
        await tx.save(r);
        await tx.pause(r.next_attempt_at);
        return "failed";
      }
    }
    // Each provider call is bounded; at most two subscription proofs per row.
    // Stop admitting rows after five seconds (one in-flight row may finish).
    while (processed < (email ? 1 : 10) && Date.now() - started < 5000) {
      let result: Result = await store.transaction(async (tx) => {
        if (+await tx.pause() > +now()) return "stop";
        const r = await tx.due(email);
        return r ? await process(tx, r) : "stop";
      });
      if (typeof result === "object") {
        const address = result.create;
        result = await store.transaction(async (tx) => {
          if (+await tx.pause() > +now()) return "stop";
          const r = await tx.get(address);
          // An unsubscribe between reservation and creation wins unconditionally.
          if (
            !r || r.status !== "confirmed" || !r.create_attempted || r.synced_at
          ) return "stop";
          return await process(tx, r, true);
        });
      }
      if (result === "failed") {
        throw new NewsletterError("provider_unavailable");
      }
      if (result === "stop") break;
      processed++;
    }
    return { ok: true, processed };
  }
  return { subscribe, act, worker };
}
