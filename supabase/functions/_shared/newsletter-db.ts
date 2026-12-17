import type postgres from "npm:postgres@3.4.5";
import { NewsletterError, NewsletterStore, Subscriber } from "./newsletter.ts";
export function pgNewsletterStore(
  db: ReturnType<typeof postgres>,
): NewsletterStore {
  return {
    async transaction(fn) {
      return await db.begin(async (tx) => {
        const adapter = {
          async get(email: string) {
            const [r] =
              await tx`select email,lang,status,confirm_hash,unsubscribe_hash,confirm_until,unsubscribe_until,create_attempted,confirmed_at,synced_at,next_attempt_at,attempts from newsletter_private.subscribers where email=${email} for update`;
            return (r as Subscriber) || null;
          },
          async insert(r: Subscriber) {
            const result =
              await tx`insert into newsletter_private.subscribers ${
                tx(r)
              } on conflict(email) do nothing returning email`;
            return result.length === 1;
          },
          async save(r: Subscriber) {
            await tx`update newsletter_private.subscribers set ${
              tx(r)
            } where email=${r.email}`;
          },
          async byToken(hash: string, action: "confirm" | "unsubscribe") {
            const rows = action === "confirm"
              ? await tx`select email,lang,status,confirm_hash,unsubscribe_hash,confirm_until,unsubscribe_until,create_attempted,confirmed_at,synced_at,next_attempt_at,attempts from newsletter_private.subscribers where confirm_hash=${hash} for update`
              : await tx`select email,lang,status,confirm_hash,unsubscribe_hash,confirm_until,unsubscribe_until,create_attempted,confirmed_at,synced_at,next_attempt_at,attempts from newsletter_private.subscribers where unsubscribe_hash=${hash} for update`;
            return (rows[0] as Subscriber) || null;
          },
          async due(email?: string) {
            const [r] =
              await tx`select email,lang,status,confirm_hash,unsubscribe_hash,confirm_until,unsubscribe_until,create_attempted,confirmed_at,synced_at,next_attempt_at,attempts from newsletter_private.subscribers where (${
                email || null
              }::text is null or email=${
                email || null
              }) and status<>'pending' and next_attempt_at<=now() order by next_attempt_at,email limit 1 for update skip locked`;
            return (r as Subscriber) || null;
          },
          async paid(email: string) {
            const [r] =
              await tx`select newsletter_private.is_paying_customer(${email}) as paid`;
            if (typeof r?.paid !== "boolean") {
              throw new NewsletterError("unavailable");
            }
            return r.paid;
          },
          async subscriptions(email: string) {
            const rows =
              await tx`select s.stripe_subscription_id from billing.subscriptions s left join auth.users u on u.id=s.user_id
     where s.status='active' and s.current_period_end>now() and (lower(s.claim_email)=${email} or lower(u.email)=${email})
     order by s.current_period_end desc limit 3`;
            // Do not downgrade on incomplete evidence; preserve previous membership.
            if (rows.length > 2) {
              throw new NewsletterError("payment_proof_unavailable");
            }
            return rows.map((r) => String(r.stripe_subscription_id));
          },
          async limited(key: string, seconds: number, maximum: number) {
            const [r] =
              await tx`select billing.hit(${key},${seconds}) as count`;
            const value = r?.count;
            if (
              !((typeof value === "number") ||
                (typeof value === "string" && /^\d+$/.test(value))) ||
              !Number.isSafeInteger(Number(value)) || Number(value) < 1
            ) throw new NewsletterError("unavailable");
            return Number(value) <= maximum;
          },
          async pause(until?: Date) {
            // Global lock serializes provider work and persistent 429 admission. Workers
            // never hold this lock while waiting for a subscriber locked by another worker.
            const [r] = until
              ? await tx`update newsletter_private.control set provider_after=greatest(provider_after,${until}) where id=1 returning provider_after`
              : await tx`select provider_after from newsletter_private.control where id=1 for update`;
            if (!r) throw new NewsletterError("unavailable");
            return r.provider_after as Date;
          },
        };
        return await fn(adapter);
      }) as Awaited<ReturnType<typeof fn>>;
    },
  };
}
