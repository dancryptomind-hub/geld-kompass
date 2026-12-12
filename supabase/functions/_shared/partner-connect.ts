// Auszahlung der Provision per Stripe Connect (Express, Accounts v2). Alles hinter zwei Schaltern: Umgebung PARTNER_CONNECT_ENABLED=1
// und Konfiguration connect_payouts_enabled. Der Stripe-Zugriff ist austauschbar (Prüfung ohne Netz).
import { sql, stripe, SITE } from "./billing.ts";
import { payoutRoute } from "../../../whitelabel-partner-policy.mjs";

export type StripeFetch = (path: string, init: { method: string; body?: unknown; idempotencyKey?: string }) => Promise<{ status: number; json: Record<string, unknown> }>;

// Kurs für Variante A (immer USD): feste Kurse aus der Konfiguration gehen vor, sonst EZB-Referenzkurs (frankfurter.dev). Ohne Kurs keine Auszahlung.
export async function fxRate(from: string, to: string, fixed: Record<string, unknown> = {}, fetcher: typeof fetch = fetch): Promise<number> {
  if (from === to) return 1;
  const f = Number(fixed[from + to]);
  if (Number.isFinite(f) && f > 0) return f;
  const r = await fetcher(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  const v = Number(j?.rates?.[to]);
  if (!(v > 0)) throw new ConnectError("fx_unavailable");
  return v;
}
export function convertMinor(amountMinor: number, rate: number): number { return Math.round(amountMinor * rate); }

export function connectEnvEnabled(): boolean { return Deno.env.get("PARTNER_CONNECT_ENABLED") === "1"; }
export async function connectActive(): Promise<boolean> {
  if (!connectEnvEnabled()) return false;
  const r = await sql()`select connect_payouts_enabled from billing.whitelabel_partner_config where id='default'`;
  return r[0]?.connect_payouts_enabled === true;
}

export const stripeV2Fetch: StripeFetch = async (path, init) => {
  const key = Deno.env.get("STRIPE_SECRET_KEY") || "";
  const res = await fetch("https://api.stripe.com" + path, {
    method: init.method,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "stripe-version": Deno.env.get("STRIPE_V2_VERSION") || "2026-01-28.clover", ...(init.idempotencyKey ? { "idempotency-key": init.idempotencyKey } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
};

export class ConnectError extends Error { constructor(public code: string, public detail = "", public extra: Record<string, unknown> = {}) { super(code); } }

// Deckung: Überweisungen kommen aus unserem Stripe-Guthaben. Zahlungen von Krypto-Kunden landen dort nicht, dafür muss aufgeladen werden (Top-up).
export function coverage(available: Record<string, number>, currency: string, amountMinor: number) {
  const have = Math.max(0, Math.floor(Number(available[currency.toLowerCase()]) || 0));
  return { have_minor: have, need_minor: amountMinor, missing_minor: Math.max(0, amountMinor - have), covered: have >= amountMinor };
}
export async function stripeAvailableBalance(): Promise<Record<string, number>> {
  const b = await stripe().balance.retrieve();
  const out: Record<string, number> = {};
  for (const a of b.available || []) out[String(a.currency).toLowerCase()] = (out[String(a.currency).toLowerCase()] || 0) + a.amount;
  return out;
}
const must = (r: { status: number; json: Record<string, unknown> }, code: string) => {
  if (r.status >= 300) throw new ConnectError(code, String((r.json.error as Record<string, unknown> | undefined)?.message || r.status).slice(0, 200));
  return r.json;
};

export async function createRecipientAccount(f: StripeFetch, p: { email: string; name: string; country: string; kind: "private" | "company"; lang: "de" | "en"; partnerId: string }) {
  const j = must(await f("/v2/core/accounts", { method: "POST", idempotencyKey: `gk-connect-acct-${p.partnerId}`, body: {
    contact_email: p.email, display_name: p.name.slice(0, 100), dashboard: "express",
    identity: { country: p.country.toLowerCase(), entity_type: p.kind === "company" ? "company" : "individual" },
    // Stripe verlangt für Überweisungen an Konten mit voller Vereinbarung zusätzlich die Fähigkeit card_payments (Fehlermeldung der Sandbox).
    configuration: { merchant: { capabilities: { card_payments: { requested: true } } }, recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
    defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" }, locales: [p.lang === "en" ? "en-GB" : "de-DE"] },
    metadata: { gk_partner: p.partnerId }, include: ["configuration.recipient", "configuration.merchant", "requirements"],
  } }), "connect_account_create_failed");
  return String(j.id);
}
export async function createOnboardingLink(f: StripeFetch, accountId: string, lang: "de" | "en") {
  const back = `${SITE}/konto/?lang=${lang}`;
  const j = must(await f("/v2/core/account_links", { method: "POST", body: { account: accountId, use_case: { type: "account_onboarding", account_onboarding: { configurations: ["merchant", "recipient"], refresh_url: back + "&connect=refresh", return_url: back + "&connect=return" } } } }), "connect_link_failed");
  return String(j.url);
}
// Bereit = Überweisungen an das Konto und Auszahlung auf die Bank sind aktiv und es fehlt nichts mehr.
export function readiness(acct: Record<string, unknown>) {
  const caps = (((acct.configuration as Record<string, unknown> | undefined)?.recipient as Record<string, unknown> | undefined)?.capabilities as Record<string, unknown> | undefined)?.stripe_balance as Record<string, { status?: string }> | undefined;
  const transfers = caps?.stripe_transfers?.status === "active", payouts = caps?.payouts?.status === "active";
  const summary = (((acct.requirements as Record<string, unknown> | undefined)?.summary as Record<string, unknown> | undefined)?.minimum_deadline as Record<string, unknown> | undefined)?.status;
  const due = summary === "currently_due" || summary === "past_due";
  return { transfers_active: transfers, payouts_active: payouts, requirements_due: due, ready: transfers && payouts && !due };
}
export async function retrieveAccount(f: StripeFetch, id: string) {
  return must(await f(`/v2/core/accounts/${id}?include=configuration.recipient&include=requirements`, { method: "GET" }), "connect_account_read_failed");
}

export async function refreshConnect(partnerId: string, f: StripeFetch = stripeV2Fetch) {
  const row = await sql()`select stripe_account_id from billing.whitelabel_partner_connect where partner_id=${partnerId}::uuid`;
  if (!row[0]) return null;
  const rd = readiness(await retrieveAccount(f, String(row[0].stripe_account_id)));
  await sql()`update billing.whitelabel_partner_connect set transfers_active=${rd.transfers_active},payouts_active=${rd.payouts_active},requirements_due=${rd.requirements_due},updated_at=now() where partner_id=${partnerId}::uuid`;
  return rd;
}

// Beleg per Überweisung auszahlen. Gleicher Beleg = gleicher Schlüssel: ein Wiederholen erzeugt nie eine zweite Überweisung.
export async function payStatementViaConnect(statementId: string, byUserId: string, deps: { f?: StripeFetch; fx?: (from: string, to: string) => Promise<number>; balance?: () => Promise<Record<string, number>>; transfer?: (a: { amount: number; currency: string; destination: string; group: string; key: string; meta: Record<string, string> }) => Promise<string | { id: string; reversed?: boolean }> } = {}) {
  const f = deps.f || stripeV2Fetch;
  const rows = await sql()`select s.*, c.stripe_account_id, c.livemode as acct_live from billing.whitelabel_partner_statements s join billing.whitelabel_partner_connect c on c.partner_id=s.partner_id where s.id=${statementId}::uuid`;
  const s = rows[0];
  if (!s) throw new ConnectError("connect_not_set_up");
  if (s.status !== "issued") throw new ConnectError("statement_not_open");
  if (payoutRoute((s.partner_snapshot as Record<string, unknown>)?.country as string) !== "connect") throw new ConnectError("country_not_supported");
  if (s.is_test === false && s.acct_live !== true && Deno.env.get("PARTNER_CONNECT_ALLOW_TEST") !== "1") throw new ConnectError("account_mode_mismatch");
  const rd = await refreshConnect(String(s.partner_id), f);
  if (!rd?.ready) throw new ConnectError("connect_not_ready");
  const amount = Number(s.total_minor);
  if (!(amount > 0)) throw new ConnectError("invalid_amount");
  // Deckung prüfen, bevor Geld bewegt wird. Fehlt Guthaben, bleibt der Beleg offen und wird im Prüfprotokoll vermerkt.
  // Auszahlungswährung: Standard (Variante A) immer USD, mit festgehaltenem Kurs; Variante C ("local") überweist in der Währung des Belegs.
  const cfg = (await sql()`select payout_currency_mode, payout_fx_rates from billing.whitelabel_partner_config where id='default'`)[0] || {};
  const payCur = cfg.payout_currency_mode === "local" ? String(s.currency) : "USD";
  const rate = payCur === String(s.currency) ? 1 : await (deps.fx ? deps.fx(String(s.currency), payCur) : fxRate(String(s.currency), payCur, (cfg.payout_fx_rates || {}) as Record<string, unknown>));
  const payAmount = payCur === String(s.currency) ? amount : convertMinor(amount, rate);
  if (!(payAmount > 0)) throw new ConnectError("invalid_amount");
  const cov = coverage(await (deps.balance || stripeAvailableBalance)(), payCur, payAmount);
  if (!cov.covered) {
    await sql()`insert into billing.whitelabel_partner_audit_log(event_type,partner_id,actor_user_id,details) values('payout_held_insufficient_balance',${String(s.partner_id)}::uuid,${byUserId}::uuid,${JSON.stringify({ statement: s.statement_number, currency: s.currency, ...cov })}::jsonb)`;
    throw new ConnectError("insufficient_balance", "", { currency: payCur, ...cov });
  }
  // Jeder Versuch hat seinen eigenen Schlüssel (Zähler wächst bei jeder Rückbuchung); derselbe Versuch bleibt wiederholbar, ohne doppelt zu zahlen.
  const key = `gk-stmt-${statementId}-a${Number(s.payout_attempt) || 0}`;
  const create = deps.transfer || (async (a) => {
    const t = await stripe().transfers.create({ amount: a.amount, currency: a.currency.toLowerCase(), destination: a.destination, transfer_group: a.group, metadata: a.meta, description: `Provisionsabrechnung ${a.meta.statement_number}` }, { idempotencyKey: a.key });
    return { id: t.id, reversed: t.reversed === true };
  });
  const made = await create({ amount: payAmount, currency: payCur, destination: String(s.stripe_account_id), group: String(s.statement_number), key, meta: { statement_id: statementId, statement_number: String(s.statement_number), statement_currency: String(s.currency), statement_minor: String(amount) } });
  const transferId = typeof made === "string" ? made : made.id;
  if (typeof made !== "string" && made.reversed) throw new ConnectError("transfer_reversed");
  await sql()`select billing.mark_partner_statement_paid(${statementId}::uuid,'connect',${transferId},${byUserId}::uuid,${transferId})`;
  await sql()`update billing.whitelabel_partner_statements set payout_currency=${payCur},payout_amount_minor=${payAmount},payout_fx_rate=${rate} where id=${statementId}::uuid`;
  return { transferId, payCur, payAmount, rate };
}

// Ereignisse von Stripe (Connect-Webhook). Gibt eine kurze Beschreibung zurück, was getan wurde.
export async function applyConnectEvent(ev: { type: string; account?: string; data?: { object?: Record<string, unknown> }; related_object?: { id?: string } }, f: StripeFetch = stripeV2Fetch): Promise<string> {
  const t = ev.type;
  if (t === "transfer.reversed" || t === "transfer.failed") {
    const meta = (ev.data?.object?.metadata || {}) as Record<string, string>;
    const id = meta.statement_id;
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return "ignored_no_statement";
    const r = await sql()`select billing.reopen_partner_statement(${id}::uuid,${"Überweisung zurückgebucht"}) as ok`;
    return r[0].ok ? "statement_reopened" : "ignored_not_paid";
  }
  if (t === "payout.paid" && ev.account) { const r = await sql()`select billing.set_partner_statement_arrival(${ev.account},true,null) as id`; return r[0].id ? "arrival_recorded" : "ignored_no_statement"; }
  if (t === "payout.failed" && ev.account) { const r = await sql()`select billing.set_partner_statement_arrival(${ev.account},false,${String(ev.data?.object?.failure_message || ev.data?.object?.failure_code || "payout_failed")}) as id`; return r[0].id ? "failure_recorded" : "ignored_no_statement"; }
  if (t.startsWith("v2.core.account") || t === "account.updated") {
    const acct = ev.related_object?.id || ev.account || String(ev.data?.object?.id || "");
    const row = acct ? await sql()`select partner_id from billing.whitelabel_partner_connect where stripe_account_id=${acct}` : [];
    if (!row[0]) return "ignored_unknown_account";
    await refreshConnect(String(row[0].partner_id), f); return "account_refreshed";
  }
  return "ignored_type";
}
