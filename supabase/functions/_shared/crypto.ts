// Geld-Kompass · Krypto-Zahlung an eigene Wallets (BTC, USDT, USDC). Kein Zahlungsanbieter.
// Zuordnung: jede offene Bestellung hat je Netz und Münze einen eigenen, exakten Betrag (kleiner Aufschlag in den letzten Stellen).
// Freigeschaltet wird nur, wenn genau dieser Betrag nach Bestellbeginn bestätigt an unsere Adresse ging.
// Adressen und Verträge sind öffentlich; Vertragsadressen und Nachkommastellen wurden am 03.12.2026 direkt auf der Kette gelesen.

export type Asset = "BTC" | "USDT" | "USDC";
export type Network = "bitcoin" | "ethereum" | "bsc" | "solana" | "optimism" | "base";

export const WALLETS = {
  bitcoin: "bc1pa0h63v8373547led3sk2w53fufnsqar233zh5rfhzhstae3vhjhqezjn46",
  evm: "0x21D23c84a8d01A747dab6996bcC93045c6448716",
  solana: "DjRpCTHHsUXw9YjSN6cWJyvVYCUweANibguDWnmmixgH",
} as const;

type Token = { contract: string; decimals: number };
export const TOKENS: Record<Exclude<Asset, "BTC">, Partial<Record<Exclude<Network, "bitcoin">, Token[]>>> = {
  USDT: {
    ethereum: [{ contract: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 }],
    bsc: [{ contract: "0x55d398326f99059fF775485246999027B3197955", decimals: 18 }],
    solana: [{ contract: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6 }],
    // Optimism hat zwei USDT-Verträge (alt gebrückt und USDT0); beide zählen.
    optimism: [
      { contract: "0x01bFF41798a0BcF287b996046Ca68b395DbC1071", decimals: 6 },
      { contract: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
    ],
  },
  USDC: {
    ethereum: [{ contract: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 }],
    bsc: [{ contract: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18 }],
    solana: [{ contract: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 }],
    optimism: [{ contract: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 }],
    base: [{ contract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 }],
  },
};

export const NETWORKS: Record<Network, { label: string; rpc: string; confirmations: number; chainId?: number }> = {
  bitcoin: { label: "Bitcoin", rpc: "https://mempool.space/api", confirmations: 1 },
  ethereum: { label: "Ethereum", rpc: "https://ethereum-rpc.publicnode.com", confirmations: 12, chainId: 1 },
  bsc: { label: "BNB Chain", rpc: "https://bsc-rpc.publicnode.com", confirmations: 20, chainId: 56 },
  solana: { label: "Solana", rpc: "https://api.mainnet-beta.solana.com", confirmations: 0 },
  optimism: { label: "Optimism", rpc: "https://optimism-rpc.publicnode.com", confirmations: 30, chainId: 10 },
  base: { label: "Base", rpc: "https://base-rpc.publicnode.com", confirmations: 30, chainId: 8453 },
};

export function addressFor(network: Network): string {
  return network === "bitcoin" ? WALLETS.bitcoin : network === "solana" ? WALLETS.solana : WALLETS.evm;
}

/** Erlaubte Kombinationen: BTC nur auf Bitcoin, Stablecoins nur auf den Netzen aus TOKENS. */
export function decimalsFor(asset: Asset, network: Network): number | null {
  if (asset === "BTC") return network === "bitcoin" ? 8 : null;
  const list = (TOKENS as Record<string, Record<string, Array<{ decimals: number }>>>)[asset]?.[network];
  return list && list.length ? list[0].decimals : null;
}

export function contractsFor(asset: Exclude<Asset, "BTC">, network: Exclude<Network, "bitcoin">): string[] {
  return (TOKENS[asset][network] || []).map((t) => t.contract);
}

/** Zahlungsfenster, in dem der angezeigte Kurs gilt. Eingänge werden bis 24 Stunden danach noch zugeordnet. */
export const WINDOW_MIN: Record<Asset, number> = { BTC: 30, USDT: 60, USDC: 60 };

/**
 * Betrag in kleinsten Einheiten. Stablecoins: auf 4 Nachkommastellen aufgerundet plus Kennung 1–99 × 0,0001.
 * BTC: in Satoshi aufgerundet plus Kennung 1–199 Satoshi. Die Kennung macht offene Bestellungen unterscheidbar.
 */
export function quoteUnits(asset: Asset, decimals: number, amountCents: number, rateEur: number, tag: number): bigint {
  if (!(rateEur > 0) || !(amountCents > 0)) throw new Error("invalid_quote");
  const eur = amountCents / 100;
  if (asset === "BTC") {
    if (tag < 1 || tag > 199) throw new Error("invalid_tag");
    return BigInt(Math.ceil((eur / rateEur) * 1e8)) + BigInt(tag);
  }
  if (tag < 1 || tag > 99) throw new Error("invalid_tag");
  const base4 = BigInt(Math.ceil((eur / rateEur) * 1e4)) + BigInt(tag);
  return base4 * 10n ** BigInt(decimals - 4);
}

/** Kleinste Einheiten als lesbarer Betrag ohne überflüssige Nullen (BTC 8 Stellen, Stablecoins 4 Stellen). */
export function formatUnits(units: bigint, decimals: number): string {
  const s = units.toString().padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals), frac = s.slice(s.length - decimals).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

/** Zahlungs-Link für Wallet-Apps (QR-Code). Für Stablecoins nur die Adresse: Token-Links sind zwischen Wallets nicht einheitlich. */
export function paymentUri(asset: Asset, network: Network, address: string, amount: string): string {
  return asset === "BTC" && network === "bitcoin" ? `bitcoin:${address}?amount=${amount}` : address;
}

/** Kurse in Euro von Kraken (öffentlich, ohne Konto). */
/** Kurs einer Münze in Euro oder Dollar (Kraken). */
export async function assetRate(asset: Asset, currency: "eur" | "usd", fetcher: typeof fetch = fetch): Promise<number> {
  const fiat = currency === "usd" ? "USD" : "EUR", pair = asset === "BTC" ? `XBT${fiat}` : `${asset}${fiat}`;
  const r = await fetcher(`https://api.kraken.com/0/public/Ticker?pair=${pair}`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json() as { error?: string[]; result?: Record<string, { c?: string[] }> };
  if (j.error?.length || !j.result) throw new Error("rate_unavailable");
  const first = Object.values(j.result)[0];
  const rate = Number(first?.c?.[0]);
  const ok = asset === "BTC" ? rate > 1000 && rate < 10_000_000 : rate > 0.7 && rate < 1.3;
  if (!ok) throw new Error("rate_implausible");
  return rate;
}

export const eurRate = (asset: Asset, fetcher: typeof fetch = fetch) => assetRate(asset, "eur", fetcher);

/** Ein gefundener Eingang an unsere Adresse. key ist je Eingang eindeutig (Transaktion + Position). */
export type Transfer = { key: string; asset: Asset; network: Network; units: bigint; time: number; confirmed: boolean; block?: number };
export type OpenPayment = { id: string; asset: Asset; network: Network; units: bigint; created: number; fromBlock?: number | null };

/**
 * Ordnet Eingänge offenen Bestellungen zu: gleiches Netz, gleiche Münze, exakt gleicher Betrag, nicht älter als die Bestellung
 * (EVM: Block ab Bestellbeginn; sonst Zeit mit 10 Minuten Spielraum für Uhrabweichung). Jeder Eingang zählt höchstens für eine Bestellung.
 */
export function matchTransfers(open: OpenPayment[], transfers: Transfer[], used: Set<string> = new Set()) {
  const out: { id: string; transfer: Transfer }[] = [];
  for (const p of open) {
    const t = transfers.find((t) => !used.has(t.key) && t.network === p.network && t.asset === p.asset && t.units === p.units &&
      (t.block != null && p.fromBlock != null ? t.block >= p.fromBlock : t.time >= p.created - 600_000));
    if (t) { used.add(t.key); out.push({ id: p.id, transfer: t }); }
  }
  return out;
}

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

/** EVM-Log eines ERC-20-Transfers an unsere Adresse in einen Eingang umwandeln. */
export function evmLogToTransfer(
  log: { address: string; topics: string[]; data: string; transactionHash: string; logIndex: string; blockNumber: string },
  network: Exclude<Network, "bitcoin" | "solana">, latest: number, blockTimeMs: number, to: string = WALLETS.evm,
): Transfer | null {
  if (log.topics?.[0]?.toLowerCase() !== TRANSFER_TOPIC) return null;
  if (!log.topics[2] || BigInt(log.topics[2]) !== BigInt(to)) return null;
  const c = log.address.toLowerCase();
  const asset = (["USDT", "USDC"] as const).find((a) => contractsFor(a, network).some((x) => x.toLowerCase() === c));
  if (!asset) return null;
  const block = Number(BigInt(log.blockNumber));
  return {
    key: `${network}:${log.transactionHash.toLowerCase()}:${Number(BigInt(log.logIndex))}`,
    asset, network, units: BigInt(log.data === "0x" ? 0 : log.data), time: blockTimeMs,
    confirmed: latest - block + 1 >= NETWORKS[network].confirmations, block,
  };
}

/** Bitcoin-Transaktion (mempool.space) in einen Eingang an unsere Adresse umwandeln. */
export function btcTxToTransfer(
  tx: { txid: string; vout: { scriptpubkey_address?: string; value: number }[]; status: { confirmed: boolean; block_time?: number } },
  to: string = WALLETS.bitcoin, now = Date.now(),
): Transfer | null {
  const sats = tx.vout.filter((o) => o.scriptpubkey_address === to).reduce((s, o) => s + o.value, 0);
  if (sats <= 0) return null;
  return { key: `bitcoin:${tx.txid}`, asset: "BTC", network: "bitcoin", units: BigInt(sats), time: tx.status.block_time ? tx.status.block_time * 1000 : now, confirmed: !!tx.status.confirmed };
}

/** Solana-Transaktion (jsonParsed): Zuwachs unseres Token-Guthabens je Münze. */
export function solanaTxToTransfers(
  sig: string, tx: { blockTime?: number | null; meta?: { err?: unknown; preTokenBalances?: SolBal[]; postTokenBalances?: SolBal[] } | null },
  owner: string = WALLETS.solana,
): Transfer[] {
  if (!tx.meta || tx.meta.err) return [];
  const out: Transfer[] = [];
  for (const asset of ["USDT", "USDC"] as const) {
    const mint = contractsFor(asset, "solana")[0];
    const sum = (list?: SolBal[]) => (list || []).filter((b) => b.owner === owner && b.mint === mint).reduce((s, b) => s + BigInt(b.uiTokenAmount.amount), 0n);
    const delta = sum(tx.meta.postTokenBalances) - sum(tx.meta.preTokenBalances);
    if (delta > 0n) out.push({ key: `solana:${sig}:${asset}`, asset, network: "solana", units: delta, time: (tx.blockTime || 0) * 1000, confirmed: true });
  }
  return out;
}
type SolBal = { owner?: string; mint: string; uiTokenAmount: { amount: string } };

/** Bestell-Kennung, lang genug, um nicht erraten zu werden (sie öffnet die Download-Seite). */
export function buildCryptoReference(randomBytes?: Uint8Array): string {
  const bytes = randomBytes ?? crypto.getRandomValues(new Uint8Array(8));
  return "GK-CR-" + Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}
