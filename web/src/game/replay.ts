/** Five past seasons played by the live game's rules, matching contracts/replay. */
import data from "./replay-data.json" with { type: "json" };
import { Chip, lineUp, score, transfersFrom, type Squad } from "./squad.ts";

export const WEEKS = 4;
export const HOUSE = data.names;
export const HOUSE_SQUADS = data.house as Squad[];
export const YOU = 99;

export interface Run {
  division: number;
  week: number;
  points: number;
  /** Value of one dollar put in when the season began. */
  index: number;
  free: number;
  chips: number;
  squad: Squad | null;
  weekly: number[];
  past: [division: number, place: number][];
}
export interface Line { who: number; points: number; index: number }

export const fresh = (division = 4, past: Run["past"] = [], squad: Squad | null = null): Run => ({
  division, week: 0, points: 0, index: 1, free: 0, chips: 0, squad, weekly: [], past,
});
/** Prices when a gameweek opened. Division 4 plays the oldest season. */
export const pricesAt = (division: number, week: number) => data.prices[(4 - division) * WEEKS + week];

export const scoreWeek = (squad: Squad, division: number, week: number, extra = 0) =>
  score(lineUp(squad), squad.chip, pricesAt(division, week), pricesAt(division, week + 1), extra);

export function playWeek(r: Run, squad: Squad): Run {
  const waived = squad.chip === Chip.Wildcard || squad.chip === Chip.FreeHit;
  let [free, extra] = [r.free, 0];
  if (r.week > 0) {
    free += 1;
    const made = r.squad ? transfersFrom(squad, r.squad) : 0;
    if (!waived) {
      extra = Math.max(0, made - free);
      free = Math.max(0, free - made);
    }
  }
  const s = scoreWeek(squad, r.division, r.week, extra);
  return {
    ...r, free,
    week: r.week + 1,
    points: Math.round((r.points + s.points) * 10) / 10,
    index: r.index * (1 + s.ret),
    chips: squad.chip ? r.chips | (1 << squad.chip) : r.chips,
    weekly: [...r.weekly, s.points],
    squad: squad.chip === Chip.FreeHit && r.squad ? r.squad : squad,
  };
}

export function standings(r: Run): Line[] {
  const rows: Line[] = [{ who: YOU, points: r.points, index: r.index }];
  HOUSE_SQUADS.forEach((squad, who) => {
    let [points, index] = [0, 1];
    for (let w = 0; w < r.week; w++) {
      const s = scoreWeek(squad, r.division, w);
      points += s.points;
      index *= 1 + s.ret;
    }
    rows.push({ who, points: Math.round(points * 10) / 10, index });
  });
  return rows.sort((a, b) => b.points - a.points || b.index - a.index);
}

/** Where a finished season sends its manager. */
export function outcome(r: Run): { place: number; next: number } {
  const place = standings(r).findIndex((l) => l.who === YOU) + 1;
  const next = place <= 3 && r.division > 0 ? r.division - 1 : place > 14 && r.division < 4 ? r.division + 1 : r.division;
  return { place, next };
}
export function nextSeason(r: Run): Run {
  const { place, next } = outcome(r);
  return fresh(next, [...r.past, [r.division, place]], r.squad);
}

/** The house squads that do best in each season, for watching one climb. */
export function climb(): Squad[] {
  return [4, 3, 2, 1, 0].map((division) => {
    const total = (s: Squad) => [0, 1, 2, 3].reduce((n, w) => n + scoreWeek(s, division, w).points, 0);
    return HOUSE_SQUADS.reduce((a, b) => (total(b) > total(a) ? b : a));
  });
}
/** The one house squad that gets furthest up on its own. */
export function climber(): number {
  const reach = HOUSE_SQUADS.map((squad) => {
    let r = fresh();
    for (let season = 0; season < 5; season++) {
      for (let w = 0; w < WEEKS; w++) r = playWeek(r, squad);
      r = nextSeason(r);
    }
    return r;
  });
  return reach.reduce((best, r, i) => (r.division < reach[best].division ? i : best), 0);
}
