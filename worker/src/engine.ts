/**
 * Moves the league on. Every step but two can be run by anybody, so this service only saves
 * people the trouble. Each job works out what's due from the chain and does a small batch.
 */
import type { Keypair } from "@stellar/stellar-sdk";
import { currentGameweek, deadline, firstOf, weekOf, weeksIn } from "../../web/src/game/clock.ts";
import { Chain, Refused, squadVal, v } from "./chain.ts";
import type { Fleet, League } from "./league.ts";
import { live, push, readPrices, type Prices } from "./prices.ts";
import { open } from "./seal.ts";

const REVEALS = 5;
const POTS = 8;
/** Refusals that only mean there was nothing to do. */
const FINE = [20, 21, 22];

export interface Job {
  name: string;
  did: string[];
  error?: string;
}
interface Pot {
  owner: string;
  pot: number;
  manager: string;
  vault: string;
}
interface PotView {
  matched: number | null;
  approved: boolean;
  exit: boolean;
}

export class Engine {
  private open = new Set<string>();
  lastPrices: Prices | null = null;

  constructor(
    private db: D1Database,
    private chain: Chain,
    private league: League,
    private keeper: Keypair,
    private fleet: Fleet,
  ) {}

  private get c() {
    return this.league.contracts;
  }
  private leagueId = (season: number, division: number, number: number) =>
    v.struct({ season: v.u32(season), division: v.u32(division), number: v.u32(number) });

  /** Runs a step somebody else may have run already. */
  private async attempt(did: string[], what: string, run: () => Promise<unknown>): Promise<boolean> {
    try {
      await run();
      did.push(what);
      return true;
    } catch (e) {
      if (e instanceof Refused && e.code !== null && FINE.includes(e.code)) return false;
      throw new Error(`${what}: ${(e as Error).message}`);
    }
  }

  /** Halves a batch that's too big for one transaction. Pots full of different assets log more than others. */
  private async batch<T>(did: string[], what: string, pots: T[], run: (pots: T[]) => Promise<unknown>): Promise<void> {
    try {
      await this.attempt(did, `${what}, ${pots.length} pots`, () => run(pots));
    } catch (e) {
      if (pots.length === 1 || !/limit|budget|resource/i.test((e as Error).message)) throw e;
      const half = Math.ceil(pots.length / 2);
      await this.batch(did, what, pots.slice(0, half), run);
      await this.batch(did, what, pots.slice(half), run);
    }
  }

  async tick(): Promise<Job[]> {
    const now = await this.chain.now();
    const g = currentGameweek(this.league.clock, now);
    const jobs: [string, (did: string[]) => Promise<unknown>][] = [
      ["mirror", (did) => this.mirror(did, now, g)],
      ["clock", (did) => this.prices(did, g)],
      ["reveal", (did) => this.reveal(did, g)],
      ["score", (did) => this.score(did, g)],
      ["finish", (did) => this.finish(did, now, g)],
      ["trade", (did) => this.trade(did, g)],
      ["exits", (did) => this.exits(did, g)],
      ["fees", (did) => this.fees(did, g)],
    ];
    const out: Job[] = [];
    for (const [name, run] of jobs) {
      // A deadline passed while this run was busy. Stop, so the next run starts on the new gameweek.
      if (currentGameweek(this.league.clock, Date.now() / 1000) > g) break;
      const job: Job = { name, did: [] };
      const from = Date.now();
      try {
        await run(job.did);
      } catch (e) {
        job.error = (e as Error).message.slice(0, 300);
      }
      if (job.did.length || job.error) console.log(`${new Date().toISOString().slice(11, 19)} ${name} took ${Date.now() - from} ms`, job.error ?? job.did.length);
      out.push(job);
    }
    return out;
  }

