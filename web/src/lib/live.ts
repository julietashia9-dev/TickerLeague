/** Points as they stand right now, before the deadline settles them. */
import { lineUp, score, type Score, type Squad } from "@/game/squad";
import type { League, Row, State } from "./service";

export function liveScore(s: State | null | undefined, squad: Squad | null | undefined, extra = 0): Score | null {
  if (!s?.open || !s.live || !squad) return null;
  return score(lineUp(squad, s.open.ok), squad.chip, s.open.prices, s.live.prices, extra);
}

export interface LiveRow extends Row {
  /** This gameweek's points so far. */
  live: number;
  total: number;
  move: number;
}
/** The table with this gameweek's live points added, and how far each manager has moved. */
export function liveTable(s: State | null | undefined, t: League): LiveRow[] {
  const running = !!s && s.season === t.season && s.playing && t.scored === s.week && !t.finished;
  return t.rows
    .map((r) => {
      const p = t.playing[r.player];
      const chip = p?.gameweek === s?.gameweek ? (p?.squad?.chip ?? 0) : 0;
      const now = running && r.starts <= s.gameweek && p?.squad ? liveScore(s, { ...p.squad, chip }, p.gameweek === s!.gameweek ? p.extra : 0) : null;
      return { ...r, live: now?.points ?? 0, total: r.points / 10 + (now?.points ?? 0), ret: (1 + r.ret) * (1 + (now?.ret ?? 0)) - 1, move: 0 };
    })
    .sort((a, b) => b.total - a.total || b.ret - a.ret || a.transfers - b.transfers)
    .map((r, i) => ({ ...r, move: r.place - (i + 1), place: i + 1 }));
}
