// Blockchain lesen (öffentliche Schnittstellen, ohne Konto). Nur Lesen, nie Senden.
import { btcTxToTransfer, contractsFor, evmLogToTransfer, NETWORKS, solanaTxToTransfers, WALLETS, type Network, type Transfer } from "./crypto.ts";

const rpcUrl = (n: Network) => Deno.env.get(`CRYPTO_RPC_${n.toUpperCase()}`) || NETWORKS[n].rpc;

async function rpc<T>(network: Network, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(rpcUrl(network), {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${network}_${r.status}`);
  const j = await r.json() as { result?: T; error?: { message?: string } };
  if (j.error) throw new Error(`${network}_${j.error.message || "rpc_error"}`);
  return j.result as T;
}

export async function latestBlock(network: Exclude<Network, "bitcoin" | "solana">): Promise<number> {
  return Number(BigInt(await rpc<string>(network, "eth_blockNumber", [])));
}

const CHUNK = 2000;
const pad = (addr: string) => "0x" + addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");

/** ERC-20-Eingänge an unsere Adresse ab fromBlock. Gibt auch zurück, bis wohin sicher gelesen wurde. */
export async function evmTransfers(network: Exclude<Network, "bitcoin" | "solana">, fromBlock: number) {
  const latest = await latestBlock(network);
  const contracts = [...contractsFor("USDT", network), ...contractsFor("USDC", network)];
  const out: Transfer[] = [];
  const nowMs = Date.now();
  // Höchstens ~24 Stunden zurück, damit ein einzelner Lauf nicht ausufert.
  const start = Math.max(fromBlock, latest - 120_000);
  for (let from = start; from <= latest; from += CHUNK) {
    const to = Math.min(latest, from + CHUNK - 1);
    const logs = await rpc<Array<Parameters<typeof evmLogToTransfer>[0]>>(network, "eth_getLogs", [{
      fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16), address: contracts,
      topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", null, pad(WALLETS.evm)],
    }]);
    // Zeit: die Bestellung kennt ihren Startblock, darum genügt hier die Abrufzeit (Blockgrenze schützt vor Altzahlungen).
    for (const log of logs) { const t = evmLogToTransfer(log, network, latest, nowMs); if (t) out.push(t); }
  }
  // Unbestätigte Blöcke beim nächsten Lauf erneut lesen.
  const safeTo = Math.max(start, latest - NETWORKS[network].confirmations);
  return { transfers: out, safeTo };
}

export async function btcTransfers(): Promise<Transfer[]> {
  const r = await fetch(`${rpcUrl("bitcoin")}/address/${WALLETS.bitcoin}/txs`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`bitcoin_${r.status}`);
  const txs = await r.json() as Array<Parameters<typeof btcTxToTransfer>[0]>;
  return txs.map((t) => btcTxToTransfer(t)).filter((t): t is Transfer => !!t);
}

export async function solanaTransfers(sinceMs: number): Promise<Transfer[]> {
  const out: Transfer[] = [];
  const seen = new Set<string>();
  for (const mint of [...contractsFor("USDT", "solana"), ...contractsFor("USDC", "solana")]) {
    const accounts = await rpc<{ value: Array<{ pubkey: string }> }>("solana", "getTokenAccountsByOwner", [WALLETS.solana, { mint }, { encoding: "jsonParsed", commitment: "finalized" }]);
    for (const acc of accounts.value) {
      const sigs = await rpc<Array<{ signature: string; blockTime?: number | null; err: unknown }>>("solana", "getSignaturesForAddress", [acc.pubkey, { limit: 40, commitment: "finalized" }]);
      for (const s of sigs) {
        if (s.err || seen.has(s.signature) || (s.blockTime && s.blockTime * 1000 < sinceMs - 600_000)) continue;
        seen.add(s.signature);
        const tx = await rpc<Parameters<typeof solanaTxToTransfers>[1] | null>("solana", "getTransaction", [s.signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
        if (tx) out.push(...solanaTxToTransfers(s.signature, tx));
      }
    }
  }
  return out;
}
