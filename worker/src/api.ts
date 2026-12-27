/** What the app can read. Nothing here can change anything. */
import { currentGameweek, deadline, nextGameweek, weekOf } from "../../web/src/game/clock.ts";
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
