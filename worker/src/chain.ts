/** Everything that talks to a Stellar network goes through here. */
import {
  Account, Address, BASE_FEE, Keypair, Operation, rpc, scValToNative, TransactionBuilder, xdr, nativeToScVal,
} from "@stellar/stellar-sdk";

export type Val = xdr.ScVal;

/** Builders for contract arguments. Structs are maps with sorted keys, which `struct` takes care of. */
export const v = {
  u32: (n: number): Val => nativeToScVal(n, { type: "u32" }),
  u64: (n: number | bigint): Val => nativeToScVal(n, { type: "u64" }),
  u128: (n: number | bigint): Val => nativeToScVal(BigInt(n), { type: "u128" }),
  i128: (n: number | bigint): Val => nativeToScVal(BigInt(n), { type: "i128" }),
  bool: (b: boolean): Val => xdr.ScVal.scvBool(b),
  addr: (a: string): Val => new Address(a).toScVal(),
  str: (s: string): Val => nativeToScVal(s, { type: "string" }),
  sym: (s: string): Val => nativeToScVal(s, { type: "symbol" }),
  bytes: (b: Uint8Array): Val => nativeToScVal(b, { type: "bytes" }),
  vec: (items: Val[]): Val => xdr.ScVal.scvVec(items),
  none: (): Val => xdr.ScVal.scvVoid(),
  struct: (fields: Record<string, Val>): Val =>
    xdr.ScVal.scvMap(
      Object.keys(fields)
        .sort()
        .map((k) => new xdr.ScMapEntry({ key: v.sym(k), val: fields[k] })),
    ),
  /** An enum value that carries data. */
  variant: (name: string, ...values: Val[]): Val => xdr.ScVal.scvVec([v.sym(name), ...values]),
};

export const squadVal = (s: {
  starters: number[]; shares: number[]; bench: number[]; captain: number; vice: number; chip: number;
}): Val =>
  v.struct({
    starters: v.vec(s.starters.map(v.u32)),
    shares: v.vec(s.shares.map(v.u32)),
    bench: v.vec(s.bench.map(v.u32)),
    captain: v.u32(s.captain),
    vice: v.u32(s.vice),
    chip: v.u32(s.chip),
  });

/** A call the contract refused. `code` is one of ours, from contracts/types/src/errors.rs. */
export class Refused extends Error {
  code: number | null;
  constructor(detail: string) {
    const code = /Error\(Contract, #(\d+)\)/.exec(detail);
    super(code ? `contract error ${code[1]}` : detail.slice(0, 400));
    this.code = code ? Number(code[1]) : null;
  }
}
/** Fine when it was worked out, but something it relies on changed before it ran. */
export class Clashed extends Refused {}
/** Another transaction from the same account went first, so this one's sequence number is used up. */
class Behind extends Clashed {}
/** Sent, but no result yet. It may still land, so it must not be sent again. */
export class Pending extends Error {
  hash: string;
  constructor(hash: string) {
    super(`no result yet for ${hash}`);
    this.hash = hash;
  }
}

export interface Sent {
  hash: string;
  ledger: number;
  value: unknown;
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export class Chain {
  server: rpc.Server;
  passphrase: string;
  private backups: string[];

  constructor(urls: string[], passphrase: string) {
    const [first, ...backups] = urls;
    this.server = new rpc.Server(first);
    this.backups = backups;
    this.passphrase = passphrase;
  }

  /** Tries once more on each backup provider when one can't be reached. */
  private async steady<T>(ask: () => Promise<T>): Promise<T> {
    for (let left = this.backups.length + 1; ; left--) {
      try {
        return await ask();
      } catch (e) {
        const why = e instanceof Error ? e.message.slice(0, 200) : "no answer";
        if (left <= 0) throw new Error(`network: ${why}`);
        const next = this.backups.shift();
        if (next) {
          this.backups.push(this.server.serverURL.toString());
          this.server = new rpc.Server(next);
        }
      }
    }
  }

  func(contract: string, fn: string, args: Val[]): xdr.HostFunction {
    return xdr.HostFunction.hostFunctionTypeInvokeContract(
      new xdr.InvokeContractArgs({
        contractAddress: new Address(contract).toScAddress(),
        functionName: fn,
        args,
      }),
    );
  }

  /** Reads from a contract without sending anything. */
  async read<T = unknown>(contract: string, fn: string, ...args: Val[]): Promise<T> {
    const source = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: this.passphrase })
      .addOperation(Operation.invokeHostFunction({ func: this.func(contract, fn, args), auth: [] }))
      .setTimeout(60)
      .build();
    const sim = await this.steady(() => this.server.simulateTransaction(tx));
    if (rpc.Api.isSimulationError(sim)) throw new Refused(sim.error);
    return scValToNative(sim.result!.retval) as T;
  }

