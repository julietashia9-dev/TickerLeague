/**
 * Saves the parts of the main network our real-money contracts touch: Aquarius's router and pools,
 * RedStone, Reflector and the eight tokens. The tests then trade against real pools for free.
 * Reads only. Run again for a newer copy: node scripts/copy-mainnet.ts
 *
 *   --add    keep the copy we have, and add only what it's missing
 *
 * Pools drift from their feeds now and then. Past the loss guard the contracts wait for them to come
 * back, which a frozen copy never does, so a copy is only useful from a time when all of them agreed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Account, Operation, rpc, TransactionBuilder, type xdr } from "@stellar/stellar-sdk";
import { Chain, v, type Val } from "../src/chain.ts";

const at = (path: string) => new URL(`../../${path}`, import.meta.url);
const config = JSON.parse(readFileSync(at("web/src/config/mainnet.json"), "utf8"));
const chain = new Chain(config.rpc, config.passphrase);
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const keys = new Map<string, xdr.LedgerKey>();

async function touch(contract: string, fn: string, ...args: Val[]) {
  const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeHostFunction({ func: chain.func(contract, fn, args), auth: [] })).setTimeout(60).build();
  const sim = await chain.server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`${contract} ${fn}: ${sim.error.slice(0, 200)}`);
  const { readOnly, readWrite } = sim.transactionData.build().resources.footprint;
  for (const k of [...readOnly, ...readWrite]) keys.set(k.toXdr("base64"), k);
}

const usdc = config.assets[0].token;
const rich = config.assets[1].route[0].pool;
const jobs: (() => Promise<void>)[] = [];
for (const [i, a] of config.assets.entries()) {
  jobs.push(() => touch(config.redstone, "read_price_data", v.vec([v.str(a.feed)])));
  if (a.check.reflector) jobs.push(() => touch(config.reflector, "lastprice", v.variant("Other", v.sym(a.check.reflector))));
  jobs.push(() => touch(a.token, "decimals"));
  if (!i) continue;
  for (const h of a.route) jobs.push(() => touch(h.pool, "get_reserves"), () => touch(h.pool, "estimate_swap", v.u32(0), v.u32(1), v.u128(10_000_000)));
  const steps = (hops: typeof a.route, from: string) => {
    let token = from;
    return v.vec(hops.map((h: { tokens: string[]; index: string }) => {
      token = h.tokens.find((t) => t !== token)!;
      return v.vec([v.vec(h.tokens.map(v.addr)), v.bytes(Buffer.from(h.index, "hex")), v.addr(token)]);
    }));
  };
  const holder = i === 1 ? config.assets[3].route[0].pool : rich;
  jobs.push(() => touch(config.router, "swap_chained", v.addr(holder), steps([...a.route].reverse(), usdc), v.addr(usdc), v.u128(10_000_000), v.u128(0)));
  jobs.push(() => touch(config.router, "swap_chained", v.addr(a.route[0].pool), steps(a.route, a.token), v.addr(a.token), v.u128(10_000), v.u128(0)));
}
for (let i = 0; i < jobs.length; i += 5) await Promise.all(jobs.slice(i, i + 5).map((j) => j()));

const all = [...keys.values()];
const lines: string[] = [];
let ledger = 0;
for (let i = 0; i < all.length; i += 100) {
  const got = await chain.server.getLedgerEntries(...all.slice(i, i + 100));
  ledger = got.latestLedger;
  for (const e of got.entries) lines.push(`${e.liveUntilLedgerSeq ?? 0} ${e.val.toXdr("base64")}`);
}
const time = await chain.now();
const file = at("contracts/tests/data/mainnet.txt");
let [head, kept] = [`${ledger} ${time}`, [] as string[]];
if (process.argv.includes("--add")) {
  [head, ...kept] = readFileSync(file, "utf8").trim().split("\n");
  const bytes = (l: string) => Buffer.from(l.split(" ")[1], "base64").toString("hex");
  const have = kept.map(bytes);
  // An entry's bytes are its key with an empty extension after the type, then its value.
  const known = [...keys.values()].map((k) => k.toXdr("hex")).flatMap((k) => [k, `${k.slice(0, 8)}00000000${k.slice(8)}`]).filter((k) => have.some((h) => h.startsWith(k)));
  const hashes = new Set(have);
  lines.splice(0, lines.length, ...lines.filter((l) => !hashes.has(bytes(l)) && !known.some((k) => bytes(l).startsWith(k))));
}
const out = `${[head, ...kept, ...lines].join("\n")}\n`;
writeFileSync(file, out);
console.log(`${lines.length} of ${all.length} entries at ledger ${ledger}, ${(out.length / 1024).toFixed(0)} KB`);
