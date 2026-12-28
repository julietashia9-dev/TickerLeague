/** Reads contract events into the database. Running it from the start gives the same tables. */
import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { deadline, weekOf } from "../../web/src/game/clock.ts";
import { Chain, v } from "./chain.ts";
import type { League } from "./league.ts";

type Row = Record<string, unknown>;
interface Table {
  rows: { player: string; points: bigint; index: bigint; weeks: number; transfers: number; joined: number; from: number; house: boolean }[];
  scored: number;
  finished: boolean;
}
export const json = (x: unknown) => JSON.stringify(x, (_, y) => (typeof y === "bigint" ? String(y) : y));

/** Pages of events in one go. Each event writes to the database, and a run may do that 1,000 times. */
const PAGES = 2;
/** Ledgers to read at a time when catching up after a stop: about three hours. */
const STRETCH = 2_000;

/** Table order, as the league contract has it. */
const order = (a: Table["rows"][number], b: Table["rows"][number]) =>
  Number(b.points - a.points) || Number(b.index - a.index) || a.transfers - b.transfers || a.joined - b.joined;

export class Indexer {
  constructor(
    private db: D1Database,
    private chain: Chain,
    private league: League,
  ) {}

  private run(sql: string, ...values: unknown[]) {
    return this.db.prepare(sql).bind(...values.map((x) => (typeof x === "bigint" ? String(x) : (x ?? null))));
  }
  async cursor(name: string): Promise<string | null> {
    return this.db.prepare("SELECT value FROM cursors WHERE name = ?").bind(name).first<string>("value");
  }
  setCursor(name: string, value: string) {
    return this.run("INSERT INTO cursors VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2", name, value).run();
  }

  /** Catches up with the network. Returns how many events it read. */
  async catchUp(): Promise<number> {
    const c = this.league.contracts;
    const vaultEvents = ["assigned", "followed", "traded", "fee_paid", "left"];
    const filters: rpc.Api.EventFilter[] = [
      { type: "contract", contractIds: [c.registry, c.league, c.squads, c.prices] },
      { type: "contract", topics: vaultEvents.map((n) => [v.sym(n).toXdr("base64"), "**"]) },
    ];
    let read = 0;
    for (let page = 0; page < PAGES; page++) {
      const at = await this.cursor("events");
      const from = at ? Number(BigInt(at.split("-")[0]) >> 32n) : this.league.since;
      let end = 0;
      const got = await this.chain.server
        .getEvents(at ? { filters, cursor: at, limit: 200 } : { filters, startLedger: from, limit: 200 })
        .catch((e: Error) => {
          // After a long stop there's too much to search at once. Reading a ledger again changes nothing.
          if (!/processing limit/i.test(String(e?.message))) throw e;
          end = from + STRETCH;
          return this.chain.server.getEvents({ filters, startLedger: from, endLedger: end, limit: 200 });
        });
      const tables = new Map<string, number[]>();
      for (const e of got.events) await this.take(e, tables);
      for (const id of tables.values()) await this.refreshTable(id[0], id[1], id[2]);
      await this.setCursor("events", got.cursor);
      read += got.events.length;
      if (got.events.length < 200 && !end) break;
    }
    return read;
  }

