/**
 * Puts a full set of contracts on Stellar's test network and writes their addresses down.
 *
 *   node scripts/deploy.ts            the league the app uses
 *   node scripts/deploy.ts --short    a copy with short gameweeks, for the full-season test
 *
 * It can be run again after a failure: finished steps are remembered in .local/.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Address, Asset, Keypair, Networks, Operation, rpc, TransactionBuilder, type xdr } from "@stellar/stellar-sdk";
import { ASSETS } from "../../web/src/game/assets.ts";
import { Chain, squadVal, v, type Val } from "../src/chain.ts";
import { live, push, readPrices } from "../src/prices.ts";

const short = process.argv.includes("--short");
const root = new URL("../../", import.meta.url);
const file = (p: string) => new URL(p, root);
const RPC = "https://soroban-testnet.stellar.org";
const chain = new Chain([RPC], Networks.TESTNET);

/** Seconds in a gameweek, and the first deadline. */
const LENGTH = short ? 420 : 604_800;
const PRESEASON = short ? 1 : 2;
const MANAGERS = 19;

type State = { keys: Record<string, string>; done: Record<string, unknown> };
const keysAt = file(".local/keys.json");
const doneAt = file(short ? ".local/deploy-short.json" : ".local/deploy.json");
const load = (at: URL) => (existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : {});
const state: State = { keys: load(keysAt), done: load(doneAt) };

function key(name: string): Keypair {
  state.keys[name] ??= Keypair.random().secret();
  writeFileSync(keysAt, JSON.stringify(state.keys, null, 2), { mode: 0o600 });
  return Keypair.fromSecret(state.keys[name]);
}
async function once<T>(name: string, run: () => Promise<T>): Promise<T> {
  if (!(name in state.done)) {
    for (let tries = 0; ; tries++) {
      try {
        state.done[name] = (await run()) ?? true;
        break;
      } catch (e) {
        if (tries === 3) throw new Error(`${name}: ${(e as Error).message}`);
        await new Promise((r) => setTimeout(r, 3_000));
      }
    }
    writeFileSync(doneAt, JSON.stringify(state.done, null, 2));
    console.log("done", name);
  }
  return state.done[name] as T;
}
async function fund(k: Keypair) {
  await once(`fund ${k.publicKey()}`, async () => {
    const r = await fetch(`https://friendbot.stellar.org/?addr=${k.publicKey()}`);
    if (!r.ok && !(await r.text()).includes("already")) throw new Error(`friendbot ${r.status}`);
  });
}
async function submit(signer: Keypair, op: xdr.Operation) {
  const tx = new TransactionBuilder(await chain.server.getAccount(signer.publicKey()), {
    fee: "10000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(op)
    .setTimeout(90)
    .build();
  const sim = await chain.server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error.slice(0, 600));
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(signer);
  return chain.submit(ready);
}
const wasmOf = (name: string) => readFileSync(file(`contracts/target/wasm32v1-none/release/${name}.wasm`));
async function upload(signer: Keypair, name: string): Promise<Buffer> {
  const wasm = wasmOf(name);
  const hash = createHash("sha256").update(wasm).digest();
  await once(`upload ${name} ${hash.toString("hex").slice(0, 8)}`, () =>
    submit(signer, Operation.uploadContractWasm({ wasm })),
  );
  return hash;
}
const deploy = (signer: Keypair, name: string, args: Val[]) =>
  once(`deploy ${name}`, async () => {
    const wasmHash = createHash("sha256").update(wasmOf(name)).digest();
    const sent = await submit(
      signer,
      Operation.createCustomContract({ address: new Address(signer.publicKey()), wasmHash, constructorArgs: args }),
    );
    return String(sent.value);
  });
const inTurn = async <T>(items: T[], size: number, run: (x: T, i: number) => Promise<unknown>) => {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map((x, j) => run(x, i + j)));
  }
};

const admin = key("admin");
const keeper = key("keeper");
const signer = key("pass signer");
// Each market mints its own set of tokens, so each copy has its own issuer.
const issuer = key(short ? "issuer short" : "issuer 2");
const houses = Array.from({ length: MANAGERS }, (_, i) => key(`house ${i}`));
const runners = Array.from({ length: 4 }, (_, i) => key(`${short ? "short " : ""}runner ${i}`));
const channels = Array.from({ length: 4 }, (_, i) => key(`${short ? "short " : ""}channel ${i}`));
await inTurn([admin, keeper, issuer, ...channels, ...runners, ...houses], 5, fund);