  /**
   * Copies the live prices every five minutes, and again at each deadline. The time of the last copy
   * is kept in the database, because this object is rebuilt between runs and would forget it.
   */
  private async mirror(did: string[], now: number, g: number) {
    const last = Number((await this.db.prepare("SELECT value FROM cursors WHERE name = 'mirrored'").first<string>("value")) ?? 0);
    const fresh = now - last < 285;
    const passed = last < deadline(this.league.clock, g);
    if (fresh && !passed) return;
    const p = await readPrices(live());
    await push(this.chain, this.keeper, this.c.prices, p);
    this.lastPrices = p;
    const pushed = await this.chain.now();
    const at = Math.floor(pushed / 300) * 300;
    await this.db.batch([
      this.db.prepare("INSERT OR REPLACE INTO ticks VALUES (?, ?)").bind(at, JSON.stringify(p.prices.map((x) => Number(x) / 1e14))),
      this.db.prepare("INSERT OR REPLACE INTO cursors VALUES ('mirrored', ?)").bind(String(pushed)),
    ]);
    did.push("copied prices");
  }

  private async prices(did: string[], g: number) {
    if (g < 0 || this.open.has(`snapshot ${g}`)) return;
    if (!(await this.chain.read(this.c.prices, "price_at", v.u32(g)))) {
      await this.attempt(did, `prices for gameweek ${g}`, () => this.fleet.call(this.c.prices, "snapshot", v.u32(g)));
    }
    this.open.add(`snapshot ${g}`);
  }

  private async reveal(did: string[], g: number) {
    const due = await this.db
      .prepare("SELECT player FROM squads WHERE state = 'sealed' AND gameweek = ? LIMIT ?")
      .bind(g, REVEALS)
      .all<{ player: string }>();
    const mark = (player: string, state: string) =>
      this.db.prepare("UPDATE squads SET state = ? WHERE player = ? AND gameweek = ?").bind(state, player, g).run();
    // Each seal stands alone: one that fails mustn't stop the others opening.
    const results = await Promise.allSettled(
      due.results.map(async ({ player }) => {
        const seal = await this.chain.read<{ locked_copy: Uint8Array } | null>(this.c.squads, "sealed", v.addr(player), v.u32(g));
        // Somebody else opened it. The indexer will catch up.
        if (!seal) return;
        let opened;
        try {
          opened = await open(seal.locked_copy);
        } catch (e) {
          if (/beacon|fetch|network|early/i.test(String(e))) throw e;
          // Not a squad. Last gameweek's plays again once the wait is over.
          await mark(player, "broken");
          return;
        }
        try {
          await this.attempt(did, `opened ${player.slice(0, 6)}`, () =>
            this.fleet.call(this.c.squads, "reveal", v.addr(player), v.u32(g), squadVal(opened.squad), v.bytes(opened.salt)),
          );
        } catch (e) {
          // The window to open it has closed, so last gameweek's squad plays. Trying again can't help.
          if (/contract error 1$/.test((e as Error).message)) return mark(player, "missed");
          throw e;
        }
      }),
    );
    const failed = results.flatMap((r) => (r.status === "rejected" ? [(r.reason as Error).message] : []));
    if (failed.length) throw new Error(failed.join("; "));
  }

  /** Every league in a season, from the chain's own counts. */
  private async leagues(season: number): Promise<[number, number][]> {
    const out: [number, number][] = [];
    for (const d of [2, 3, 4]) {
      const n = await this.chain.read<number>(this.c.league, "managers", v.u32(season), v.u32(d));
      for (let i = 0; i < Math.ceil(n / 20); i++) out.push([d, i]);
    }
    return out;
  }

  /** Scores every gameweek whose closing prices are in. */
  private async score(did: string[], g: number) {
    if (g < 1) return;
    const { season, week, playing } = weekOf(this.league.clock, g - 1);
    if (!playing || this.open.has(`scored ${g - 1}`)) return;
    const all = await this.leagues(season);
    const done = await Promise.all(
      all.map(async ([d, n]) => {
        const id = this.leagueId(season, d, n);
        const t = await this.chain.read<{ scored: number } | null>(this.c.league, "standing", id);
        if (!t || t.scored > week) return true;
        for (let w = t.scored; w <= week; w++) {
          const played = firstOf(this.league.clock, season) + w;
          const ok = await this.attempt(did, `scored league ${season}/${d}/${n} gameweek ${played}`, () =>
            this.fleet.call(this.c.league, "score_league", id, v.u32(played)),
          );
          if (!ok) return false;
        }
        return true;
      }),
    );
    if (done.every(Boolean)) this.open.add(`scored ${g - 1}`);
  }

