/**
 * Head-to-head and cup play for a mini-league, worked out from gameweek scores already on chain. Nothing
 * here is stored: the same members and scores always give the same fixtures, tables and brackets.
 */

/** Points by player, per gameweek, in tenths like every stored score. */
export type Scores = Map<number, Map<string, number>>;

export interface Fixture {
  gameweek: number;
  home: string;
  away: string | null;
  homePoints: number | null;
  awayPoints: number | null;
}
export interface H2hRow {
  player: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  /** 3 for a win, 1 for a draw. */
  points: number;
  /** Gameweek points scored, to split ties. */
  scored: number;
}

/** A fixed order for a set of members, so everybody sees the same draw. */
const seeded = (members: string[]) => [...new Set(members)].sort();

/** Round-robin by the circle method. An odd count gives one member a rest each round. */
export function rounds(members: string[]): [string, string | null][][] {
  const list: (string | null)[] = seeded(members);
  if (list.length < 2) return [];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const out: [string, string | null][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const round: [string, string | null][] = [];
    for (let i = 0; i < n / 2; i++) {
      const [a, b] = [list[i], list[n - 1 - i]];
      if (a === null) round.push([b!, null]);
      else round.push([a, b]);
    }
    out.push(round);
    // Keep the first in place and turn the rest.
    list.splice(1, 0, list.pop()!);
  }
  return out;
}

export function headToHead(members: string[], gameweeks: number[], scores: Scores) {
  const schedule = rounds(members);
  const fixtures: Fixture[] = [];
  const table = new Map<string, H2hRow>(seeded(members).map((p) => [p, { player: p, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scored: 0 }]));
  gameweeks.forEach((g, i) => {
    if (!schedule.length) return;
    const got = scores.get(g);
    for (const [home, away] of schedule[i % schedule.length]) {
      const [h, a] = [got?.get(home) ?? null, away ? (got?.get(away) ?? null) : null];
      fixtures.push({ gameweek: g, home, away, homePoints: h, awayPoints: a });
      if (!got || !away) continue;
      const [x, y] = [table.get(home)!, table.get(away)!];
      const [hp, ap] = [h ?? 0, a ?? 0];
      x.played++;
      y.played++;
      x.scored += hp;
      y.scored += ap;
      if (hp === ap) {
        x.drawn++;
        y.drawn++;
        x.points++;
        y.points++;
      } else {
        const [w, l] = hp > ap ? [x, y] : [y, x];
        w.won++;
        l.lost++;
        w.points += 3;
      }
    }
  });
  const rows = [...table.values()].sort((a, b) => b.points - a.points || b.scored - a.scored || a.player.localeCompare(b.player));
  return { fixtures, rows };
}

export interface Tie {
  gameweek: number;
  a: string | null;
  b: string | null;
  aPoints: number | null;
  bPoints: number | null;
  winner: string | null;
}

/**
 * A knockout, one round a gameweek from the first. The bracket is the next power of two: the first seeds
 * get a rest in round one. A level tie goes to whoever has more points this season so far.
 */
export function cup(members: string[], gameweeks: number[], scores: Scores) {
  const seeds = seeded(members);
  if (seeds.length < 2) return { rounds: [] as Tie[][], winner: null as string | null };
  let size = 1;
  while (size < seeds.length) size *= 2;
  // Standard seeding, so the first two can only meet in the final.
  let order = [0];
  while (order.length < size) order = order.flatMap((s) => [s, order.length * 2 - 1 - s]);
  let alive: (string | null)[] = order.map((s) => seeds[s] ?? null);
  const so = (p: string, upTo: number) => gameweeks.filter((g) => g <= upTo).reduce((t, g) => t + (scores.get(g)?.get(p) ?? 0), 0);
  const out: Tie[][] = [];
  for (let r = 0; alive.length > 1; r++) {
    const g = gameweeks[r];
    const got = g === undefined ? undefined : scores.get(g);
    const ties: Tie[] = [];
    for (let i = 0; i < alive.length; i += 2) {
      const [a, b] = [alive[i], alive[i + 1]];
      const [ap, bp] = [a && got ? (got.get(a) ?? 0) : null, b && got ? (got.get(b) ?? 0) : null];
      let winner: string | null = null;
      if (!a || !b) winner = a ?? b;
      else if (got) winner = ap! !== bp! ? (ap! > bp! ? a : b) : so(a, g!) >= so(b, g!) ? a : b;
      ties.push({ gameweek: g ?? -1, a, b, aPoints: ap, bPoints: bp, winner });
    }
    out.push(ties);
    if (ties.some((t) => t.a && t.b && !t.winner)) break;
    alive = ties.map((t) => t.winner);
  }
  const last = out.at(-1);
  return { rounds: out, winner: last?.length === 1 ? last[0].winner : null };
}