  private async take(e: rpc.Api.EventResponse, tables: Map<string, number[]>) {
    const [name, ...topic] = e.topic.map((t: xdr.ScVal) => scValToNative(t)) as [string, ...never[]];
    const d = scValToNative(e.value) as Row;
    const at = Math.floor(Date.parse(e.ledgerClosedAt) / 1000);
    const from = String(e.contractId);
    const c = this.league.contracts;
    const { txHash: tx, id } = e;
    const table = (l: { season: number; division: number; number: number }) =>
      tables.set(`${l.season}/${l.division}/${l.number}`, [l.season, l.division, l.number]);

    if (from === c.registry) {
      if (name === "player_registered") {
        await this.run("INSERT INTO players (player, name, club) VALUES (?1, ?2, ?3) ON CONFLICT (player) DO UPDATE SET name = ?2, club = ?3", topic[0], d.name, d.club).run();
      } else if (name === "vault_opened") {
        await this.db.batch([
          this.run("INSERT OR REPLACE INTO vaults VALUES (?, ?)", d.vault, topic[0]),
          this.run("UPDATE players SET vault = ? WHERE player = ?", d.vault, topic[0]),
        ]);
      } else if (name === "accepting") {
        await this.run("UPDATE players SET accepting = ? WHERE player = ?", d.on ? 1 : 0, topic[0]).run();
      }
    } else if (from === c.prices) {
      if (name !== "snapshot_taken") return;
      const set = d.set as { prices: bigint[]; ok: number };
      const g = topic[0] as number;
      const w = weekOf(this.league.clock, g);
      await this.db.batch([
        this.run("INSERT OR REPLACE INTO snapshots VALUES (?, ?, ?, ?, ?)", g, json(set.prices.map((p) => Number(p) / 1e14)), set.ok, d.one_source ? 1 : 0, tx),
        this.run("INSERT OR REPLACE INTO gameweeks VALUES (?, ?, ?, ?)", g, w.season, w.week, deadline(this.league.clock, g)),
      ]);
      await this.dropSimulated(g);
    } else if (from === c.squads) {
      const [player, gameweek] = topic as unknown as [string, number];
      if (name === "sealed") {
        await this.run("INSERT INTO squads (player, gameweek, state, tx) VALUES (?1, ?2, 'sealed', ?3) ON CONFLICT DO UPDATE SET state = 'sealed', tx = ?3", player, gameweek, tx).run();
      } else if (name === "revealed") {
        const p = d.played as { squad: unknown; transfers: number; extra: number };
        await this.run("INSERT OR REPLACE INTO squads VALUES (?, ?, 'open', ?, ?, ?, NULL, ?)", player, gameweek, json(p.squad), p.transfers, p.extra, tx).run();
      } else if (name === "rejected") {
        await this.run("UPDATE squads SET state = 'rejected', rule = ?, tx = ? WHERE player = ? AND gameweek = ?", d.rule, tx, player, gameweek).run();
      }
    } else if (from === c.league) {
      await this.takeLeague(name, topic, d, tx, table);
    } else {
      const known = await this.db.prepare("SELECT owner FROM vaults WHERE vault = ?").bind(from).first<string>("owner");
      if (!known) return;
      if (name === "traded") {
        await this.run("INSERT OR REPLACE INTO trades VALUES (?, ?, ?, ?, ?, ?, ?)", id, from, topic[0], d.before, d.after, at, tx).run();
      } else if (name === "assigned") {
        await this.run("INSERT INTO pots VALUES (?1, ?2, ?3, ?3, 1) ON CONFLICT DO UPDATE SET open = 1", from, topic[0], known).run();
      } else if (name === "followed") {
        await this.run("INSERT OR REPLACE INTO pots VALUES (?, ?, ?, ?, 1)", from, d.pot, known, topic[0]).run();
      } else if (name === "left") {
        await this.run("UPDATE pots SET open = 0 WHERE vault = ? AND pot = ?", from, topic[0]).run();
      } else if (name === "fee_paid") {
        await this.run("INSERT OR REPLACE INTO fees VALUES (?, ?, ?, ?, ?, ?, ?)", id, from, d.pot, topic[0], d.amount, at, tx).run();
      }
    }
  }

