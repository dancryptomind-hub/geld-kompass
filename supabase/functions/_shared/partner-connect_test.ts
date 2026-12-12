import { assertEquals, assert, assertRejects } from "jsr:@std/assert@1";
import { ConnectError, createOnboardingLink, createRecipientAccount, readiness, type StripeFetch } from "./partner-connect.ts";

const rec = (status = 200, json: Record<string, unknown> = { id: "acct_test_1", url: "https://connect.stripe.com/setup/x" }) => {
  const calls: { path: string; init: Parameters<StripeFetch>[1] }[] = [];
  const f: StripeFetch = (path, init) => { calls.push({ path, init }); return Promise.resolve({ status, json }); };
  return { f, calls };
};

Deno.test("Connect: Empfänger-Konto wird mit Express-Dashboard, Überweisungs-Fähigkeit und Verantwortung bei uns angelegt", async () => {
  const { f, calls } = rec();
  const id = await createRecipientAccount(f, { email: "p@x.example", name: "Max Müller", country: "DE", kind: "private", lang: "de", partnerId: "pid-1" });
  assertEquals(id, "acct_test_1");
  const c = calls[0]; assertEquals([c.path, c.init.method, c.init.idempotencyKey], ["/v2/core/accounts", "POST", "gk-connect-acct-pid-1"]);
  const b = c.init.body as Record<string, any>;
  assertEquals(b.dashboard, "express");
  assertEquals(b.identity, { country: "de", entity_type: "individual" });
  assertEquals(b.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested, true);
  assertEquals(b.configuration.merchant.capabilities.card_payments.requested, true, "Stripe verlangt card_payments für Überweisungen");
  assertEquals(b.defaults.responsibilities, { fees_collector: "application", losses_collector: "application" });
  assertEquals(b.contact_email, "p@x.example");
  const firm = rec(); await createRecipientAccount(firm.f, { email: "f@x.example", name: "ACME", country: "GB", kind: "company", lang: "en", partnerId: "p2" });
  assertEquals((firm.calls[0].init.body as any).identity, { country: "gb", entity_type: "company" });
});

Deno.test("Connect: Onboarding-Link führt zurück ins Konto in der Sprache des Partners", async () => {
  const { f, calls } = rec();
  assertEquals(await createOnboardingLink(f, "acct_1", "en"), "https://connect.stripe.com/setup/x");
  const b = calls[0].init.body as any;
  assertEquals(b.account, "acct_1"); assertEquals(b.use_case.type, "account_onboarding");
  assertEquals(b.use_case.account_onboarding.configurations, ["merchant", "recipient"], "muss den angelegten Konfigurationen entsprechen");
  assert(b.use_case.account_onboarding.return_url.includes("lang=en"));
});

Deno.test("Connect: Fehler von Stripe werden zu einem klaren Code, nie zu einem stillen Erfolg", async () => {
  const bad = rec(403, { error: { message: "Permission denied" } });
  const e = await assertRejects(() => createRecipientAccount(bad.f, { email: "a@b.c", name: "N", country: "DE", kind: "private", lang: "de", partnerId: "x" }), ConnectError);
  assertEquals((e as ConnectError).code, "connect_account_create_failed");
  await assertRejects(() => createOnboardingLink(rec(500, {}).f, "acct", "de"), ConnectError);
});

Deno.test("Connect: bereit nur mit aktiven Überweisungen UND Auszahlung UND nichts Fehlendem", () => {
  const acct = (t: string, p: string, req?: string) => ({ configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { status: t }, payouts: { status: p } } } } }, requirements: req ? { summary: { minimum_deadline: { status: req } } } : {} });
  assertEquals(readiness(acct("active", "active")).ready, true);
  assertEquals(readiness(acct("active", "pending")).ready, false);
  assertEquals(readiness(acct("pending", "active")).ready, false);
  assertEquals(readiness(acct("active", "active", "currently_due")).ready, false);
  assertEquals(readiness(acct("active", "active", "past_due")).requirements_due, true);
  assertEquals(readiness({}).ready, false);
});

import { coverage } from "./partner-connect.ts";
Deno.test("Connect: Deckung je Währung – genug, zu wenig, andere Währung zählt nicht, kein negatives Guthaben", () => {
  assertEquals(coverage({ eur: 5000 }, "EUR", 2810), { have_minor: 5000, need_minor: 2810, missing_minor: 0, covered: true });
  assertEquals(coverage({ eur: 1000 }, "EUR", 2810).missing_minor, 1810);
  assertEquals(coverage({ eur: 1000 }, "EUR", 1000).covered, true);
  assertEquals(coverage({ eur: 99999 }, "GBP", 2500), { have_minor: 0, need_minor: 2500, missing_minor: 2500, covered: false });
  assertEquals(coverage({ eur: -500 }, "EUR", 100).covered, false);
  assertEquals(coverage({}, "EUR", 1).covered, false);
});
