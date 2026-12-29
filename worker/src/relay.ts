/** Sends what players sign. They never hold XLM, so our accounts pay the fees. */
import { Address, Operation, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Chain, Pending, Refused, v } from "./chain.ts";
import type { Fleet, League } from "./league.ts";

const PER_ACCOUNT = 60;
const PER_CONNECTION = 200;
const NEW_ADDRESSES = 40;
const HOUR = 3_600_000;
/** Changes to a player's own smart account: a second way in, or a new version of its code. */
const ACCOUNT_CALLS = ["add_context_rule", "remove_context_rule", "add_signer", "remove_signer", "upgrade", "batch_add_signer"];

export interface RelayBody {
  func: string;
  auth: string[];
}
export interface RelayAnswer {
  success: boolean;
  hash?: string;
  value?: unknown;
  error?: string;
  /** Our contract error number, for the app's own words. */
  code?: number | null;
  /** Sent, with no result yet: the app watches the hash instead of sending again. */
  pending?: boolean;
}

export class Relay {
  private used = new Map<string, number[]>();
  private accounts = new Map<string, boolean>();

  constructor(
    private chain: Chain,
    private league: League,
    private fleet: Fleet,
    private accountHash: string,
  ) {}

  private over(key: string, limit: number): boolean {
    const now = Date.now();
    const recent = (this.used.get(key) ?? []).filter((t) => now - t < HOUR);
    if (recent.length >= limit) return true;
    this.used.set(key, [...recent, now]);
    return false;
  }

  /** Who a call is for, or a reason to refuse it. */
  private async check(func: xdr.HostFunction): Promise<{ who: string } | { no: string }> {
    if (func.type === "hostFunctionTypeCreateContractV2") {
      const code = func.createContractV2.executable;
      const ok = code.type === "contractExecutableWasm" && hex(bytesOf(code.wasmHash)) === this.accountHash;
      return ok ? { who: "new account" } : { no: "only player accounts can be opened here" };
    }
    if (func.type !== "hostFunctionTypeInvokeContract") return { no: "not a contract call" };
    const call = func.invokeContract;
    const to = Address.fromScAddress(call.contractAddress).toString();
    const fn = String(call.functionName);
    const c = this.league.contracts;
    const first = call.args[0] ? scValToNative(call.args[0]) : null;
    if (Object.values(c).includes(to)) return { who: typeof first === "string" ? first : to };
    if (to === this.league.tokens[0] && fn === "transfer") return { who: String(first) };
    // Lets a wallet hold an asset it never has, so a withdrawal can land.
    if (this.league.tokens.includes(to) && fn === "trust") return { who: String(first) };
    // Only a player's own account, running our account code, gets these paid for.
    if (ACCOUNT_CALLS.includes(fn)) return (await this.isAccount(to)) ? { who: to } : { no: "only player accounts can be changed here" };
    try {
      const owner = await this.chain.read<string>(to, "owner");
      if ((await this.chain.read<string | null>(c.registry, "vault_of", v.addr(owner))) === to) return { who: owner };
    } catch {
      // Not one of our vaults.
    }
    return { no: "not one of our contracts" };
  }

  private async isAccount(contract: string): Promise<boolean> {
    if (!this.accounts.has(contract)) {
      const ok = await this.chain.server
        .getContractData(contract, xdr.ScVal.scvLedgerKeyContractInstance())
        .then((entry) => {
          if (entry.val.type !== "contractData" || entry.val.contractData.val.type !== "scvContractInstance") return false;
          const code = entry.val.contractData.val.instance.executable;
          return code.type === "contractExecutableWasm" && hex(bytesOf(code.wasmHash)) === this.accountHash;
        })
        .catch(() => false);
      // Only a yes is kept: a dropped read must not refuse an account for good.
      if (!ok) return false;
      this.accounts.set(contract, true);
    }
    return true;
  }

  /** Opens a wallet's address on this network if it has never been used here. */
  async open(address: string, connection: string): Promise<boolean> {
    const missing = await this.chain.server.getAccount(address).then(() => false, () => true);
    if (!missing) return true;
    if (this.over(`open ${connection}`, NEW_ADDRESSES)) return false;
    await this.fleet.with((k) => this.chain.pay(k, Operation.createAccount({ destination: address, startingBalance: "2" })));
    return true;
  }

  async send(body: RelayBody, connection: string): Promise<RelayAnswer> {
    let func: xdr.HostFunction;
    let auth: xdr.SorobanAuthorizationEntry[];
    try {
      func = xdr.HostFunction.fromXdr(body.func, "base64");
      auth = (body.auth ?? []).slice(0, 8).map((a) => xdr.SorobanAuthorizationEntry.fromXdr(a, "base64"));
    } catch {
      return { success: false, error: "That request couldn’t be read." };
    }
    // Our fee accounts must never authorise anything themselves.
    if (auth.some((a) => a.credentials.type === "sorobanCredentialsSourceAccount")) {
      return { success: false, error: "That request isn’t signed." };
    }
    const checked = await this.check(func);
    if ("no" in checked) return { success: false, error: checked.no };
    if (this.over(`ip ${connection}`, PER_CONNECTION) || (checked.who !== "new account" && this.over(checked.who, PER_ACCOUNT))) {
      return { success: false, error: "The league is busy right now. Your squad is saved on this phone." };
    }
    try {
      const sent = await this.fleet.send(func, auth, true);
      return { success: true, hash: sent.hash, value: sent.value };
    } catch (e) {
      if (e instanceof Pending) return { success: false, pending: true, hash: e.hash };
      return { success: false, error: (e as Error).message, code: e instanceof Refused ? e.code : null };
    }
  }
}

const bytesOf = (x: unknown): Uint8Array =>
  x instanceof Uint8Array ? x : ((x as { value?: Uint8Array; hash?: Uint8Array }).value ?? (x as { hash: Uint8Array }).hash);
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