  private async takeLeague(name: string, topic: never[], d: Row, tx: string, table: (l: never) => unknown) {
    const player = topic[0] as unknown as string;
    if (name === "joined") {
      const m = await this.chain.read<{ division: number; season: number; league: number | null }>(this.league.contracts.league, "player_state", v.addr(player));
      await this.run("UPDATE players SET division = ? WHERE player = ?", m.division, player).run();
      if (m.league !== null && m.league !== undefined) table({ season: m.season, division: m.division, number: m.league } as never);
    } else if (name === "season_started") {
      await this.run("INSERT OR REPLACE INTO seasons VALUES (?, ?)", topic[0], tx).run();
      for (let division = 0; division <= 4; division++) {
        const n = await this.chain.read<number>(this.league.contracts.league, "managers", v.u32(topic[0]), v.u32(division));
        for (let number = 0; number < Math.ceil(n / 20); number++) table({ season: topic[0], division, number } as never);
      }
    } else if (name === "league_scored") {
      table(topic[0]);
      const g = d.gameweek as number;
      await this.db.batch(
        (d.points as [string, bigint][]).map(([p, n]) => this.run("INSERT OR REPLACE INTO scores VALUES (?, ?, ?, ?)", p, g, Number(n), tx)),
      );
    } else if (name === "league_finished") {
      table(topic[0]);
    } else if (name === "offered") {
      await this.run("INSERT OR REPLACE INTO offers VALUES (?, ?, ?, NULL, ?)", player, d.season, Number(d.until), tx).run();
    } else if (name === "answered") {
      await this.run("UPDATE offers SET answer = ? WHERE player = ? AND answer IS NULL", d.yes ? 1 : 0, player).run();
    } else if (name === "promoted" || name === "relegated") {
      await this.db.batch([
        this.run("INSERT OR REPLACE INTO moves VALUES (?, ?, ?, ?, ?)", player, d.season, d.division, name === "promoted" ? 1 : 0, tx),
        this.run("UPDATE players SET division = ? WHERE player = ?", d.division, player),
      ]);
    } else if (name === "admitted") {
      await this.run("UPDATE players SET division = ? WHERE player = ?", (d.pass as { division: number }).division, player).run();
    }
  }

  /**
   * A gameweek played on real prices before the league could score one (scripts/simulate-gameweek.ts) stays
   * until the chain's own prices pass `until`, then every row it wrote goes.
   */
  private async dropSimulated(g: number) {
    const got = await this.db.prepare("SELECT value FROM cursors WHERE name = 'simulated'").first<string>("value");
    if (!got) return;
    const s = JSON.parse(got) as { until: number; gameweeks: number[]; leagues: [number, number, number][] };
    if (g < s.until) return;
    const weeks = s.gameweeks.map(() => "?").join(",");
    await this.db.batch([
      this.run("DELETE FROM scores WHERE tx = 'simulated'"),
      this.run("DELETE FROM squads WHERE tx = 'simulated'"),
      this.run(`DELETE FROM gameweeks WHERE gameweek IN (${weeks}) AND gameweek IN (SELECT gameweek FROM snapshots WHERE tx = 'simulated')`, ...s.gameweeks),
      this.run("DELETE FROM snapshots WHERE tx = 'simulated'"),
      ...s.leagues.flatMap(([season, division, number]) => [
        this.run("DELETE FROM entries WHERE season = ? AND division = ? AND number = ?", season, division, number),
        this.run("DELETE FROM leagues WHERE season = ? AND division = ? AND number = ?", season, division, number),
      ]),
      this.run("DELETE FROM cursors WHERE name = 'simulated'"),
    ]);
  }

  async refreshTable(season: number, division: number, number: number) {
    const id = v.struct({ season: v.u32(season), division: v.u32(division), number: v.u32(number) });
    const t = await this.chain.read<Table | null>(this.league.contracts.league, "standing", id);
    if (!t) return;
    const rows = [...t.rows].sort(order);
    await this.db.batch([
      this.run("INSERT OR REPLACE INTO leagues VALUES (?, ?, ?, ?, ?)", season, division, number, t.scored, t.finished ? 1 : 0),
      this.run("DELETE FROM entries WHERE season = ? AND division = ? AND number = ?", season, division, number),
      ...rows.map((r, i) =>
        this.run("INSERT INTO entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", season, division, number, r.player, Number(r.points), Number(r.index) / 1e12 - 1, r.weeks, r.transfers, r.joined, r.house ? 1 : 0, i + 1, r.from),
      ),
    ]);
  }
}
