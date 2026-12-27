/** Squad rules and scoring, matching contracts/types. The contracts decide; this is for display. */
import { isDefender, isKeeper } from "./assets.ts";

export const CHIPS = ["None", "Bench Boost", "Free Hit", "Triple Captain", "Wildcard"] as const;
export const Chip = { None: 0, BenchBoost: 1, FreeHit: 2, TripleCaptain: 3, Wildcard: 4 } as const;

export interface Squad {
  starters: number[];
  /** Tenths of the money on each starter. */
  shares: number[];
  bench: number[];
  captain: number;
  vice: number;
  chip: number;
}

export const RULES: Record<number, string> = {
  1: "a squad is five starters and two on the bench",
  2: "one of the assets isn’t on the list",
  3: "the same asset is in it twice",
  4: "exactly one keeper has to start",
  5: "each starter takes 10% to 40%, adding up to 100%",
  6: "the captain and vice-captain have to be two different starters",
  7: "that chip isn’t open in this division yet",
  8: "you’ve played that chip this season",
};

export const chipOpen = (chip: number, division: number) =>
  (chip !== Chip.TripleCaptain && chip !== Chip.Wildcard) || division <= 3;

/** The number of the rule a squad breaks, or 0. */
export function check(s: Squad): number {
  if (s.starters.length !== 5 || s.bench.length !== 2 || s.shares.length !== 5) return 1;
  const all = [...s.starters, ...s.bench];
  if (all.some((a) => a < 0 || a > 7)) return 2;
  if (new Set(all).size !== 7) return 3;
  if (s.starters.filter(isKeeper).length !== 1) return 4;
  if (s.shares.some((x) => x < 1 || x > 4) || s.shares.reduce((a, b) => a + b) !== 10) return 5;
  if (s.captain === s.vice || !s.starters.includes(s.captain) || !s.starters.includes(s.vice)) return 6;
  return 0;
}

export const transfersFrom = (now: Squad, before: Squad) =>
  now.starters.filter((a) => !before.starters.includes(a)).length;

export interface Line {
  asset: (number | null)[];
  share: number[];
  bench: (number | null)[];
  captain: number | null;
}

/** The five that really play, once assets that can't are replaced from the bench. */
export function lineUp(s: Squad, playable = 0xff): Line {
  const ok = (a: number) => (playable & (1 << a)) !== 0;
  const used = [false, false];
  const asset = s.starters.map((a) => {
    if (ok(a)) return a;
    const b = s.bench.findIndex((x, i) => !used[i] && ok(x) && isKeeper(x) === isKeeper(a));
    if (b < 0) return null;
    used[b] = true;
    return s.bench[b];
  });
  return {
    asset,
    share: s.shares,
    bench: s.bench.map((a, i) => (!used[i] && ok(a) ? a : null)),
    captain: [s.captain, s.vice].find(ok) ?? null,
  };
}

export interface Score {
  points: number;
  /** Money return as a fraction. */
  ret: number;
  cleanSheet: boolean;
  solidDefence: boolean;
  redCard: boolean;
  /** Points from each starter, then each bench place. */
  each: number[];
  moves: number[];
}

/** Points with one decimal. Prices are plain dollars. */
export function score(line: Line, chip: number, open: number[], close: number[], extra = 0): Score {
  const moves = open.map((o, i) => (o > 0 && close[i] > 0 ? close[i] / o - 1 : 0));
  let [sum, ret] = [0, 0];
  let [cleanSheet, defenders, fell] = [false, false, false];
  const each = line.asset.map((a, i) => {
    if (a === null) return 0;
    const m = moves[a] * line.share[i];
    ret += m / 10;
    if (isKeeper(a)) cleanSheet = close[a] > 0 && Math.abs(close[a] - 1) <= 0.005;
    if (isDefender(a)) {
      defenders = true;
      fell ||= moves[a] < 0;
    }
    const points = m * 50 * (line.captain === a ? (chip === Chip.TripleCaptain ? 3 : 2) : 1);
    sum += points;
    return points;
  });
  for (const a of line.bench) {
    const points = chip === Chip.BenchBoost && a !== null ? moves[a] * 100 : 0;
    sum += points;
    each.push(points);
  }
  const solidDefence = defenders && !fell;
  const redCard = ret < -0.05;
  const total = sum + (cleanSheet ? 4 : 0) + (solidDefence ? 4 : 0) - (redCard ? 10 : 0) - 4 * extra;
  const points = (Math.sign(total) * Math.round(Math.abs(total) * 10 + 1e-9)) / 10;
  return { points, ret, cleanSheet, solidDefence, redCard, each, moves };
}

/** Which way a value went, with a sign as well as a colour. */
export const sign = (n: number, digits: number) => (Math.abs(n) < 0.5 / 10 ** digits ? "" : n > 0 ? "+" : "−");
export const signed = (n: number, digits = 1) => `${sign(n, digits)}${Math.abs(n).toFixed(digits)}`;