const names = ["registry", "prices", "squads", "kickoff", "market", "league", "replay", "vault", "door", "minis"];
await Promise.all(names.map((n, i) => upload(houses[i], n)));

const D = 10_000_000;
const setting = (k: number, value: number) => v.variant("Setting", v.u32(k), v.i128(value));
const settings: Record<number, number> = {
  1: 10 * D, 2: 1_000 * D, 3: 0, 4: 0, 5: 2_000, 6: 1_000, 7: 500, 8: 0, 9: 0, 10: 0, 11: 0,
  12: 100, 13: 200, 14: 0, 15: 0, 16: short ? 120 : 86_400,
};
const tokens = ASSETS.map((a) => new Asset(a.code, issuer.publicKey()).contractId(Networks.TESTNET));
for (const a of ASSETS) {
  await once(`token ${a.code}`, async () => {
    const sac = Operation.createStellarAssetContract({ asset: new Asset(a.code, issuer.publicKey()) });
    try {
      await submit(issuer, sac);
    } catch (e) {
      if (!String(e).includes("ExistingValue")) throw e;
    }
  });
}
const now = await chain.now();
const base = await once("base", async () => (short ? now - LENGTH + 240 : 1_797_789_600));
const clock = v.struct({ base: v.u64(base), length: v.u64(LENGTH), preseason: v.u32(PRESEASON), weeks: v.u32(4) });
const first = v.vec([
  ...ASSETS.map((a, i) =>
    v.variant("Asset", v.u32(i), v.struct({
      code: v.str(a.code), token: v.addr(tokens[i]), decimals: v.u32(7), frozen: v.bool(false),
    })),
  ),
  ...Object.entries(settings).map(([k, x]) => setting(Number(k), x)),
]);
const who = v.addr(admin.publicKey());
const pub = v.bytes(signer.rawPublicKey());
const registry = await deploy(admin, "registry", [who, who, v.u64(0), clock, first]);
const reg = v.addr(registry);
// Dollar side of each asset's pool on the main network, December 2026.
const depths = [0, 4_014_000, 1_022_000, 1_100_000, 263_000, 1_115_000, 1_632_000, 2_478_000];
const rules = v.struct({
  top: v.u32(2), bottom: v.u32(4), leagues: v.vec([4, 8, 0].map(v.u32)), size: v.u32(20), up: v.u32(3),
  down: v.u32(6), min_weeks: v.u32(3), lowest: v.u32(10), offer_time: v.u64(short ? 60 : 3 * 86_400),
});
const [prices, squads, kickoff, market, league] = await Promise.all([
  deploy(houses[0], "prices", [who, reg, v.u64(0), v.vec([])]),
  deploy(houses[1], "squads", [reg, pub]),
  deploy(houses[2], "kickoff", [reg]),
  deploy(houses[3], "market", [reg, v.vec(depths.map((d) => v.i128(d * D)))]),
  deploy(houses[4], "league", [who, v.addr(keeper.publicKey()), reg, pub, rules]),
]);
const replay = short ? "" : await deploy(houses[5], "replay", []);
const door = await deploy(houses[6], "door", [
  v.struct({ registry: reg, market: v.addr(market), league: v.addr(league), squads: v.addr(squads) }),
]);
const minis = await deploy(admin, "minis", [who]);
const roles: [number, string][] = [[1, league], [2, squads], [3, prices], [4, kickoff], [5, market], [6, keeper.publicKey()]];
for (const [role, at] of roles) {
  await once(`role ${role}`, () => chain.call(admin, registry, "fill_role", v.u32(role), v.addr(at)).then((s) => s.hash));
  // A contract that was replaced takes over at once here. On the main network this waits 48 hours in public.
  if ((await chain.read<string>(registry, "address", v.u32(role))) !== at) {
    await once(`role ${role} to ${at.slice(0, 8)}`, () =>
      chain.call(admin, registry, "set_address", v.u32(role), v.addr(at)).then((s) => s.hash),
    );
  }
}
for (const [i, a] of ASSETS.entries()) {
  await once(`minter ${a.code}`, () =>
    chain.call(issuer, tokens[i], "set_admin", v.addr(market)).then((s) => s.hash),
  );
}
const hash = createHash("sha256").update(wasmOf("vault")).digest();
await once("vault version", () => chain.call(admin, registry, "publish_version", v.str("v1"), v.bytes(hash)).then((s) => s.hash));
// Vaults only obey the kickoff they opened with. A new one comes as a new version, and each owner chooses to move.
const opened = await once("kickoffs", async () => [kickoff]);
if (!opened.includes(kickoff)) {
  opened.push(kickoff);
  const tag = `v${opened.length}`;
  await once(`vault version ${tag}`, () => chain.call(admin, registry, "publish_version", v.str(tag), v.bytes(hash)).then((s) => s.hash));
}

