/**
 * Plays whole seasons on the short-gameweek copy and checks every result against the app's own maths.
 *   LEAGUE_FILE=../../.local/short.json SERVICE=http://localhost:8788 node scripts/season.ts <gameweeks>
 */
import { hash, Keypair } from "@stellar/stellar-sdk";
import { currentGameweek, deadline, nextGameweek, weekOf } from "../../web/src/game/clock.ts";
import { check, lineUp, score, type Squad } from "../../web/src/game/squad.ts";
import { squadVal, v } from "../src/chain.ts";
import { act, chain, league, seal } from "./play.ts";

const PLAYERS = 12;
const service = process.env.SERVICE!;
const last = +(process.argv[2] ?? 11);
const ask = async (path: string) => (await fetch(`${service}/${path}`)).json() as Promise<any>;
const say = (...x: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...x);
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const people = Array.from({ length: PLAYERS }, (_, i) => ({
  name: `Sim${i}`,
  key: Keypair.fromRawEd25519Seed(hash(`season player ${i} ${league.contracts.league}`) as never),
}));
let failures = 0;
const must = (ok: boolean, what: string) => {
  if (ok) return;
  failures++;
  say("WRONG:", what);
};

function random(chip = 0): Squad {
  for (;;) {
    const [keeper, other] = Math.random() < 0.5 ? [0, 1] : [1, 0];
    const field = [2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5);
    const starters = [keeper, ...field.slice(0, 4)];
    const shares = starters.map(() => 1 + Math.floor(Math.random() * 4));
    const [captain, vice] = [...starters].sort(() => Math.random() - 0.5);
    const squad = { starters, shares, bench: [other, field[4]], captain, vice, chip };
    if (!check(squad)) return squad;
  }
}
const quiet = (what: string) => (e: Error) => say(`${what} refused:`, e.message.slice(0, 140));

await Promise.all(
  people.map(async ({ name, key }, i) => {
    await new Promise((r) => setTimeout(r, i * 1_500));
    const me = v.addr(key.publicKey());
    if (await chain.read(league.contracts.registry, "vault_of", me)) return;
    await fetch(`${service}/open`, { method: "POST", body: JSON.stringify({ address: key.publicKey() }) });
    await act(key, league.contracts.door, "enter", me, v.str(name), v.u32(1 + (i % 3)));
    await act(key, league.contracts.door, "first_squad", me, squadVal(random()), v.i128((i ? 1_000 : 800) * 1e7));
    say(name, "joined");
    if (i === 0) {
      const vault = await chain.read<string>(league.contracts.registry, "vault_of", me);
      await act(key, vault, "follow", v.addr(league.house[14]), v.i128(100 * 1e7), v.u32(1), v.i128(1_500));
      say(name, "follows a house squad");
    }
  }).map((p) => p.catch(quiet("joining"))),
);

/** Works a settled gameweek out again from its recorded prices. */
async function verify(g: number) {
  const prices = await ask(`gameweek/${g}`);
  if (prices.error) return say(`gameweek ${g}: no prices yet`);
  let checked = 0;
  for (const { name, key } of people) {
    const p = await ask(`player/${key.publicKey()}`);
    const settled = p.scores?.find((s: any) => s.gameweek === g);
    const played = p.squads?.find((q: any) => q.state === "open" && (q.gameweek === g || (q.gameweek < g && q.squad.chip !== 2)));
    // Somebody who joins partway counts from their next gameweek, and has nothing before it.
    const { season } = weekOf(league.clock, g);
    const early = p.entries.some((x: any) => x.season === season && x.starts > g);
    if (settled && early) must(settled.points === 0, `${name} scored before they'd started`);
    if (!settled || !played || early) continue;
    const fresh = played.gameweek === g;
    const chip = fresh ? played.squad.chip : 0;
    const mine = score(lineUp(played.squad, prices.open.ok & prices.close.ok), chip, prices.open.prices, prices.close.prices, fresh ? played.extra : 0);
    must(Math.abs(mine.points * 10 - settled.points) <= 1, `${name}, gameweek ${g}: contract ${settled.points / 10}, app ${mine.points}`);
    checked++;
  }
  const { season, week, playing } = weekOf(league.clock, g);
  say(`gameweek ${g} (season ${season}, week ${week + 1}${playing ? "" : ", break"}): ${checked} scores checked, ${failures} wrong`);
}

const sealed = new Set<number>();
const verified = new Set<number>();
for (;;) {
  const now = await chain.now().catch(() => 0);
  const g = now && currentGameweek(league.clock, now);
  if (!g && g !== 0) continue;
  if (g > last) break;
  const next = nextGameweek(league.clock, now);
  const left = deadline(league.clock, next) - now;
  if (!sealed.has(next) && left > 60 && left < 300) {
    sealed.add(next);
    let n = 0;
    for (const { name, key } of people) {
      if (Math.random() < 0.2) continue; // Some forget, so last gameweek's squad has to play again.
      const chip = Math.random() < 0.35 ? pick([1, 2, 3, 4]) : 0;
      await seal(key, random(chip)).then(() => n++, quiet(`${name}'s seal`));
    }
    say(`${n} sealed for gameweek ${next}`);
  }
  const done = g - 1;
  if (done >= 0 && !verified.has(done) && now - deadline(league.clock, g) > 150) {
    verified.add(done);
    await verify(done).catch((e) => say("check failed:", e.message));
    const { season } = weekOf(league.clock, g);
    const seats = await ask(`divisions/${season}`);
    say("leagues:", JSON.stringify(seats.leagues), "moves:", seats.moves.length);
    const health = await ask("health");
    for (const j of health.jobs ?? []) if (j.error) say("job error:", j.name, j.error.slice(0, 160));
  }
  await new Promise((r) => setTimeout(r, 5_000));
}
say(failures ? `${failures} WRONG` : "every score matched");
