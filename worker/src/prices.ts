/** Reads the eight live prices, each from RedStone with a second source, and copies them across. */
import { nativeToScVal, type Keypair } from "@stellar/stellar-sdk";
import mainnet from "../../web/src/config/mainnet.json" with { type: "json" };
import { Chain, v } from "./chain.ts";

const DAY = 90_000; // RedStone writes on movement and at least daily
const QUARTER = 900;

export interface Prices {
  /** 14 decimals, in the contracts' asset order. Zero is missing or too old. */
  prices: bigint[];
  checks: bigint[];
  ledger: number;
}

export const live = () => new Chain(mainnet.rpc, mainnet.passphrase);

export async function readPrices(chain: Chain): Promise<Prices> {
  const { sequence } = await chain.server.getLatestLedger();
  const now = await chain.now();
  const feeds = mainnet.assets.map((a) => v.str(a.feed));
  type Feed = { price: bigint; write_timestamp: bigint };
  const [rows, checks] = await Promise.all([
    chain.read<Feed[]>(mainnet.redstone, "read_price_data", v.vec(feeds)),
    Promise.all(mainnet.assets.map((a) => second(chain, a, now).catch(() => 0n))),
  ]);
  const prices = rows.map((r) =>
    Number(r.write_timestamp) / 1000 + DAY < now ? 0n : r.price * 1_000_000n,
  );
  return { prices, checks, ledger: sequence };
}

/** The price to check against: Reflector, or what the asset's pool pays for about a dollar's worth. */
async function second(chain: Chain, a: (typeof mainnet.assets)[number], now: number): Promise<bigint> {
  if (a.check.reflector) {
    const got = await chain.read<{ price: bigint; timestamp: bigint } | null>(
      mainnet.reflector, "lastprice", v.variant("Other", v.sym(a.check.reflector)),
    );
    return got && Number(got.timestamp) + QUARTER >= now ? got.price : 0n;
  }
  const unit = 10_000_000n;
  const i = a.check.index!;
  const out = await chain.read<bigint>(a.check.pool!, "estimate_swap", v.u32(i), v.u32(1 - i), xdrU128(unit));
  return out * unit;
}

const xdrU128 = (n: bigint) => nativeToScVal(n, { type: "u128" });

/** True when two readings are close enough to trade on. */
export const agrees = (p: Prices, i: number) => {
  const [a, b] = [Number(p.prices[i]), Number(p.checks[i])];
  const limit = mainnet.assets[i].check.reflector ? 0.01 : 0.02;
  return a > 0 && b > 0 && Math.abs(a - b) <= a * limit;
};

export const push = (chain: Chain, mirror: Keypair, contract: string, p: Prices) =>
  chain.call(mirror, contract, "push_mirror", v.vec(p.prices.map(v.i128)), v.vec(p.checks.map(v.i128)), v.u32(p.ledger));
