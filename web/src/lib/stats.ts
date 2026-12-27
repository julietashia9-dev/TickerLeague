"use client";
/** FPL's numbers for each asset: form, recent points, who holds it, and any news that stops it playing. */
import { copy } from "@/copy";
import { isKeeper } from "@/game/assets";
import { lineUp, score, type Squad } from "@/game/squad";
import { useService, type State } from "./service";

export interface Pulse {
  gameweek: number;
  managers: number;
  started: number[];
  benched: number[];
  captained: number[];
  bought: number[];
  sold: number[];
  chips: number[];
  transfers: number;
  /** Tenths of a point, like every stored score. */
  average: number | null;
  highest: { player: string; name: string | null; points: number } | null;
}
export interface Stats {
  pulse: Pulse[];
  /** Each asset's own points per finished gameweek, as a starter on 20%. Null when its price was missing. */
  points: { gameweek: number; points: (number | null)[] }[];
}

export const useStats = () => useService<Stats>("stats", 120);

export interface AssetLine {
  /** Average of the last three finished gameweeks. */
  form: number | null;
  last: { gameweek: number; points: number | null }[];
  total: number;
  /** Shares of managers, 0 to 1, in the latest gameweek with known squads. */
  held: number | null;
  started: number | null;
  captained: number | null;
  bought: number;
  sold: number;
}

export function lineFor(s: Stats | null | undefined, id: number): AssetLine {
  const done = s?.points ?? [];
  const last = done.slice(-3).map((g) => ({ gameweek: g.gameweek, points: g.points[id] }));
  const known = last.filter((g) => g.points !== null);
  const p = s?.pulse.findLast((x) => x.managers > 0);
  const share = (n: number) => (p ? n / p.managers : null);
  return {
    form: known.length ? Math.round((known.reduce((a, g) => a + g.points!, 0) / known.length) * 10) / 10 : null,
    last,
    total: Math.round(done.reduce((a, g) => a + (g.points[id] ?? 0), 0) * 10) / 10,
    held: share(p ? p.started[id] + p.benched[id] : 0),
    started: share(p?.started[id] ?? 0),
    captained: share(p?.captained[id] ?? 0),
    bought: p?.bought[id] ?? 0,
    sold: p?.sold[id] ?? 0,
  };
}

export type Flag = "out" | "doubt" | null;

/** Like FPL's injury news: why an asset might not play this gameweek. */
export function news(s: State | null | undefined, id: number, paused = false): { flag: Flag; text: string } | null {
  const n = copy.news;
  if (paused) return { flag: "out", text: n.paused };
  if (!s) return null;
  const live = s.live?.prices[id] ?? 0;
  if (s.open && !(s.open.ok & (1 << id))) return { flag: "out", text: n.disputed };
  if (!live) return { flag: "doubt", text: n.missing };
  if (isKeeper(id)) {
    const off = Math.abs(live - 1);
    if (off > 0.02) return { flag: "out", text: n.peg };
    if (off > 0.005) return { flag: "doubt", text: n.noClean };
  }
  return null;
}

/** The best legal five of a gameweek, each on 20%, with the top scorer as captain. Like FPL's Team of the Week. */
export function dreamTeam(points: (number | null)[]): { squad: Squad; points: number } {
  const p = (a: number) => points[a] ?? -Infinity;
  const keeper = p(0) >= p(1) ? 0 : 1;
  const rest = [2, 3, 4, 5, 6, 7].sort((a, b) => p(b) - p(a));
  const starters = [keeper, ...rest.slice(0, 4)];
  const [captain, vice] = [...starters].sort((a, b) => p(b) - p(a));
  const squad = { starters, shares: [2, 2, 2, 2, 2], bench: [1 - keeper, rest[4]], captain, vice, chip: 0 };
  const line = lineUp(squad);
  const closes = points.map((x) => 1 + (x ?? 0) / 100);
  return { squad, points: score(line, 0, Array(8).fill(1), closes).points };
}

/** The asset with the most points in a gameweek. */
export const assetOfTheWeek = (points: (number | null)[]) =>
  points.reduce<number | null>((best, x, a) => (x !== null && (best === null || x > points[best]!) ? a : best), null);
