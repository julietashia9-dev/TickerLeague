/** Builds contract calls and reads contracts. Nothing in here can sign. */
import {
  Account, Address, BASE_FEE, Contract, hash, nativeToScVal, Operation, rpc, scValToNative, TransactionBuilder, xdr,
} from "@stellar/stellar-sdk";
import mainnet from "@/config/mainnet.json";
import league from "@/config/testnet.json";
import type { Squad } from "@/game/squad";

export { league };
export type Val = xdr.ScVal;
type Scope = keyof typeof league.contracts;

export const v = {
  u32: (n: number): Val => nativeToScVal(n, { type: "u32" }),
  i128: (n: number | bigint): Val => nativeToScVal(BigInt(n), { type: "i128" }),
  bool: (b: boolean): Val => xdr.ScVal.scvBool(b),
  addr: (a: string): Val => new Address(a).toScVal(),
  str: (s: string): Val => nativeToScVal(s, { type: "string" }),
  sym: (s: string): Val => nativeToScVal(s, { type: "symbol" }),
  bytes: (b: Uint8Array): Val => nativeToScVal(b, { type: "bytes" }),
  vec: (items: Val[]): Val => xdr.ScVal.scvVec(items),
  struct: (fields: Record<string, Val>): Val =>
    xdr.ScVal.scvMap(
      Object.keys(fields)
        .sort()
        .map((k) => new xdr.ScMapEntry({ key: v.sym(k), val: fields[k] })),
    ),
};

export const squadVal = (s: Squad): Val =>
  v.struct({
    starters: v.vec(s.starters.map(v.u32)),
    shares: v.vec(s.shares.map(v.u32)),
    bench: v.vec(s.bench.map(v.u32)),
    captain: v.u32(s.captain),
    vice: v.u32(s.vice),
    chip: v.u32(s.chip),
  });

/** What a contract said no with, by the numbers in contracts/types/src/errors.rs. */
export class Refused extends Error {
  code: number | null;
  constructor(detail: string, code?: number | null) {
    const found = /Error\(Contract, #(\d+)\)/.exec(detail);
    super(detail.slice(0, 200));
    this.code = code ?? (found ? Number(found[1]) : null);
  }
}

/** A page on the public explorer. */
export const explorer = (kind: "tx" | "contract" | "account", id: string) => `${league.explorer}/${kind}/${id}`;

export const server = new rpc.Server(league.rpc[0]);
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
export const contractOf = (to: Scope | string) => (to in league.contracts ? league.contracts[to as Scope] : to);

export function call(to: Scope | string, fn: string, args: Val[]): xdr.HostFunction {
  return xdr.HostFunction.hostFunctionTypeInvokeContract(
    new xdr.InvokeContractArgs({ contractAddress: new Address(contractOf(to)).toScAddress(), functionName: fn, args }),
  );
}

export async function simulate(func: xdr.HostFunction, on = server, passphrase = league.passphrase) {
  const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(Operation.invokeHostFunction({ func, auth: [] }))
    .setTimeout(60)
    .build();
  const sim = await on.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Refused(sim.error);
  return sim;
}

/** The published version a vault runs, from the tag its code points at. */
export async function vaultVersion(vault: string): Promise<string | null> {
  const { entries } = await server.getLedgerEntries(new Contract(vault).getFootprint());
  const data = entries[0]?.val;
  if (data?.type !== "contractData" || data.contractData.val.type !== "scvContractInstance") return null;
  const code = data.contractData.val.instance.executable as unknown as { externalRef?: { tag: unknown } };
  return code.externalRef ? String(code.externalRef.tag) : null;
}

export async function read<T>(to: Scope | string, fn: string, ...args: Val[]): Promise<T> {
  return scValToNative((await simulate(call(to, fn, args))).result!.retval) as T;
}

/** Dollars in the real pool an asset trades in, read live. Null for USDC, which everything trades against. */
export async function poolSize(id: number, prices: number[]): Promise<number | null> {
  const hop = mainnet.assets[id].route[0];
  if (!hop) return null;
  const { result } = await simulate(call(hop.pool, "get_reserves", []), new rpc.Server(mainnet.rpc[0]), mainnet.passphrase);
  const reserves = scValToNative(result!.retval) as bigint[];
  return hop.tokens.reduce((sum, token, i) => {
    const which = mainnet.assets.findIndex((a) => a.token === token);
    return sum + (Number(reserves[i]) / (which === 7 ? 1e8 : 1e7)) * (prices[which] ?? 0);
  }, 0);
}

/** The same fingerprint the squads contract works out, made here so nobody sees the squad. */
export function fingerprint(player: string, gameweek: number, squad: Squad, salt: Uint8Array): Uint8Array {
  const message = v.vec([v.addr(league.contracts.squads), v.addr(player), v.u32(gameweek), squadVal(squad), v.bytes(salt)]);
  return hash(message.toXdr() as never) as unknown as Uint8Array;
}
