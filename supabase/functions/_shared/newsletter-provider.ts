import { buildMailProviderRequest } from "./whitelabel-email.ts";
import {
  Contact,
  digest,
  NewsletterError,
  NewsletterProvider,
} from "./newsletter.ts";
export function brevoNewsletter(
  key: string,
  from: string,
  transport: typeof fetch = fetch,
  contactsKey = "",
  paymentProof?: (id: string) => Promise<boolean>,
): NewsletterProvider {
  async function call(path: string, method = "GET", body?: unknown) {
    const requestKey = path.startsWith("smtp/") ? key : contactsKey;
    if (!requestKey) throw new NewsletterError("unavailable");
    try {
      return await transport("https://api.brevo.com/v3/" + path, {
        method,
        headers: {
          "api-key": requestKey,
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
    } catch {
      throw new NewsletterError("provider_unavailable");
    }
  }
  function failure(r: Response): never {
    const raw = r.headers.get("retry-after") || "";
    const delay = /^\d+$/.test(raw)
      ? Number(raw)
      : Math.ceil((Date.parse(raw) - Date.now()) / 1000);
    void r.body?.cancel();
    throw new NewsletterError(
      "provider_unavailable",
      503,
      Math.min(86400, Math.max(3600, Number.isFinite(delay) ? delay : 3600)),
    );
  }
  async function json(r: Response): Promise<Record<string, unknown>> {
    // Provider bodies may contain personal data; never log or propagate them.
    const reader = r.body?.getReader();
    if (!reader) throw new NewsletterError("provider_unavailable");
    let bytes = new Uint8Array(0);
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        if (bytes.length + part.value.length > 262144) throw Error();
        const next = new Uint8Array(bytes.length + part.value.length);
        next.set(bytes);
        next.set(part.value, bytes.length);
        bytes = next;
      }
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new NewsletterError("provider_unavailable");
    } finally {
      await reader.cancel().catch(() => {});
    }
  }
  return {
    paidSubscription: paymentProof,
    async contact(email) {
      const r = await call("contacts/" + encodeURIComponent(email));
      if (r.status === 404) {
        await r.body?.cancel();
        return null;
      }
      if (!r.ok) failure(r);
      const c = await json(r);
      if (
        typeof c.emailBlacklisted !== "boolean" || !Array.isArray(c.listIds) ||
        !c.listIds.every(Number.isInteger) ||
        (c.listUnsubscribed !== undefined &&
          (!Array.isArray(c.listUnsubscribed) ||
            !c.listUnsubscribed.every(Number.isInteger)))
      ) throw new NewsletterError("provider_unavailable");
      return c as Contact;
    },
    async update(email, body, exists) {
      const r = await call(
        exists ? "contacts/" + encodeURIComponent(email) : "contacts",
        exists ? "PUT" : "POST",
        body,
      );
      if (!r.ok) failure(r);
      await r.body?.cancel();
    },
    async send(email, lang, confirm, unsubscribe) {
      const de = lang === "de";
      const url = (action: string, t: string) =>
        `https://geld-kompass.com/newsletter/#${action}=${t}&lang=${lang}`;
      const mail = buildMailProviderRequest({
        brevoKey: key,
        from,
        to: email,
        eventKey: "newsletter-doi-" + await digest(confirm),
        subject: de
          ? "Newsletter-Anmeldung bestätigen"
          : "Confirm your newsletter subscription",
        text: de
          ? `Bitte bestätige deine freiwillige Newsletter-Anmeldung innerhalb von 24 Stunden:\n${
            url("confirm", confirm)
          }\n\nOhne Bestätigung erhältst du keinen Newsletter. Falls du dich nicht angemeldet hast, ignoriere diese Nachricht oder sperre weitere Anmeldungen:\n${
            url("unsubscribe", unsubscribe)
          }`
          : `Please confirm your optional newsletter subscription within 24 hours:\n${
            url("confirm", confirm)
          }\n\nYou will receive no newsletter without confirmation. If you did not sign up, ignore this message or prevent further subscriptions:\n${
            url("unsubscribe", unsubscribe)
          }`,
      });
      if (!mail) throw new NewsletterError("unavailable");
      const r = await call("smtp/email", "POST", JSON.parse(mail.body));
      if (!r.ok) failure(r);
      await r.body?.cancel();
    },
    async check() {
      const r = await call("contacts/lists?limit=50&offset=0");
      if (!r.ok) {
        const status = r.status;
        let code = "provider_error";
        try {
          const body = await json(r);
          if (
            typeof body.code === "string" &&
            [
              "permission_denied",
              "unauthorized",
              "forbidden",
              "ip_restriction",
              "ip_restricted",
              "ip_not_authorized",
              "key_not_found",
              "insufficient_scope",
              "access_denied",
              "too_many_requests",
            ].includes(body.code)
          ) code = body.code;
        } catch { /* sanitized fallback */ }
        return { status, listIds: [], error: { code } };
      }
      const body = await json(r);
      if (!Array.isArray(body.lists)) {
        throw new NewsletterError("provider_unavailable");
      }
      return {
        status: r.status,
        listIds: [3, 4].filter((id) =>
          (body.lists as { id: number }[]).some((l) => l.id === id)
        ),
      };
    },
  };
}
