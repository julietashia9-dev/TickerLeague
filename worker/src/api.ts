/** What the app can read. Nothing here can change anything. */
import { currentGameweek, deadline, firstOf, nextGameweek, weekOf } from "../../web/src/game/clock.ts";
import type { League } from "./league.ts";

type Db = D1Database;
const all = async <T = Record<string, unknown>>(db: Db, sql: string, ...x: unknown[]) =>
  (await db.prepare(sql).bind(...x).all<T>()).results;
const one = <T = Record<string, unknown>>(db: Db, sql: string, ...x: unknown[]) => db.prepare(sql).bind(...x).first<T>();

const TABLE = `SELECT e.player, p.name, e.points, e.ret, e.weeks, e.transfers, e.house, e.place, e.starts, p.club
  FROM entries e LEFT JOIN players p ON p.player = e.player
  WHERE e.season = ? AND e.division = ? AND e.number = ? ORDER BY e.place`;
const SNAPSHOT = "SELECT gameweek, prices, ok, one_source, tx FROM snapshots WHERE gameweek = ?";
const parsed = (r: Record<string, unknown> | null) => r && { ...r, prices: JSON.parse(String(r.prices)) };
const squadRow = (r: Record<string, unknown>) => ({ ...r, squad: r.squad ? JSON.parse(String(r.squad)) : null });

/** The clock, the live prices and everything a countdown needs. */
export async function state(db: Db, league: League, now: number) {
  const g = currentGameweek(league.clock, now);
  const [tick, open, before, jobs] = await Promise.all([
    one<{ at: number; prices: string }>(db, "SELECT * FROM ticks ORDER BY at DESC LIMIT 1"),
    one(db, SNAPSHOT, g),
    one(db, SNAPSHOT, g - 1),
    one<{ value: string }>(db, "SELECT value FROM cursors WHERE name = 'jobs'"),
  ]);
  return {
    now, gameweek: g, ...weekOf(league.clock, g), next: nextGameweek(league.clock, now),
    deadline: deadline(league.clock, nextGameweek(league.clock, now)),
    live: tick && { at: tick.at, prices: JSON.parse(tick.prices) },
    open: parsed(open), before: parsed(before),
    late: !open && now - deadline(league.clock, g) > 120,
    jobs: jobs ? JSON.parse(jobs.value) : null,
  };
}

/** The prices a gameweek opened and closed at. */
export async function gameweek(db: Db, g: number) {
  const [open, close] = await Promise.all([one(db, SNAPSHOT, g), one(db, SNAPSHOT, g + 1)]);
  return open && close && { open: parsed(open), close: parsed(close) };
}

export async function player(db: Db, address: string) {
  const who = await one(db, "SELECT * FROM players WHERE player = ?", address);
  if (!who) return null;
  const [entries, squads, scores, offers, moves, pots, trades, earned] = await Promise.all([
    all(db, "SELECT * FROM entries WHERE player = ? ORDER BY season DESC LIMIT 12", address),
    all(db, "SELECT * FROM squads WHERE player = ? ORDER BY gameweek DESC LIMIT 8", address),
    all(db, "SELECT * FROM scores WHERE player = ? ORDER BY gameweek DESC LIMIT 24", address),
    all(db, "SELECT * FROM offers WHERE player = ? ORDER BY season DESC LIMIT 4", address),
    all(db, "SELECT * FROM moves WHERE player = ? ORDER BY season DESC", address),
    all(db, "SELECT pots.*, players.name AS manager_name FROM pots LEFT JOIN players ON players.player = pots.manager WHERE owner = ?", address),
    all(db, "SELECT * FROM trades WHERE vault = ? ORDER BY at DESC LIMIT 20", who.vault ?? ""),
    all(db, "SELECT * FROM fees WHERE manager = ? ORDER BY at DESC LIMIT 20", address),
  ]);
  return { ...who, entries, squads: squads.map(squadRow), scores, offers, moves, pots, trades, earned };
}