  /** Ends a season: places, offers, moves and the next draw. */
  private async finish(did: string[], now: number, g: number) {
    const clock = this.league.clock;
    const { season: next, playing } = weekOf(clock, g);
    const season = playing ? next - 1 : next;
    if (season < 0 || this.open.has(`moved ${season}`)) return;
    if (g < firstOf(clock, season) + weeksIn(clock, season)) return;
    type Progress = { moved: boolean; drawn: boolean; offers: number; finished: number };
    const state = () => this.chain.read<Progress>(this.c.league, "season_state", v.u32(season));
    let p = await state();
    if (!p.moved) {
      const all = await this.leagues(season);
      if (p.finished < all.length) {
        await Promise.all(
          all.map(async ([d, n]) => {
            const t = await this.chain.read<{ finished: boolean } | null>(this.c.league, "standing", this.leagueId(season, d, n));
            if (t && !t.finished) {
              await this.attempt(did, `finished league ${season}/${d}/${n}`, () =>
                this.fleet.call(this.c.league, "finish_league", this.leagueId(season, d, n)),
              );
            }
          }),
        );
        p = await state();
        if (p.finished < all.length) return;
      }
      const sent = await this.db.prepare("SELECT value FROM cursors WHERE name = ?").bind(`offers ${season}`).first("value");
      if (season > 0 && !sent) {
        const open = await this.seatsAbove();
        if (open > 0) {
          await this.attempt(did, `sent offers for season ${season}`, () =>
            this.chain.call(this.keeper, this.c.league, "send_offers", v.u32(season), v.u32(open)),
          );
        }
        await this.db.prepare("INSERT OR REPLACE INTO cursors VALUES (?, '1')").bind(`offers ${season}`).run();
      }
      const late = await this.db
        .prepare("SELECT player FROM offers WHERE answer IS NULL AND until <= ? LIMIT 10")
        .bind(now)
        .all<{ player: string }>();
      for (const { player } of late.results) {
        await this.attempt(did, `passed on ${player.slice(0, 6)}’s offer`, () =>
          this.fleet.call(this.c.league, "expire_offer", v.addr(player)),
        );
      }
      for (let i = 0; i < 6; i++) {
        let moved = false;
        const ok = await this.attempt(did, "moved managers", async () => {
          moved = (await this.fleet.call(this.c.league, "move_managers", v.u32(season))).value as boolean;
        });
        if (!ok) return;
        if (moved) break;
      }
    }
    for (let i = 0; i < 6; i++) {
      const drawn = (await this.chain.read<Progress>(this.c.league, "season_state", v.u32(season + 1))).drawn;
      if (drawn) {
        this.open.add(`moved ${season}`);
        return;
      }
      const ok = await this.attempt(did, `drew season ${season + 1}`, () =>
        this.fleet.call(this.c.league, "draw_leagues", v.u32(season + 1)),
      );
      if (!ok) return;
    }
  }

  /** Championship seats that can be offered. None until the real-money league is up. */
  protected async seatsAbove(): Promise<number> {
    return Number((await this.db.prepare("SELECT value FROM cursors WHERE name = 'championship seats'").first("value")) ?? 0);
  }