const mirror = async () => push(chain, keeper, prices, await readPrices(live()));
await mirror();
const gameweek = Math.floor(((await chain.now()) - base) / LENGTH);
await once(`snapshot ${gameweek} ${prices.slice(0, 8)}`, () =>
  chain.call(keeper, prices, "snapshot", v.u32(gameweek)).then(
    (s) => s.hash,
    (e) => {
      // The service already recorded this gameweek's prices.
      if (e.code !== 21) throw e;
    },
  ),
);

type Recipe = { starters: number[]; shares: number[]; bench: number[]; captain: number; vice: number };
const recipes: Recipe[] = JSON.parse(readFileSync(file("data/house.json"), "utf8"));
const HOUSE_NAMES = [
  "Lighthouse", "Harbour", "Granite", "Evergreen", "Compass", "Meridian", "Lantern", "Foundry", "Monsoon", "Kestrel",
  "Tideway", "Summit", "Cobalt", "Juniper", "Wildfire", "Thunder", "Comet", "Voltage", "Avalanche",
];
await inTurn(houses, 5, async (h, i) => {
  const p = v.addr(h.publicKey());
  const step = (name: string, at: () => string, fn: string, ...args: Val[]) =>
    once(`house ${i} ${name}`, () => chain.call(h, at(), fn, ...args).then((s) => (fn === "open_vault" ? s.value : s.hash)));
  await step("name", () => registry, "register_player", p, v.str(HOUSE_NAMES[i]), v.u32(0));
  await step("vault", () => registry, "open_vault", p);
  await step("funds", () => market, "claim_test_funds", p);
  await step("squad", () => squads, "first", p, squadVal({ ...recipes[i], chip: 0 }));
  await step("stake", () => state.done[`house ${i} vault`] as string, "assign", v.u32(0), v.i128(1_000 * D));
});
if (opened.length > 1) {
  const tag = `v${opened.length}`;
  await inTurn(houses, 5, (h, i) =>
    once(`house ${i} ${tag}`, () => chain.call(h, state.done[`house ${i} vault`] as string, "use_version", v.str(tag)).then((s) => s.hash)),
  );
}
await once("house", () =>
  chain.call(admin, league, "set_house", v.vec(houses.map((h) => v.addr(h.publicKey())))).then((s) => s.hash),
);
await inTurn(houses, 4, (h, i) =>
  once(`house ${i} kickoff`, () =>
    chain
      .call(channels[i % 4], kickoff, "run", v.addr(h.publicKey()), v.u32(gameweek),
        v.vec([v.struct({ owner: v.addr(h.publicKey()), pot: v.u32(0) })]))
      .then((s) => s.hash),
  ),
);
const { sequence } = await chain.server.getLatestLedger();
const since = await once("since", async () => sequence - 400);
writeFileSync(
  file(short ? ".local/short.json" : "web/src/config/testnet.json"),
  JSON.stringify({
    passphrase: Networks.TESTNET, rpc: [RPC], explorer: "https://stellar.expert/explorer/testnet",
    contracts: { registry, league, squads, prices, kickoff, market, replay, door, minis }, tokens,
    clock: { base, length: LENGTH, preseason: PRESEASON, weeks: 4 },
    house: houses.map((h) => h.publicKey()), passSigner: signer.publicKey(), keeper: keeper.publicKey(), since,
  }, null, 2) + "\n",
);
console.log("all contracts are up:", registry);
