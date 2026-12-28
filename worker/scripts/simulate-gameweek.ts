/**
 * Plays gameweek 0 on real prices for a league that went up after that gameweek, so its tables, results
 * and stats have a finished week before the chain scores one. Each manager's first squad plays it. Every
 * row is marked `simulated`. The service adds the gameweeks in `SCORE` on the chain's own prices when their
 * closing snapshot lands, and deletes it all once the chain scores a real league.
 *   node scripts/simulate-gameweek.ts            prints the table
 *   node scripts/simulate-gameweek.ts --write    writes it to the live database
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import testnet from "../../web/src/config/testnet.json" with { type: "json" };
import { deadline } from "../../web/src/game/clock.ts";
import { lineUp, score, type Squad } from "../../web/src/game/squad.ts";

const DB = "league-2";
const GAMEWEEK = 0;
/** Pre-season gameweeks the service scores on real prices into the same table. */
const SCORE = [1];
const LEAGUE: [number, number, number] = [0, 4, 0];
/**
 * Opening prices at the 20 December 18:00 UTC deadline: the previous league's on-chain snapshot
 * (tx 02e80e17…3da9), with TESOURO, which that league didn't list, from Stellar's market: the TESOURO/USDC
 * close of the hour before the deadline (issuer GCRYUGD5…MYWC). The close is this league's own on-chain
 * opening for gameweek 1.
 */
const OPEN = [0.99980953, 0.99955966, 1.15822328, 0.2283674, 1.06905879, 0.060419, 0.11450832, 50013.8327786];
const OK = 255;
/** Holds that never entered a league. */
const JOINED_HOUSE = 4294967295;
/** Real managers who had picked a squad, with their place in the join order on chain. */
const PEOPLE: Record<string, number> = { Jadonamite: 5 };

const wrangler = (args: string[]) =>
  execFileSync("npx", ["wrangler", "d1", "execute", DB, "--remote", ...args], {
    encoding: "utf8",
    env: { ...process.env, XDG_CONFIG_HOME: `${process.env.HOME}/.config/cf-ticker` },
  });
const read = <T>(sql: string) => (JSON.parse(wrangler(["--json", "--command", sql]))[0].results as T[]);
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;

const [close] = read<{ prices: string }>(`SELECT prices FROM snapshots WHERE gameweek = ${GAMEWEEK + 1}`);
if (!close) throw new Error("the league has no opening snapshot for the next gameweek");
const closing = JSON.parse(close.prices) as number[];
const house = new Set(testnet.house);
const rows = read<{ player: string; name: string; squad: string }>(
  `SELECT s.player, p.name, s.squad FROM squads s JOIN players p USING (player)
   WHERE s.gameweek = ${GAMEWEEK + 1} AND s.state = 'open' AND s.squad IS NOT NULL
   AND (p.player IN (${testnet.house.map(q).join(",")}) OR p.name IN (${Object.keys(PEOPLE).map(q).join(",")}))`,
);
const scored = rows.map((r) => {
  const squad = JSON.parse(r.squad) as Squad;
  const got = score(lineUp(squad, OK), squad.chip, OPEN, closing, 0);
  const isHouse = house.has(r.player);
  return { ...r, house: isHouse, joined: isHouse ? JOINED_HOUSE : PEOPLE[r.name], points: Math.round(got.points * 10), ret: got.ret };
});
// The league contract's order: points, then return, then who joined first.
scored.sort((a, b) => b.points - a.points || b.ret - a.ret || a.joined - b.joined);
for (const [i, r] of scored.entries()) console.log(String(i + 1).padStart(2), r.name.padEnd(12), (r.points / 10).toFixed(1).padStart(6), `${(r.ret * 100).toFixed(3)}%`);

if (process.argv.includes("--write")) {
  const [season, division, number] = LEAGUE;
  const sql = [
    `INSERT OR REPLACE INTO snapshots VALUES (${GAMEWEEK}, ${q(JSON.stringify(OPEN))}, ${OK}, 0, 'simulated');`,
    `INSERT OR REPLACE INTO gameweeks VALUES (${GAMEWEEK}, ${season}, 0, ${deadline(testnet.clock, GAMEWEEK)});`,
    `INSERT OR REPLACE INTO leagues VALUES (${season}, ${division}, ${number}, 1, 0);`,
    ...scored.flatMap((r, i) => [
      `INSERT OR IGNORE INTO squads VALUES (${q(r.player)}, ${GAMEWEEK}, 'open', ${q(r.squad)}, 0, 0, NULL, 'simulated');`,
      `INSERT OR REPLACE INTO scores VALUES (${q(r.player)}, ${GAMEWEEK}, ${r.points}, 'simulated');`,
      `INSERT OR REPLACE INTO entries VALUES (${season}, ${division}, ${number}, ${q(r.player)}, ${r.points}, ${r.ret}, 1, 0, ${r.joined}, ${r.house ? 1 : 0}, ${i + 1}, ${GAMEWEEK});`,
    ]),
    `INSERT OR REPLACE INTO cursors VALUES ('simulated', ${q(JSON.stringify({ gameweeks: [GAMEWEEK], leagues: [LEAGUE], score: SCORE }))});`,
  ];
  const file = new URL("../../.local/simulate-gameweek.sql", import.meta.url).pathname;
  writeFileSync(file, sql.join("\n") + "\n");
  console.log(wrangler(["--file", file, "--yes"]).split("\n").filter((l) => /rows|error|✅|🚣/i.test(l)).join("\n"));
}
