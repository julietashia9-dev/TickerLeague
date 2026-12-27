/** Moves managers between the two networks, and carries followed Division 2 squads across. */
import type { Keypair } from "@stellar/stellar-sdk";
import { currentGameweek, firstOf, weekOf, weeksIn } from "../../web/src/game/clock.ts";
import type { Squad } from "../../web/src/game/squad.ts";
import { Chain, Refused, squadVal, v } from "./chain.ts";
import type { Fleet, League } from "./league.ts";
import { passId, passVal, signCarry, signPass, type Pass } from "./pass.ts";

export interface Side {
  chain: Chain;
  league: League;
  fleet: Fleet;
}

export class Passes {
  constructor(
    private db: D1Database,
    private low: Side,
    private high: Side,
    private signer: Keypair,
  ) {}

  private async admit(to: Side, kind: string, p: Pass): Promise<string | null> {
    const id = passId(p);
    if (await this.db.prepare("SELECT 1 FROM passes WHERE id = ?").bind(id).first()) return null;
    const signature = signPass(this.signer, to.league.contracts.league, p) as Uint8Array;
    try {
      const sent = await to.fleet.call(to.league.contracts.league, "admit", passVal(p), v.bytes(signature));
      const hex = [...signature].map((x) => x.toString(16).padStart(2, "0")).join("");
      await this.db
        .prepare("INSERT INTO passes VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(id, p.player, kind, p.season, JSON.stringify(p), hex, sent.hash)
        .run();
      return `${kind} ${p.player.slice(0, 6)}`;
    } catch (e) {
      // Used already, or that season's draw is done.
      if (e instanceof Refused && (e.code === 12 || e.code === 26)) return null;
      throw e;
    }
  }

  /** Everybody who said yes to a Championship place. */
  async up(): Promise<string[]> {
    const rows = await this.db
      .prepare(
        `SELECT o.player, o.season, o.tx, e.division, e.number, e.place FROM offers o
         JOIN entries e ON e.player = o.player AND e.season = o.season
         WHERE o.answer = 1 AND NOT EXISTS (SELECT 1 FROM passes p WHERE p.player = o.player AND p.season = o.season + 1 AND p.kind = 'up') LIMIT 10`,
      )
      .all<{ player: string; season: number; tx: string; division: number; number: number; place: number }>();
    const did: string[] = [];
    for (const r of rows.results) {
      const from = { season: r.season, division: r.division, number: r.number };
      const done = await this.admit(this.high, "up", {
        player: r.player, season: r.season + 1, division: 1, from, place: r.place, proof: r.tx,
      });
      if (done) did.push(done);
    }
    return did;
  }

  /** Everybody the Championship sent down in the season that just ended. */
  async down(now: number): Promise<string[]> {
    const { chain, league } = this.high;
    const g = currentGameweek(league.clock, now);
    const { season: s, playing } = weekOf(league.clock, g);
    const season = playing ? s - 1 : s;
    if (season < 1 || g < firstOf(league.clock, season) + weeksIn(league.clock, season)) return [];
    const did: string[] = [];
    for (let number = 0; number < 2; number++) {
      const id = v.struct({ season: v.u32(season), division: v.u32(1), number: v.u32(number) });
      type Rows = { finished: boolean; rows: { player: string }[] };
      const t = await chain.read<Rows | null>(league.contracts.league, "standing", id);
      if (!t?.finished) continue;
      for (const [i, row] of t.rows.entries()) {
        const m = await chain.read<{ fate: number; division: number }>(league.contracts.league, "player_state", v.addr(row.player));
        if (m.fate !== 2 && m.division !== 2) continue;
        const done = await this.admit(this.low, "down", {
          player: row.player, season: season + 1, division: 2, from: { season, division: 1, number }, place: i + 1, proof: "00".repeat(32),
        });
        if (done) did.push(done);
      }
    }
    return did;
  }

  /** Squads of Division 2 managers with real-money followers. */
  async carry(): Promise<string[]> {
    const { chain, league, fleet } = this.high;
    const g = currentGameweek(this.low.league.clock, await this.low.chain.now());
    const rows = await this.db
      .prepare("SELECT s.player, s.squad FROM squads s JOIN players p ON p.player = s.player WHERE p.division = 2 AND s.gameweek = ? AND s.state = 'open'")
      .bind(g)
      .all<{ player: string; squad: string }>();
    const did: string[] = [];
    for (const r of rows.results) {
      const there = await chain.read<{ behind: bigint }>(league.contracts.registry, "player", v.addr(r.player)).catch(() => null);
      if (!there || there.behind === 0n) continue;
      const squad = JSON.parse(r.squad) as Squad;
      const squads = league.contracts.squads;
      try {
        const sig = signCarry(this.signer, squads, r.player, g, squad) as Uint8Array;
        await fleet.call(squads, "carry", v.addr(r.player), v.u32(g), squadVal(squad), v.bytes(sig));
        did.push(`carried ${r.player.slice(0, 6)}`);
      } catch (e) {
        if (!(e instanceof Refused && e.code === 21)) throw e;
      }
    }
    return did;
  }
}
