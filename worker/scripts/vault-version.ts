/**
 * Publishes the vault as it's built now as a new version. Vaults move to it only when their owner chooses.
 *
 *   node scripts/vault-version.ts
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Keypair, Networks, Operation, rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import { Chain, v } from "../src/chain.ts";

const root = new URL("../../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root));
const keys = JSON.parse(read(".local/keys.json").toString("utf8"));
const registry = JSON.parse(read(".local/deploy.json").toString("utf8"))["deploy registry"] as string;
const admin = Keypair.fromSecret(keys.admin);
const chain = new Chain(["https://soroban-testnet.stellar.org"], Networks.TESTNET);

const wasm = read("contracts/target/wasm32v1-none/release/vault.wasm");
const hash = createHash("sha256").update(wasm).digest();
const upload = new TransactionBuilder(await chain.server.getAccount(admin.publicKey()), { fee: "10000", networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.uploadContractWasm({ wasm }))
  .setTimeout(90)
  .build();
const sim = await chain.server.simulateTransaction(upload);
if (rpc.Api.isSimulationError(sim)) {
  if (!/exist/i.test(sim.error)) throw new Error(sim.error.slice(0, 400));
} else {
  const ready = rpc.assembleTransaction(upload, sim).build();
  ready.sign(admin);
  await chain.submit(ready);
}
const latest = await chain.read<string>(registry, "latest");
const tag = `v${Number(latest.replace(/\D/g, "") || 1) + 1}`;
const sent = await chain.call(admin, registry, "publish_version", v.str(tag), v.bytes(hash));
console.log(`was ${latest}, published ${tag} ${hash.toString("hex").slice(0, 8)} in ${sent.hash}`);
