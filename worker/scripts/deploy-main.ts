/**
 * Puts the Championship and Premier Division contracts on Stellar's main network.
 *
 *   node scripts/deploy-main.ts           works out the cost and sends nothing
 *   node scripts/deploy-main.ts --spend   sends it, paid by MAIN_ADMIN, stopping at MAX_XLM
 *
 * This is the only script here that can spend real money. It carries on where it stopped.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Account, Address, Keypair, Operation, rpc, TransactionBuilder, type xdr } from "@stellar/stellar-sdk";
import testnet from "../../web/src/config/testnet.json" with { type: "json" };
import { Chain, v, type Val } from "../src/chain.ts";

const at = (path: string) => new URL(`../../${path}`, import.meta.url);
const config = JSON.parse(readFileSync(at("web/src/config/mainnet.json"), "utf8"));
const spending = process.argv.includes("--spend");
const maxXlm = Number(process.env.MAX_XLM ?? 0);
const chain = new Chain(config.rpc, config.passphrase);
const D = 10_000_000;
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const NAMES = ["registry", "prices", "squads", "kickoff", "market_main", "league", "vault"];
const wasmOf = (name: string) => readFileSync(at(`contracts/target/wasm32v1-none/release/${name}.wasm`));
const hashOf = (name: string) => createHash("sha256").update(wasmOf(name)).digest();

let xlm = 0;
async function send(op: xdr.Operation, signer?: Keypair) {
  const source = signer ? await chain.server.getAccount(signer.publicKey()) : new Account(NOBODY, "0");
  const tx = new TransactionBuilder(source, { fee: "10000", networkPassphrase: config.passphrase }).addOperation(op).setTimeout(120).build();
  const sim = await chain.server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error.slice(0, 300));
  xlm += (Number(sim.minResourceFee) + 10_000) / D;
  if (!signer) return null;
  if (xlm > maxXlm) throw new Error(`Stopped before going past ${maxXlm} XLM.`);
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(signer);
  return chain.submit(ready);
}

if (!spending) {
  for (const name of NAMES) {
    const before = xlm;
    await send(Operation.uploadContractWasm({ wasm: wasmOf(name) }));
    console.log(`upload ${name}: ${wasmOf(name).length} bytes, ${(xlm - before).toFixed(2)} XLM`);
  }
  console.log(`Uploads come to ${xlm.toFixed(2)} XLM. Opening the six contracts and their settings adds a few more. Nothing was sent.`);
  process.exit(0);
}

const { MAIN_ADMIN, MAIN_GUARDIAN, MAIN_KEEPER, PASS_SIGNER } = process.env;
if (!MAIN_ADMIN || !MAIN_GUARDIAN || !MAIN_KEEPER || !PASS_SIGNER || !maxXlm) {
  throw new Error("Set MAIN_ADMIN, MAIN_GUARDIAN, MAIN_KEEPER, PASS_SIGNER and MAX_XLM first.");
}
const admin = Keypair.fromSecret(MAIN_ADMIN);
const saved = at(".local/deploy-main.json");
const done: Record<string, string> = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8")) : {};
async function once(name: string, run: () => Promise<string>): Promise<string> {
  if (!done[name]) {
    done[name] = await run();
    writeFileSync(saved, JSON.stringify(done, null, 2), { mode: 0o600 });
    console.log("done", name);
  }
  return done[name];
}
const call = (contract: string, fn: string, ...args: Val[]) => () =>
  send(Operation.invokeHostFunction({ func: chain.func(contract, fn, args), auth: [] }), admin).then((s) => s!.hash);
const deploy = (name: string, args: Val[]) =>
  once(`deploy ${name}`, () =>
    send(Operation.createCustomContract({ address: new Address(admin.publicKey()), wasmHash: hashOf(name), constructorArgs: args }), admin).then((s) => String(s!.value)),
  );

for (const name of NAMES) await once(`upload ${name}`, () => send(Operation.uploadContractWasm({ wasm: wasmOf(name) }), admin).then((s) => s!.hash));

/** From the PRD's settings table. Changing one later waits 48 hours in public. */
const SETTINGS: Record<number, number> = {
  1: 10 * D, 2: 0, 3: 50 * D, 4: 500, 5: 2_000, 6: 1_000, 7: 500, 8: 10_000 * D, 9: 5_000 * D, 10: 2_500 * D, 11: 500 * D,
  12: 100, 13: 200, 14: 6 * 3_600, 15: 3_600, 16: 86_400,
};
const WAIT = 48 * 3_600;
type Listed = { code: string; token: string; feed: string; check: { reflector?: string; pool?: string; index?: number }; route: { pool: string; index: string; tokens: string[] }[] };
const assets: Listed[] = config.assets;
const who = v.addr(admin.publicKey());
const keeper = v.addr(MAIN_KEEPER);
const pub = v.bytes(Keypair.fromPublicKey(PASS_SIGNER).rawPublicKey());
const { base, length, preseason, weeks } = testnet.clock;
const registry = await deploy("registry", [
  who, v.addr(MAIN_GUARDIAN), v.u64(WAIT),
  v.struct({ base: v.u64(base), length: v.u64(length), preseason: v.u32(preseason), weeks: v.u32(weeks) }),
  v.vec([
    ...assets.map((a, i) => v.variant("Asset", v.u32(i), v.struct({
      code: v.str(a.code), token: v.addr(a.token), decimals: v.u32(a.code === "SolvBTC" ? 8 : 7), frozen: v.bool(false),
    }))),
    ...Object.entries(SETTINGS).map(([k, x]) => v.variant("Setting", v.u32(+k), v.i128(x))),
  ]),
]);
const reg = v.addr(registry);
const sources = v.vec(assets.map((a) => v.struct({
  redstone: v.addr(config.redstone), feed: v.str(a.feed),
  check: a.check.pool
    ? v.variant("Pool", v.addr(a.check.pool), v.u32(a.check.index!), v.u32(1 - a.check.index!))
    : v.variant("Reflector", v.addr(config.reflector), v.sym(a.check.reflector!)),
})));
const routes = v.vec(assets.filter((a) => a.route.length).map((a) => v.vec([
  v.addr(a.token),
  v.vec(a.route.map((h) => v.struct({ pool: v.addr(h.pool), index: v.bytes(Buffer.from(h.index, "hex")), tokens: v.vec(h.tokens.map(v.addr)) }))),
])));
const prices = await deploy("prices", [who, reg, v.u64(WAIT), sources]);
const squads = await deploy("squads", [reg, pub]);
const kickoff = await deploy("kickoff", [reg]);
const market = await deploy("market_main", [reg, v.addr(config.router), routes]);
const league = await deploy("league", [who, keeper, reg, pub, v.struct({
  top: v.u32(0), bottom: v.u32(1), leagues: v.vec([1, 2].map(v.u32)), size: v.u32(20), up: v.u32(3), down: v.u32(6),
  min_weeks: v.u32(3), lowest: v.u32(10), offer_time: v.u64(3 * 86_400),
})]);
const roles: [number, string][] = [[1, league], [2, squads], [3, prices], [4, kickoff], [5, market], [6, MAIN_KEEPER]];
for (const [role, to] of roles) await once(`role ${role}`, call(registry, "fill_role", v.u32(role), v.addr(to)));
await once("vault version", call(registry, "publish_version", v.str("v1"), v.bytes(hashOf("vault"))));

config.contracts = { registry, league, squads, prices, kickoff, market };
writeFileSync(at("web/src/config/mainnet.json"), `${JSON.stringify(config, null, 2)}\n`);
console.log(`The real-money divisions are up. Spent about ${xlm.toFixed(2)} XLM.`);
