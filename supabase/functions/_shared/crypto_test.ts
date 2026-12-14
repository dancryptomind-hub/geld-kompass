import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { btcTxToTransfer, buildCryptoReference, decimalsFor, evmLogToTransfer, formatUnits, matchTransfers, quoteUnits, solanaTxToTransfers, WALLETS, assetRate } from "./crypto.ts";

Deno.test("nur erlaubte Münz-Netz-Paare", () => {
  assertEquals(decimalsFor("BTC", "bitcoin"), 8);
  assertEquals(decimalsFor("BTC", "ethereum"), null);
  assertEquals(decimalsFor("USDT", "bsc"), 18);
  assertEquals(decimalsFor("USDT", "base"), null);
  assertEquals(decimalsFor("USDC", "base"), 6);
  assertEquals(decimalsFor("USDC", "bitcoin"), null);
});

Deno.test("Betrag: aufgerundet plus Kennung, Stablecoin 4 Stellen", () => {
  // 39 € bei 0,9227 €/USDT = 42,26726… → 42,2673 + 0,0007
  const u = quoteUnits("USDT", 6, 3900, 0.9227, 7);
  assertEquals(formatUnits(u, 6), "42.268");
  assertEquals(formatUnits(quoteUnits("USDT", 18, 3900, 0.9227, 7), 18), "42.268");
  assertEquals(formatUnits(quoteUnits("USDC", 6, 999, 0.9239, 42), 6), "10.8171");
  // 39 € bei 52.573,90 €/BTC = 74.181,96 sat → 74.182 + 5
  assertEquals(quoteUnits("BTC", 8, 3900, 52573.9, 5), 74187n);
  assertEquals(formatUnits(74187n, 8), "0.00074187");
  assertThrows(() => quoteUnits("USDT", 6, 3900, 0.92, 100));
  assertThrows(() => quoteUnits("BTC", 8, 3900, 0, 5));
});

Deno.test("Zuordnung: exakter Betrag, gleiches Netz, nicht vor der Bestellung, jeder Eingang nur einmal", () => {
  const now = 1_800_000_000_000;
  const open = [
    { id: "a", asset: "USDT" as const, network: "ethereum" as const, units: 100n, created: now, fromBlock: 500 },
    { id: "b", asset: "USDT" as const, network: "ethereum" as const, units: 100n, created: now, fromBlock: 500 },
    { id: "c", asset: "BTC" as const, network: "bitcoin" as const, units: 7n, created: now },
  ];
  const tr = [
    { key: "e1", asset: "USDT" as const, network: "bsc" as const, units: 100n, time: now, confirmed: true },
    { key: "e2", asset: "USDT" as const, network: "ethereum" as const, units: 100n, time: now, confirmed: true, block: 499 },
    { key: "e3", asset: "USDT" as const, network: "ethereum" as const, units: 100n, time: now, confirmed: true, block: 501 },
    { key: "b1", asset: "BTC" as const, network: "bitcoin" as const, units: 7n, time: now - 3_600_000, confirmed: true },
    { key: "b2", asset: "BTC" as const, network: "bitcoin" as const, units: 8n, time: now, confirmed: true },
  ];
  const m = matchTransfers(open, tr);
  assertEquals(m.map((x) => x.id + ":" + x.transfer.key), ["a:e3"]);
  assertEquals(matchTransfers(open, tr, new Set(["e3"])).length, 0);
});

Deno.test("EVM-Log: nur unsere Adresse und bekannte Verträge", () => {
  const to = "0x000000000000000000000000" + WALLETS.evm.slice(2).toLowerCase();
  const log = { address: "0xdac17f958d2ee523a2206206994597c13d831ec7", topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", "0x" + "1".padStart(64, "0"), to], data: "0x" + (42268000).toString(16).padStart(64, "0"), transactionHash: "0xAB", logIndex: "0x3", blockNumber: "0x64" };
  const t = evmLogToTransfer(log, "ethereum", 111, 1)!;
  assertEquals([t.asset, t.units, t.key, t.confirmed, t.block], ["USDT", 42268000n, "ethereum:0xab:3", true, 100]);
  assertEquals(evmLogToTransfer(log, "ethereum", 105, 1)!.confirmed, false);
  assertEquals(evmLogToTransfer({ ...log, address: "0x1111111111111111111111111111111111111111" }, "ethereum", 111, 1), null);
  assertEquals(evmLogToTransfer({ ...log, topics: [log.topics[0], log.topics[1], "0x" + "2".padStart(64, "0")] }, "ethereum", 111, 1), null);
});

Deno.test("Bitcoin und Solana: Eingang an unsere Adresse", () => {
  const t = btcTxToTransfer({ txid: "x", vout: [{ scriptpubkey_address: WALLETS.bitcoin, value: 74187 }, { scriptpubkey_address: "bc1other", value: 5 }], status: { confirmed: false } })!;
  assertEquals([t.units, t.confirmed], [74187n, false]);
  assertEquals(btcTxToTransfer({ txid: "y", vout: [{ scriptpubkey_address: "bc1other", value: 5 }], status: { confirmed: true } }), null);
  const mint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const s = solanaTxToTransfers("sig", { blockTime: 10, meta: { err: null,
    preTokenBalances: [{ owner: WALLETS.solana, mint, uiTokenAmount: { amount: "1000" } }],
    postTokenBalances: [{ owner: WALLETS.solana, mint, uiTokenAmount: { amount: "10818200" } }] } });
  assertEquals(s.map((x) => [x.asset, x.units]), [["USDC", 10817200n]]);
  assertEquals(solanaTxToTransfers("sig", { meta: { err: { x: 1 } } }), []);
});

Deno.test("Bestell-Kennung: 16 Hex-Zeichen", () => {
  assertEquals(buildCryptoReference(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 255])), "GK-CR-01020304050607FF");
});

Deno.test("Kurs in Dollar fragt das Dollar-Paar ab", async () => {
  const urls: string[] = [];
  const fake = ((u: string) => { urls.push(u); return Promise.resolve(new Response(JSON.stringify({ result: { X: { c: [urls.length === 1 ? "98000" : "0.9998"] } } }))); }) as unknown as typeof fetch;
  await assetRate("BTC", "usd", fake);
  await assetRate("USDC", "usd", fake);
  if (!urls[0].endsWith("pair=XBTUSD") || !urls[1].endsWith("pair=USDCUSD")) throw new Error(urls.join(" "));
});