  /** One stored value from each of many contracts, in a single call. Null where there's nothing. */
  async stored<T = unknown>(wanted: { contract: string; key: Val }[]): Promise<(T | null)[]> {
    const keys = wanted.map(({ contract, key }) =>
      xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({ contract: new Address(contract).toScAddress(), key, durability: xdr.ContractDataDurability.persistent }),
      ),
    );
    const found = new Map<string, T>();
    for (let i = 0; i < keys.length; i += 200) {
      const { entries } = await this.steady(() => this.server.getLedgerEntries(...keys.slice(i, i + 200)));
      for (const { key, val } of entries) {
        if (val.type === "contractData") found.set(key.toXdr("base64"), scValToNative(val.contractData.val) as T);
      }
    }
    return keys.map((k) => found.get(k.toXdr("base64")) ?? null);
  }

  call(signer: Keypair, contract: string, fn: string, ...args: Val[]): Promise<Sent> {
    return this.send(signer, this.func(contract, fn, args));
  }

  /**
   * Simulates, signs, sends and waits. `auth` holds entries somebody else has already signed.
   * `guarded` refuses a call that would need the paying account's own approval.
   */
  async send(signer: Keypair, func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[] = [], guarded = false): Promise<Sent> {
    // An account shared with another service can lose the race for its next sequence number.
    for (let i = 1; ; i++) {
      try {
        return await this.sendOnce(signer, func, auth, guarded);
      } catch (e) {
        if (!(e instanceof Behind) || i === 4) throw e;
        await wait(500 + Math.random() * 1_000 * i);
      }
    }
  }

  private async sendOnce(signer: Keypair, func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[], guarded: boolean): Promise<Sent> {
    const source = await this.steady(() => this.server.getAccount(signer.publicKey()));
    const tx = new TransactionBuilder(source, { fee: "10000", networkPassphrase: this.passphrase })
      .addOperation(Operation.invokeHostFunction({ func, auth }))
      .setTimeout(90)
      .build();
    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new Refused(sim.error);
    if (guarded && !auth.length && sim.result?.auth.length) throw new Error("That request isn’t signed.");
    const ready = rpc.assembleTransaction(tx, sim).build();
    ready.sign(signer);
    return this.submit(ready);
  }

  /** Sends a plain operation, such as opening an account. */
  async pay(signer: Keypair, op: xdr.Operation): Promise<Sent> {
    const source = await this.steady(() => this.server.getAccount(signer.publicKey()));
    const tx = new TransactionBuilder(source, { fee: "10000", networkPassphrase: this.passphrase })
      .addOperation(op)
      .setTimeout(90)
      .build();
    tx.sign(signer);
    return this.submit(tx);
  }

  async submit(tx: Parameters<rpc.Server["sendTransaction"]>[0]): Promise<Sent> {
    let sent = await this.server.sendTransaction(tx);
    for (let i = 0; sent.status === "TRY_AGAIN_LATER" && i < 5; i++) {
      await wait(2_000);
      sent = await this.server.sendTransaction(tx);
    }
    // It never reached the network, so it's safe to work out and send again.
    if (sent.status === "ERROR") {
      const why = `not accepted: ${sent.errorResult?.toXdr("base64")}`;
      throw sent.errorResult?.result.type === "txBadSeq" ? new Behind(why) : new Clashed(why);
    }
    for (let i = 0; i < 40; i++) {
      await wait(1_500);
      const got = await this.server.getTransaction(sent.hash);
      if (got.status === "SUCCESS") {
        return { hash: sent.hash, ledger: got.ledger, value: got.returnValue ? scValToNative(got.returnValue) : null };
      }
      if (got.status === "FAILED") throw new Clashed(`failed ${sent.hash}`);
    }
    throw new Pending(sent.hash);
  }

  /** The network's own time, which every countdown uses. */
  async now(): Promise<number> {
    const l = await this.steady(() => this.server.getLatestLedger());
    return Number(l.closeTime ?? Math.floor(Date.now() / 1000));
  }
}
