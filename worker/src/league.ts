/** Which contracts this service looks after, and the accounts that pay for its work. */
import { Keypair, type xdr } from "@stellar/stellar-sdk";
import testnet from "../../web/src/config/testnet.json" with { type: "json" };
import type { Clock } from "../../web/src/game/clock.ts";
import { Chain, Clashed, type Sent, type Val } from "./chain.ts";

export interface League {
  passphrase: string;
  rpc: string[];
  explorer: string;
  contracts: Record<"registry" | "league" | "squads" | "prices" | "kickoff" | "market" | "replay" | "door" | "minis", string>;
  tokens: string[];
  clock: Clock;
  house: string[];
  passSigner: string;
  keeper: string;
  since: number;
}

export interface Secrets {
  KEEPER: string;
  PASS_SIGNER: string;
  /** Comma-separated accounts that pay fees for the service's own steps and for players. */
  RUNNERS: string;
  SPONSORS: string;
  /** Points the service at another set of contracts, for the full-season test. */
  LEAGUE?: string;
}

export const leagueOf = (env: Pick<Secrets, "LEAGUE">): League =>
  env.LEAGUE ? (JSON.parse(env.LEAGUE) as League) : (testnet as League);

/** Fee-paying accounts used side by side. Each sends one transaction at a time. */
const TRIES = 5;

export class Fleet {
  private chain: Chain;
  private free: Keypair[];
  private waiting: ((k: Keypair) => void)[] = [];

  constructor(chain: Chain, secrets: string) {
    this.chain = chain;
    this.free = secrets.split(",").filter(Boolean).map((s) => Keypair.fromSecret(s));
  }
  async with<T>(run: (k: Keypair) => Promise<T>): Promise<T> {
    const k = this.free.pop() ?? (await new Promise<Keypair>((got) => this.waiting.push(got)));
    try {
      return await run(k);
    } finally {
      const next = this.waiting.shift();
      if (next) next(k);
      else this.free.unshift(k);
    }
  }
  /**
   * Sends a call, and works it out again if something it touches changed first: two players going
   * for the same seat, say. A call that failed on chain hasn't used up anybody's approval.
   */
  async send(func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[] = [], guarded = false): Promise<Sent> {
    for (let i = 1; ; i++) {
      try {
        return await this.with((k) => this.chain.send(k, func, auth, guarded));
      } catch (e) {
        if (!(e instanceof Clashed) || i === TRIES) throw e;
        await new Promise((r) => setTimeout(r, Math.random() * 1_500 * i));
      }
    }
  }
  call(contract: string, fn: string, ...args: Val[]): Promise<Sent> {
    return this.send(this.chain.func(contract, fn, args));
  }
}
