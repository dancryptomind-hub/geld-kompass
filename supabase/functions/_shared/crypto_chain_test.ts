import { assertEquals } from "jsr:@std/assert@1";
import { rpcUrls } from "./crypto-chain.ts";

Deno.test("EVM-Netze haben Ausweich-Schnittstellen, eigenes Secret steht vorn", () => {
  Deno.env.set("CRYPTO_RPC_BSC", "https://example-rpc.test/bsc");
  const bsc = rpcUrls("bsc");
  assertEquals(bsc[0], "https://example-rpc.test/bsc");
  assertEquals(bsc.length >= 3, true);
  assertEquals(new Set(bsc).size, bsc.length);
  Deno.env.delete("CRYPTO_RPC_BSC");
  assertEquals(rpcUrls("ethereum").length >= 3, true);
});