export async function table(db: Db, season: number, division: number, number: number, gameweek: number) {
  const [league, rows, squads] = await Promise.all([
    one(db, "SELECT * FROM leagues WHERE season = ? AND division = ? AND number = ?", season, division, number),
    all(db, TABLE, season, division, number),
    all<Record<string, unknown>>(
      db,
      `SELECT s.player, s.squad, s.gameweek, s.extra FROM squads s JOIN entries e ON e.player = s.player
       WHERE e.season = ? AND e.division = ? AND e.number = ? AND s.state = 'open' AND s.gameweek <= ? ORDER BY s.gameweek`,
      season, division, number, gameweek,
    ),
  ]);
  // Squads are public once opened, so the app can show live points for the whole table.
  const playing: Record<string, unknown> = {};
  for (const s of squads) playing[String(s.player)] = squadRow(s);
  return league && { ...league, rows, playing };
}

export async function divisions(db: Db, season: number) {
  const [leagues, moves] = await Promise.all([
    all(
      db,
      `SELECT l.division, l.number, l.scored, l.finished, SUM(CASE WHEN e.house = 0 THEN 1 ELSE 0 END) AS managers
       FROM leagues l LEFT JOIN entries e ON e.season = l.season AND e.division = l.division AND e.number = l.number
       WHERE l.season = ? GROUP BY l.division, l.number ORDER BY l.division, l.number`,
      season,
    ),
    all(db, "SELECT m.*, p.name FROM moves m JOIN players p ON p.player = m.player ORDER BY m.season DESC LIMIT 30"),
  ]);
  return { season, leagues, moves };
}

/** Squads anyone can follow with test funds: house squads and Division 2 managers. */
export async function managers(db: Db, league: League) {
  const marks = league.house.map(() => "?").join(",");
  const rows = await all(
    db,
    `SELECT p.player, p.name, p.division, p.vault, p.accepting,
       (SELECT COUNT(*) FROM pots WHERE manager = p.player AND owner != p.player AND open = 1) AS followers,
       (SELECT s.squad FROM squads s WHERE s.player = p.player AND s.state = 'open' ORDER BY s.gameweek DESC LIMIT 1) AS squad,
       (SELECT e.ret FROM entries e WHERE e.player = p.player ORDER BY e.season DESC LIMIT 1) AS ret,
       (SELECT e.points FROM entries e WHERE e.player = p.player ORDER BY e.season DESC LIMIT 1) AS points
     FROM players p WHERE p.division <= 2 OR p.player IN (${marks}) ORDER BY p.division IS NULL, p.division, points DESC LIMIT 60`,
    ...league.house,
  );
  return rows.map((r) => ({ ...squadRow(r), house: league.house.includes(String(r.player)) }));
}

export const followers = (db: Db, manager: string) =>
  all(
    db,
    `SELECT pots.owner, pots.vault, pots.pot, players.name FROM pots LEFT JOIN players ON players.player = pots.owner
     WHERE manager = ? AND owner != manager AND open = 1`,
    manager,
  );

/** Club and mini-league members: by division, then by place in it. */
export const members = (db: Db, players: string[]) => {
  if (!players.length) return Promise.resolve([]);
  return all(
    db,
    `SELECT p.player, p.name, p.division, e.points, e.ret, e.place, e.season FROM players p
     LEFT JOIN entries e ON e.player = p.player AND e.house = 0 AND e.season = (SELECT MAX(season) FROM entries WHERE player = p.player)
     WHERE p.player IN (${players.map(() => "?").join(",")}) ORDER BY p.division IS NULL, p.division, e.place IS NULL, e.place, e.points DESC`,
    ...players,
  );
};
/**
 * A mini-league's classic table: points from its first gameweek on, with the last scored gameweek's
 * points and where each manager stood before it, so the app can show who moved.
 */
