/**
 * Tries a withdrawal to a wallet that has never held USDC, then a deposit to a tagged address.
 *   node scripts/try-deposit.ts [vault to send to] [pot]
 */
import { hash, Keypair, StrKey, Address } from "@stellar/stellar-sdk";
import { v } from "../src/chain.ts";
import { act, chain, league } from "./play.ts";

const service = process.env.SERVICE ?? "http://localhost:8787";
const me = Keypair.fromRawEd25519Seed(hash(`deposit ${Date.now()}`) as never);
const who = v.addr(me.publicKey());
const usdc = league.tokens[0];
await fetch(`${service}/open`, { method: "POST", body: JSON.stringify({ address: me.publicKey() }) });
await act(me, league.contracts.registry, "register_player", who, v.str(`Try${Date.now().toString(36).slice(-6)}`), v.u32(1));
await act(me, league.contracts.registry, "open_vault", who);
const vault = await chain.read<string>(league.contracts.registry, "vault_of", who);
const target = process.argv[2] ?? vault;
const pot = BigInt(process.argv[3] ?? 3);
await act(me, league.contracts.market, "claim_test_funds", who);
await act(me, usdc, "trust", who);
await act(me, vault, "withdraw", who, v.i128(250_000_000));
console.log("withdrew to a wallet that had never held USDC:", await chain.read(usdc, "balance", who));
const raw = new Uint8Array(40);
raw.set(StrKey.decodeContract(target));
new DataView(raw.buffer).setBigUint64(32, pot);
const tagged = StrKey.encodeMuxedContract(raw as never);
await act(me, usdc, "transfer", who, new Address(tagged).toScVal(), v.i128(200_000_000));
console.log("sent to", tagged);
await new Promise((r) => setTimeout(r, 4_000));
const got = await (await fetch(`${service}/deposits/${target}`)).json();
console.log("the service sees:", got, "cash:", await chain.read(target, "cash"));
