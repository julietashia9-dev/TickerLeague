/**
 * Copies the mini-leagues made on the league contract into the mini-leagues contract, keeping their codes,
 * then seals the import so it can't be used again.
 *
 *   node scripts/move-minis.ts [--short]            copy them, and check the count
 *   node scripts/move-minis.ts [--short] --seal     then close the import for good
 *
 * The league contract can't list its mini-leagues, so they are found through every player in the local
 * service's database, which is read and never written.
 */
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Keypair } from "@stellar/stellar-sdk";
import { Chain, v } from "../src/chain.ts";

const short = process.argv.includes("--short");
const root = new URL("../../", import.meta.url);
const league = JSON.parse(readFileSync(new URL(short ? ".local/short.json" : "web/src/config/testnet.json", root), "utf8"));
const keys = JSON.parse(readFileSync(new URL(".local/keys.json", root), "utf8"));
const admin = Keypair.fromSecret(keys.admin);
const state = new URL(short ? ".local/short-state/v3/d1/miniflare-D1DatabaseObject/" : "worker/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/", root);
const file = readdirSync(state).find((f) => f.endsWith(".sqlite"));
if (!file) throw new Error("No service database found; start the service first.");
const chain = new Chain(league.rpc, league.passphrase);
const { league: old, minis } = league.contracts as { league: string; minis: string };
if (!minis) throw new Error("Deploy the mini-leagues contract first: node scripts/deploy.ts");

type Mini = { name: string; owner: string; members: string[] };
const db = new DatabaseSync(new URL(file, state), { readOnly: true });
const managers = db.prepare("SELECT player FROM players").all() as { player: string }[];
const codes = new Set<string>();
for (const { player } of managers) {
  for (const code of await chain.read<string[]>(old, "minis", v.addr(player))) codes.add(code);
}
console.log(`${managers.length} players, ${codes.size} mini-leagues`);
for (const code of codes) {
  if (await chain.read(minis, "mini", v.sym(code))) {
    console.log("already in", code);
    continue;
  }
  const m = await chain.read<Mini | null>(old, "mini", v.sym(code));
  if (!m) continue;
  await chain.call(admin, minis, "import", v.sym(code), v.str(m.name), v.addr(m.owner), v.vec(m.members.map(v.addr)));
  console.log("moved", code, m.name, `${m.members.length} members`);
}
if (process.argv.includes("--seal")) {
  await chain.call(admin, minis, "seal");
  console.log("sealed");
} else {
  console.log("Check the count above, then run again with --seal.");
}