export async function miniTable(db: Db, players: string[], starts: number) {
  if (!players.length) return [];
  const marks = players.map(() => "?").join(",");
  const rows = await all<{ player: string; name: string; division: number | null }>(
    db, `SELECT player, name, division FROM players WHERE player IN (${marks})`, ...players,
  );
  const got = await all<{ player: string; gameweek: number; points: number }>(
    db, `SELECT player, gameweek, points FROM scores WHERE gameweek >= ? AND player IN (${marks})`, starts, ...players,
  );
  const latest = got.reduce((g, r) => Math.max(g, r.gameweek), -1);
  const sum = (p: string, upTo: number) => got.reduce((t, r) => (r.player === p && r.gameweek <= upTo ? t + r.points : t), 0);
  const order = (upTo: number) => [...rows].sort((a, b) => sum(b.player, upTo) - sum(a.player, upTo) || a.name.localeCompare(b.name));
  const before = order(latest - 1).map((r) => r.player);
  return order(latest).map((r) => ({
    ...r,
    points: sum(r.player, latest),
    week: got.find((x) => x.player === r.player && x.gameweek === latest)?.points ?? null,
    last: latest > starts ? before.indexOf(r.player) + 1 : null,
  }));
}
export async function club(db: Db, id: number) {
  const rows = await all<{ player: string }>(db, "SELECT player FROM players WHERE club = ? LIMIT 90", id);
  return members(db, rows.map((r) => r.player));
}

export const history = (db: Db) =>
  all<{ at: number; prices: string }>(db, "SELECT * FROM ticks WHERE at % 3600 = 0 OR at > (SELECT MAX(at) - 21600 FROM ticks) ORDER BY at DESC LIMIT 400").then((r) =>
    r.reverse().map((t) => ({ at: t.at, prices: JSON.parse(t.prices) })),
  );

export async function proof(db: Db, league: League) {
  const [snapshots, passes, trades, scores, counts] = await Promise.all([
    all(db, "SELECT gameweek, one_source, tx FROM snapshots ORDER BY gameweek DESC LIMIT 8"),
    all(db, "SELECT passes.*, players.name FROM passes LEFT JOIN players ON players.player = passes.player ORDER BY season DESC LIMIT 20"),
    all(db, "SELECT t.at, t.tx, t.pot, p.name FROM trades t JOIN vaults v ON v.vault = t.vault JOIN players p ON p.player = v.owner ORDER BY t.at DESC LIMIT 12"),
    all(db, "SELECT gameweek, tx, COUNT(*) AS players FROM scores GROUP BY gameweek, tx ORDER BY gameweek DESC LIMIT 8"),
    one(db, "SELECT (SELECT COUNT(*) FROM players) AS players, (SELECT COUNT(*) FROM vaults) AS vaults, (SELECT COUNT(*) FROM trades) AS trades"),
  ]);
  return { contracts: league.contracts, explorer: league.explorer, snapshots, passes, trades, scores, counts };
}

interface Played {
  starters: number[];
  bench: number[];
  captain: number;
  chip: number;
}
/** What happened in one gameweek, from opened squads only. Sealed squads stay secret until the deadline. */
export interface Pulse {
  gameweek: number;
  /** Managers whose squad for this gameweek is known. House squads aren't counted. */
  managers: number;
  started: number[];
  benched: number[];
  captained: number[];
  bought: number[];
  sold: number[];
  chips: number[];
  transfers: number;
  average: number | null;
  highest: { player: string; name: string | null; points: number } | null;
}

/**
 * The numbers FPL shows beside every player: how many hold it, start it and captain it, who's buying and
 * selling, and each asset's own points every gameweek. A manager who locks nothing plays last week's squad,
 * so they count with that one.
 */
