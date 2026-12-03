// Offene Krypto-Bestellungen eines Netzes gegen die Blockchain prüfen und bestätigte Eingänge freischalten.
import { sql, refreshEntitlement, refreshWhiteLabelEntitlement } from "./billing.ts";
import { matchTransfers, type Network, type OpenPayment, type Transfer, type Asset } from "./crypto.ts";
import { btcTransfers, evmTransfers, solanaTransfers } from "./crypto-chain.ts";

export async function processNetwork(network: Network) {
  // Offen = noch nicht bezahlt und nicht älter als 24 Stunden (späte Zahlungen werden noch zugeordnet).
  const rows = await sql()`select id,asset,amount_units,created_at,scan_from,status from billing.crypto_payments
    where network=${network} and (status in('pending','detected') or (status='expired' and created_at>now()-interval '26 hours'))
    and created_at>now()-interval '26 hours' order by created_at`;
  if (!rows.length) return { network, open: 0, paid: 0, detected: 0 };
  const open: OpenPayment[] = rows.map((r) => ({
    id: r.id as string, asset: r.asset as Asset, network, units: BigInt(String(r.amount_units)),
    created: new Date(r.created_at as string).getTime(), fromBlock: r.scan_from == null ? null : Number(r.scan_from),
  }));
  let transfers: Transfer[];
  if (network === "bitcoin") transfers = await btcTransfers();
  else if (network === "solana") transfers = await solanaTransfers(Math.min(...open.map((p) => p.created)));
  else transfers = (await evmTransfers(network, Math.min(...open.map((p) => p.fromBlock ?? Number.MAX_SAFE_INTEGER)))).transfers;

  // Bereits verbuchte Eingänge nie doppelt zählen.
  const keys = transfers.map((t) => t.key);
  const usedRows = keys.length ? await sql()`select tx_key from billing.crypto_payments where tx_key = any(${keys})` : [];
  const used = new Set(usedRows.map((r) => r.tx_key as string));
  let paid = 0, detected = 0;
  for (const { id, transfer } of matchTransfers(open, transfers, used)) {
    if (!transfer.confirmed) {
      await sql()`update billing.crypto_payments set status='detected',checked_at=now() where id=${id}::uuid and status in('pending','expired')`;
      detected++;
      continue;
    }
    const res = await sql()`select * from billing.fulfill_crypto_payment(${id}::uuid, ${transfer.key}, ${transfer.units.toString()})`;
    paid++;
    const r = res[0];
    if (r?.user_id) {
      if (r.kind === "whitelabel") await refreshWhiteLabelEntitlement(r.user_id as string);
      else if (String(r.kind).startsWith("plus_")) await refreshEntitlement(r.user_id as string);
    }
  }
  await sql()`update billing.crypto_payments set checked_at=now() where network=${network} and status in('pending','detected')`;
  return { network, open: open.length, paid, detected };
}
