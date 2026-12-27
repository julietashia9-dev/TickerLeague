/**
 * Plays as a test manager through the public relay, the way the app does.
 *   node scripts/play.ts <name> [recipe number]     joins, picks a squad and seals the next one
 */
import { readFileSync } from "node:fs";
import { Account, authorizeEntry, BASE_FEE, hash, Keypair, Operation, rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import tlock from "tlock-js";
import { deadline, nextGameweek } from "../../web/src/game/clock.ts";
import type { Squad } from "../../web/src/game/squad.ts";
import { Chain, Refused, squadVal, v, type Val } from "../src/chain.ts";
import type { League } from "../src/league.ts";

const short = process.env.LEAGUE_FILE ?? "../../web/src/config/testnet.json";
export const league: League = JSON.parse(readFileSync(new URL(short, import.meta.url), "utf8"));
export const chain = new Chain(league.rpc, league.passphrase);
const service = process.env.SERVICE ?? "http://localhost:8787";

/** Signs what a call needs from this player and sends it through the relay. */
export async function act(k: Keypair, contract: string, fn: string, ...args: Val[]) {
  const func = chain.func(contract, fn, args);
  const nobody = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
  const tx = new TransactionBuilder(nobody, { fee: BASE_FEE, networkPassphrase: league.passphrase })
    .addOperation(Operation.invokeHostFunction({ func, auth: [] }))
    .setTimeout(60)
    .build();
  const sim = await chain.server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Refused(sim.error);
  const until = sim.latestLedger + 200;
  const auth = await Promise.all((sim.result?.auth ?? []).map((a) => authorizeEntry(a, k, until, league.passphrase)));
  const r = await fetch(`${service}/relay`, {
    method: "POST",
    body: JSON.stringify({ func: func.toXdr("base64"), auth: auth.map((a) => a.toXdr("base64")) }),
  });
  const out = (await r.json()) as { success: boolean; hash?: string; error?: string; value?: unknown };
  if (!out.success) throw new Refused(out.error ?? "relay");
  return out;
}

export async function seal(k: Keypair, squad: Squad): Promise<number> {
  const me = v.addr(k.publicKey());
  const g = nextGameweek(league.clock, await chain.now());
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const message = v.vec([v.addr(league.contracts.squads), me, v.u32(g), squadVal(squad), v.bytes(salt)]);
  const drand = tlock.mainnetClient();
  const round = tlock.roundAt(deadline(league.clock, g) * 1000 + 3_000, await drand.chain().info());
  const plain = [...squad.starters, ...squad.shares, ...squad.bench, squad.captain, squad.vice, squad.chip, ...salt];
  const locked = new TextEncoder().encode(await tlock.timelockEncrypt(round, Buffer.from(plain), drand));
  await act(k, league.contracts.squads, "seal", me, v.u32(g), v.bytes(hash(message.toXdr() as never) as never), v.bytes(locked));
  return g;
}

export const recipes: Squad[] = JSON.parse(readFileSync(new URL("../../data/house.json", import.meta.url), "utf8")).map(
  (r: Squad) => ({ ...r, chip: 0 }),
);

if (import.meta.main) {
  const [, , name, recipe = "3"] = process.argv;
  // The same name always gives the same player.
  const k = Keypair.fromRawEd25519Seed(hash(`tickerleague test player ${name}`) as never);
  const me = v.addr(k.publicKey());
  const { registry, door } = league.contracts;
  const time = async (what: string, run: () => Promise<unknown>) => {
    const from = Date.now();
    const out = await run();
    console.log(`${what} in ${((Date.now() - from) / 1000).toFixed(1)}s`, typeof out === "object" ? "" : out);
  };
  await fetch(`${service}/open`, { method: "POST", body: JSON.stringify({ address: k.publicKey() }) });
  if (!(await chain.read(registry, "vault_of", me))) {
    await time("joined", () => act(k, door, "enter", me, v.str(name), v.u32(1)));
    await time("first squad", () => act(k, door, "first_squad", me, squadVal(recipes[+recipe]), v.i128(1_000 * 1e7)));
  }
  await time("sealed for gameweek", () => seal(k, recipes[(+recipe + 5) % recipes.length]));
  console.log(k.publicKey());
}
