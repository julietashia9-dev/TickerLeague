/**
 * Checks everything that's live, from the network itself. It holds no keys and spends nothing.
 *   npm run prove
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { Contract, Keypair } from "@stellar/stellar-sdk";
import mainnet from "../../web/src/config/mainnet.json" with { type: "json" };
import testnet from "../../web/src/config/testnet.json" with { type: "json" };
import { currentGameweek, weekOf } from "../../web/src/game/clock.ts";
import { check, lineUp, score } from "../../web/src/game/squad.ts";
import { Chain, v } from "../src/chain.ts";

const chain = new Chain(testnet.rpc, testnet.passphrase);
const real = new Chain(mainnet.rpc, mainnet.passphrase);
const c = testnet.contracts;
let failed = 0;
const prove = async (what: string, test: () => Promise<boolean | string>) => {
  const got = await test().catch((e: Error) => e.message.slice(0, 120));
  if (got !== true) failed++;
  console.log(got === true ? "ok  " : "FAIL", what, got === true || got === false ? "" : `(${got})`);
};
const role = (n: number) => chain.read<string>(c.registry, "address", v.u32(n));
const codeOf = async (id: string) => {
  const { entries } = await chain.server.getLedgerEntries(new Contract(id).getFootprint());
  const data = entries[0]?.val;
  if (data?.type !== "contractData" || data.contractData.val.type !== "scvContractInstance") return null;
  return data.contractData.val.instance.executable;
};
const hexOf = (x: unknown) => Buffer.from((x as { value?: Uint8Array }).value ?? (x as Uint8Array)).toString("hex");

for (const [name, id] of Object.entries(c)) {
  const built = new URL(`../../contracts/target/wasm32v1-none/release/${name}.wasm`, import.meta.url);
  if (!existsSync(built)) continue;
  await prove(`${name} runs the code in this repo`, async () => {
    const code = await codeOf(id);
    return code?.type === "contractExecutableWasm" && hexOf(code.wasmHash) === createHash("sha256").update(readFileSync(built)).digest("hex");
  });
}
await prove("the registry points at these contracts", async () =>
  (await Promise.all([1, 2, 3, 4, 5].map(role))).join() === [c.league, c.squads, c.prices, c.kickoff, c.market].join());
await prove("the clock is the one the app shows", async () => {
  const clock = await chain.read<Record<string, number | bigint>>(c.registry, "clock");
  return Object.entries(testnet.clock).every(([k, x]) => Number(clock[k]) === x);
});
const now = await chain.now();
const gameweek = currentGameweek(testnet.clock, now);
await prove("all eight live prices are fresh and agreed by two sources", async () =>
  (await chain.read<{ ok: number }>(c.prices, "guard_prices")).ok === 255);
await prove(`gameweek ${gameweek}'s opening prices are recorded`, async () => !!(await chain.read(c.prices, "price_at", v.u32(gameweek))));

const { season } = weekOf(testnet.clock, Math.max(gameweek, 0));
const id = v.struct({ season: v.u32(season), division: v.u32(4), number: v.u32(0) });
type Row = { player: string; points: bigint; from: number; house: boolean };
const table = await chain.read<{ rows: Row[]; scored: number } | null>(c.league, "standing", id);
await prove("every manager's vault belongs to them, runs published code, and holds what its pots say", async () => {
  const one = async (player: string) => {
    const vault = await chain.read<string>(c.registry, "vault_of", v.addr(player));
    const [owner, code, pots, cash] = await Promise.all([
      chain.read(vault, "owner"), codeOf(vault), chain.read<number[]>(vault, "pots"), chain.read<bigint>(vault, "cash"),
    ]);
    if (owner !== player) return `${vault} has another owner`;
    if ((code as { type: string } | null)?.type === "contractExecutableWasm") return `${vault} runs its own code`;
    const held = testnet.tokens.map(() => 0n);
    held[0] += cash;
    const all = await Promise.all([...new Set([0, ...pots])].map((p) => chain.read<{ holdings: bigint[] } | null>(vault, "pot", v.u32(p))));
    for (const pot of all) pot?.holdings.forEach((x, i) => (held[i] += x));
    const balances = await Promise.all(testnet.tokens.map((t, i) => (held[i] ? chain.read<bigint>(t, "balance", v.addr(vault)) : 0n)));
    const short = held.findIndex((x, i) => balances[i] < x);
    return short < 0 || `${vault} is short of asset ${short}`;
  };
  const players = (table?.rows ?? []).map((r) => r.player);
  for (let i = 0; i < players.length; i += 5) {
    const bad = (await Promise.all(players.slice(i, i + 5).map(one))).find((x) => x !== true);
    if (bad) return bad;
  }
  return players.length > 0;
});
await prove("every squad in play is a legal one", async () => {
  const players = (table?.rows ?? []).map((r) => v.addr(r.player));
  const squads = await chain.read<({ squad: Parameters<typeof check>[0] } | null)[]>(c.squads, "squads_at", v.vec(players), v.u32(gameweek));
  return squads.every((s) => !s || !check(s.squad));
});
if (table && table.scored > 0) {
  const first = gameweek - weekOf(testnet.clock, gameweek).week;
  await prove(`the points in the table are what the rules give, over ${table.scored} gameweeks`, async () => {
    const totals = new Map(table.rows.map((r) => [r.player, 0]));
    for (let g = first; g < first + table.scored; g++) {
      type Set = { prices: bigint[]; ok: number };
      const [open, close] = await Promise.all([g, g + 1].map((x) => chain.read<Set>(c.prices, "price_at", v.u32(x))));
      type Played = { squad: Parameters<typeof check>[0]; gameweek: number; extra: number } | null;
      const squads = await chain.read<Played[]>(c.squads, "squads_at", v.vec(table.rows.map((r) => v.addr(r.player))), v.u32(g));
      table.rows.forEach((r, i) => {
        const p = squads[i];
        if (!p || g < r.from) return;
        const fresh = p.gameweek === g;
        const chip = fresh ? p.squad.chip : 0;
        // Prices are stored with 14 decimals; the rules take plain dollars.
        const dollars = (x: Set) => x.prices.map((n) => Number(n) / 1e14);
        const got = score(lineUp(p.squad, open.ok), chip, dollars(open), dollars(close), fresh ? p.extra : 0);
        totals.set(r.player, totals.get(r.player)! + Math.round(got.points * 10));
      });
    }
    const off = table.rows.find((r) => Math.abs(Number(r.points) - totals.get(r.player)!) > table.scored);
    return !off || `${off.player}: ${off.points}, worked out ${totals.get(off.player)}`;
  });
}
await prove("real money: every asset's token, pool and router answer on the main network", async () => {
  const all = await Promise.all(mainnet.assets.map(async (a) => {
    const [, ...pools] = await Promise.all([real.read(a.token, "decimals"), ...a.route.map((h) => real.read<bigint[]>(h.pool, "get_reserves"))]);
    return pools.flat().every((r) => (r as bigint) > 0n) || `${a.code}'s pool is empty`;
  }));
  return all.find((x) => x !== true) ?? true;
});
await prove("the pass key is a valid public key", async () => !!Keypair.fromPublicKey(testnet.passSigner));
console.log(failed ? `${failed} failed` : "Everything checks out.");
process.exit(failed ? 1 : 0);