export async function stats(db: Db, league: League) {
  const house = new Set(league.house);
  const [squads, snaps, scores] = await Promise.all([
    all<{ player: string; gameweek: number; squad: string }>(db, "SELECT player, gameweek, squad FROM squads WHERE state = 'open' AND squad IS NOT NULL ORDER BY gameweek"),
    all<{ gameweek: number; prices: string; ok: number }>(db, "SELECT gameweek, prices, ok FROM snapshots ORDER BY gameweek"),
    all<{ player: string; gameweek: number; points: number; name: string | null }>(
      db, "SELECT s.player, s.gameweek, s.points, p.name FROM scores s LEFT JOIN players p ON p.player = s.player",
    ),
  ]);
  const byPlayer = new Map<string, { gameweek: number; squad: Played }[]>();
  for (const s of squads) {
    if (house.has(s.player)) continue;
    const list = byPlayer.get(s.player) ?? [];
    list.push({ gameweek: s.gameweek, squad: JSON.parse(s.squad) as Played });
    byPlayer.set(s.player, list);
  }
  const weeks = [...new Set([...squads.map((s) => s.gameweek), ...scores.map((s) => s.gameweek)])].sort((a, b) => a - b);
  const zero = () => Array(8).fill(0) as number[];
  const pulse: Pulse[] = weeks.map((g) => {
    const p: Pulse = {
      gameweek: g, managers: 0, started: zero(), benched: zero(), captained: zero(), bought: zero(), sold: zero(),
      chips: [0, 0, 0, 0, 0], transfers: 0, average: null, highest: null,
    };
    for (const list of byPlayer.values()) {
      const at = list.findLastIndex((x) => x.gameweek <= g);
      if (at < 0) continue;
      // A Free Hit lasts one gameweek, so the squad before it plays on.
      let i = at;
      while (i > 0 && list[i].gameweek < g && list[i].squad.chip === 2) i--;
      const now = list[i].squad;
      p.managers++;
      now.starters.forEach((a) => p.started[a]++);
      now.bench.forEach((a) => p.benched[a]++);
      p.captained[now.captain]++;
      if (list[i].gameweek !== g) continue;
      p.chips[now.chip]++;
      const before = list.slice(0, i).findLast((x) => x.squad.chip !== 2)?.squad;
      if (!before) continue;
      for (const a of now.starters) if (!before.starters.includes(a)) (p.bought[a]++, p.transfers++);
      for (const a of before.starters) if (!now.starters.includes(a)) p.sold[a]++;
    }
    const got = scores.filter((s) => s.gameweek === g && !house.has(s.player));
    if (got.length) {
      p.average = Math.round(got.reduce((a, s) => a + s.points, 0) / got.length);
      const top = got.reduce((a, s) => (s.points > a.points ? s : a));
      p.highest = { player: top.player, name: top.name, points: top.points };
    }
    return p;
  });
  // Each asset's own points: 1 for every 1% it moved, as if a starter held 20% of the money.
  const points: { gameweek: number; points: (number | null)[] }[] = [];
  for (let i = 0; i + 1 < snaps.length; i++) {
    const [open, close] = [snaps[i], snaps[i + 1]];
    if (close.gameweek !== open.gameweek + 1) continue;
    const [o, c] = [JSON.parse(open.prices) as number[], JSON.parse(close.prices) as number[]];
    points.push({
      gameweek: open.gameweek,
      points: o.map((x, a) => ((open.ok & (1 << a)) && x > 0 && c[a] > 0 ? Math.round((c[a] / x - 1) * 1000) / 10 : null)),
    });
  }
  return { pulse, points };
}

/**
 * One manager's gameweeks, like FPL's Gameweek History: points, rank among everyone that gameweek, place in
 * their league after it, transfers in and out, their cost, the chip and what the bench would have scored.
 */