  /**
   * Every open pot, and whether it needs anything. A manager's own pot that has traded this gameweek
   * has nothing left to check, which one read of them all shows. The rest are asked one by one.
   */
  private async pots(g: number): Promise<(Pot & { view: PotView })[]> {
    const all = await this.db.prepare("SELECT owner, pot, manager, vault FROM pots WHERE open = 1").all<Pot>();
    const kept = await this.chain.stored<{ matched?: number | null; leaving: boolean }>(
      all.results.map((p) => ({ contract: p.vault, key: v.variant("Pot", v.u32(p.pot)) })),
    );
    const quiet = (_: Pot, i: number) => all.results[i].pot === 0 && kept[i]?.matched === g && !kept[i].leaving;
    const out = all.results.filter(quiet).map((p) => ({ ...p, view: { matched: g, approved: true, exit: false } as PotView }));
    const ask = all.results.filter((p, i) => !quiet(p, i));
    for (let i = 0; i < ask.length; i += 10) {
      out.push(
        ...(await Promise.all(
          ask.slice(i, i + 10).map(async (p) => ({
            ...p,
            view: await this.chain.read<PotView>(p.vault, "pot_view", v.u32(p.pot)),
          })),
        )),
      );
    }
    return out;
  }
  private seen: (Pot & { view: PotView })[] = [];
  /** The gameweek `seen` was read for. Jobs that use it run only on a fresh read. */
  private seenFor = -1;
  private potVal = (p: Pot) => v.struct({ owner: v.addr(p.owner), pot: v.u32(p.pot) });

  private async trade(did: string[], g: number) {
    if (g < 0) return;
    this.seenFor = -1;
    this.seen = await this.pots(g);
    this.seenFor = g;
    const due = this.seen.filter((p) => !p.view.exit && p.view.approved && p.view.matched !== g);
    const by = Map.groupBy(due, (p) => p.manager);
    const batches = [...by].flatMap(([manager, pots]) =>
      Array.from({ length: Math.ceil(pots.length / POTS) }, (_, i) => [manager, pots.slice(i * POTS, (i + 1) * POTS)] as const),
    );
    const failed: string[] = [];
    await Promise.all(
      batches.slice(0, 40).map(([manager, pots]) =>
        this.batch(did, `kickoff for ${manager.slice(0, 6)}`, pots, (some) =>
          this.fleet.call(this.c.kickoff, "run", v.addr(manager), v.u32(g), v.vec(some.map(this.potVal))),
        ).catch((e) => failed.push(e.message)),
      ),
    );
    if (failed.length) throw new Error(failed.join("; "));
  }

  private async exits(did: string[], g: number) {
    if (this.seenFor !== g) return;
    const due = this.seen.filter((p) => p.view.exit);
    const sell = (pots: (Pot & { view: PotView })[]) => this.fleet.call(this.c.kickoff, "sell", v.vec(pots.map(this.potVal)));
    const failed: string[] = [];
    // A pot that keeps failing is found by halving, so it can't hold back the sales after it.
    const one = async (pots: (Pot & { view: PotView })[]): Promise<void> => {
      try {
        await this.attempt(did, `sold, ${pots.length} pots`, () => sell(pots));
      } catch (e) {
        if (pots.length === 1) return void failed.push((e as Error).message);
        const half = Math.ceil(pots.length / 2);
        await one(pots.slice(0, half));
        await one(pots.slice(half));
      }
    };
    for (let i = 0; i < due.length; i += POTS) await one(due.slice(i, i + POTS));
    if (failed.length) throw new Error(failed.join("; "));
  }

  /** Pays managers their cut, once a season. */
  private async fees(did: string[], g: number) {
    const { season, playing } = weekOf(this.league.clock, g);
    const ended = playing ? season : season + 1;
    const mark = `fees ${ended}`;
    // Only on this tick's own read of the pots: an empty or old list would mark a season paid that wasn't.
    if (this.open.has(mark) || this.seenFor !== g) return;
    for (const p of this.seen.filter((x) => x.pot > 0 && x.manager !== x.owner)) {
      await this.attempt(did, `settled ${p.owner.slice(0, 6)} pot ${p.pot}`, () =>
        this.fleet.call(p.vault, "settle_fee", v.u32(p.pot)),
      );
    }
    this.open.add(mark);
  }
}