export async function gameweeksOf(db: Db, league: League, player: string) {
  const house = new Set(league.house);
  const [mine, squads, entries, snaps] = await Promise.all([
    all<{ gameweek: number; points: number; tx: string }>(db, "SELECT gameweek, points, tx FROM scores WHERE player = ? ORDER BY gameweek", player),
    all<{ gameweek: number; squad: string; transfers: number; extra: number }>(
      db, "SELECT gameweek, squad, transfers, extra FROM squads WHERE player = ? AND state = 'open' AND squad IS NOT NULL ORDER BY gameweek", player,
    ),
    all<{ season: number; division: number; number: number }>(db, "SELECT season, division, number FROM entries WHERE player = ?", player),
    all<{ gameweek: number; prices: string; ok: number }>(db, "SELECT gameweek, prices, ok FROM snapshots ORDER BY gameweek"),
  ]);
  const weeks = [...new Set([...mine.map((s) => s.gameweek), ...squads.map((s) => s.gameweek)])].sort((a, b) => a - b);
  if (!weeks.length) return { rows: [] };
  const everyone = await all<{ player: string; gameweek: number; points: number }>(
    db, `SELECT player, gameweek, points FROM scores WHERE gameweek IN (${weeks.map(() => "?").join(",")})`, ...weeks,
  );
  // Each season's league, so the place after every gameweek can be worked out from the scores.
  const rivals = new Map<number, string[]>();
  for (const e of entries) {
    const rows = await all<{ player: string }>(db, "SELECT player FROM entries WHERE season = ? AND division = ? AND number = ?", e.season, e.division, e.number);
    rivals.set(e.season, rows.map((r) => r.player));
  }
  const snap = new Map(snaps.map((s) => [s.gameweek, { prices: JSON.parse(s.prices) as number[], ok: s.ok }]));
  /** An asset's own points in a gameweek, as if it held 20%. */
  const own = (a: number, g: number) => {
    const [o, c] = [snap.get(g), snap.get(g + 1)];
    return o && c && o.ok & (1 << a) && o.prices[a] > 0 && c.prices[a] > 0 ? (c.prices[a] / o.prices[a] - 1) * 100 : 0;
  };
  const seasonOf = (g: number) => weekOf(league.clock, g).season;
  const parsed = squads.map((s) => ({ ...s, squad: JSON.parse(s.squad) as Played }));
  const rows = weeks.map((g) => {
    const { season, week } = weekOf(league.clock, g);
    const score = mine.find((s) => s.gameweek === g);
    const those = everyone.filter((s) => s.gameweek === g && !house.has(s.player));
    const row = parsed.find((s) => s.gameweek === g);
    const before = parsed.findLast((s) => s.gameweek < g && s.squad.chip !== 2)?.squad;
    const playing = row?.squad ?? before;
    const them = rivals.get(season);
    let place: number | null = null;
    if (score && them) {
      const total = (p: string) =>
        everyone.filter((s) => s.player === p && s.gameweek <= g && seasonOf(s.gameweek) === season).reduce((a, s) => a + s.points, 0);
      const me = total(player);
      place = 1 + them.filter((p) => p !== player && total(p) > me).length;
    }
    return {
      gameweek: g, season, week,
      points: score?.points ?? null, tx: score?.tx ?? null,
      rank: score ? 1 + those.filter((s) => s.points > score.points).length : null, of: those.length,
      place, managers: them?.length ?? null,
      transfers: row?.transfers ?? 0, cost: (row?.extra ?? 0) * 4, chip: row?.squad.chip ?? 0,
      in: row && before ? row.squad.starters.filter((a) => !before.starters.includes(a)) : [],
      out: row && before ? before.starters.filter((a) => !row.squad.starters.includes(a)) : [],
      // Tenths, like every stored score. With Bench Boost the bench already counted.
      bench: playing && row?.squad.chip !== 1 ? Math.round(playing.bench.reduce((a, b) => a + own(b, g), 0) * 10) : 0,
    };
  });
  return { rows };
}

/**
 * Leagues everybody is in without joining, like FPL's Overall, Second Chance and Rookie leagues, and one
 * league for each gameweek. Points are this season's, across every division. House squads aren't in them.
 */
export async function automatic(db: Db, league: League, kind: string, n: number) {
  const house = league.house.length ? `AND e.player NOT IN (${league.house.map(() => "?").join(",")})` : "";
  const by = <T>(sql: string, ...x: unknown[]) => all<T>(db, sql, ...x, ...league.house);
  type Row = { player: string; name: string | null; division: number; points: number };
  if (kind === "gameweek") {
    const rows = await all<Row>(
      db,
      `SELECT s.player, p.name, p.division, s.points FROM scores s JOIN players p ON p.player = s.player
       WHERE s.gameweek = ? ${house.replaceAll("e.player", "s.player")} ORDER BY s.points DESC LIMIT 200`,
      n, ...league.house,
    );
    return { kind, n, rows };
  }
  const first = firstOf(league.clock, n);
  const filter = kind === "late" ? "AND e.starts > ?" : kind === "rookies" ? "AND NOT EXISTS (SELECT 1 FROM entries x WHERE x.player = e.player AND x.season > 0 AND x.season < e.season)" : "";
  const extra = kind === "late" ? [first] : [];
  const rows = await by<Row>(
    `SELECT e.player, p.name, e.division, e.points FROM entries e JOIN players p ON p.player = e.player
     WHERE e.season = ? AND e.house = 0 ${filter} ${house} ORDER BY e.points DESC, e.ret DESC LIMIT 200`,
    n, ...extra,
  );
  return { kind, n, rows };
}
