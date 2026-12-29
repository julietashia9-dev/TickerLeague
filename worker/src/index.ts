import { DurableObject } from "cloudflare:workers";
import { Keypair, scValToNative } from "@stellar/stellar-sdk";
import mainnet from "../../web/src/config/mainnet.json" with { type: "json" };
import { currentGameweek, deadline, firstOf, weekOf, weeksIn } from "../../web/src/game/clock.ts";
import { sendAlerts } from "./alerts.ts";
import * as api from "./api.ts";
import { care } from "./care.ts";
import { Chain, v } from "./chain.ts";
import { DOMAINS, finishArrivals } from "./crosschain.ts";
import { Engine, type Job } from "./engine.ts";
import { cup, headToHead } from "./h2h.ts";
import { Indexer, json } from "./indexer.ts";
import { Fleet, leagueOf, type League, type Secrets } from "./league.ts";
import { Passes } from "./passes.ts";
import { Relay, type RelayBody } from "./relay.ts";

export { Wire } from "./wire.ts";

interface Bindings extends Secrets {
  DB: D1Database;
  CLOCK: DurableObjectNamespace<Clock>;
  RELAY: DurableObjectNamespace<RelayDesk>;
  ACCOUNT_HASH: string;
  APP_ORIGIN: string;
  CIRCLE_URL: string;
  CIRCLE_TRANSMITTER: string;
  VAPID_PUBLIC: string;
  VAPID_PRIVATE: string;
  VAPID_CONTACT: string;
  /** The real-money league, once it's up. Until then nothing here touches the main network but prices. */
  UPPER?: string;
}

const MINUTE = 60_000;
const RETRY = 5_000;

/** One instance that wakes itself and runs every timed job. */
export class Clock extends DurableObject<Bindings> {
  private league: League;
  private chain: Chain;
  private indexer: Indexer;
  private engine: Engine;
  private fleet: Fleet;
  private busy: Promise<Job[]> | null = null;

  constructor(ctx: DurableObjectState, env: Bindings) {
    super(ctx, env);
    this.league = leagueOf(env);
    this.chain = new Chain(this.league.rpc, this.league.passphrase);
    this.fleet = new Fleet(this.chain, env.RUNNERS);
    this.indexer = new Indexer(env.DB, this.chain, this.league);
    this.engine = new Engine(env.DB, this.chain, this.league, Keypair.fromSecret(env.KEEPER), this.fleet);
  }

  /** Makes sure the timer is set. Safe to call at any time. */
  async wake() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 500);
  }

  async alarm() {
    // Also wakes just after a deadline, whichever comes first.
    const now = Date.now();
    const g = currentGameweek(this.league.clock, now / 1000);
    const next = deadline(this.league.clock, g + 1) * 1000 + 3_000;
    await this.ctx.storage.setAlarm(Math.min(now + MINUTE, next > now ? next : now + MINUTE));
    const jobs = await this.run();
    // The deadline's prices didn't go in. Everything after them waits, so try again soon.
    const justPassed = now - deadline(this.league.clock, g) * 1000 < 10 * MINUTE;
    if (justPassed && jobs.some((j) => (j.name === "mirror" || j.name === "clock") && j.error)) {
      await this.ctx.storage.setAlarm(Date.now() + RETRY);
    }
  }

  /** Runs what's due, once at a time. The app's “Move the gameweek on” button calls this too. */
  run(): Promise<Job[]> {
    this.busy ??= this.work().finally(() => (this.busy = null));
    return this.busy;
  }

  private async work(): Promise<Job[]> {
    const jobs: Job[] = [];
    const extra = async (name: string, run: () => Promise<string[]>) => {
      try {
        jobs.push({ name, did: await run() });
      } catch (e) {
        jobs.push({ name, did: [], error: (e as Error).message.slice(0, 300) });
      }
    };
    const index = () => this.indexer.catchUp().then((n) => (n ? [`read ${n} events`] : []));
    await extra("index", index);
    jobs.push(...(await this.engine.tick()));
    await extra("index again", index);
    const now = await this.chain.now();
    await extra("pass", () => this.passes(now));
    await extra("crosschain", () => finishArrivals(this.env.DB, this.fleet, this.env.CIRCLE_URL, this.env.CIRCLE_TRANSMITTER));
    await extra("alerts", async () => {
      const { VAPID_PUBLIC: publicKey, VAPID_PRIVATE: privateJwk, VAPID_CONTACT: contact } = this.env;
      const n = await sendAlerts(this.env.DB, this.league, now, privateJwk ? { publicKey, privateJwk, contact } : null);
      return n ? [`sent ${n}`] : [];
    });
    await extra("care", () => care(this.env.DB, this.chain, this.league, this.fleet, now, `${this.env.RUNNERS},${this.env.SPONSORS},${this.env.KEEPER}`));
    await this.indexer.setCursor("jobs", json({ at: now, jobs: jobs.filter((j) => j.did.length || j.error) }));
    return jobs;
  }

  private async passes(now: number): Promise<string[]> {
    if (!this.env.UPPER) return [];
    const league = JSON.parse(this.env.UPPER) as League;
    const chain = new Chain(league.rpc, league.passphrase);
    const high = { chain, league, fleet: new Fleet(chain, this.env.RUNNERS) };
    const p = new Passes(this.env.DB, { chain: this.chain, league: this.league, fleet: this.fleet }, high, Keypair.fromSecret(this.env.PASS_SIGNER));
    return [...(await p.up()), ...(await p.down(now)), ...(await p.carry())];
  }
}

/** Sends players' signed actions, and reads the chain for them. */
export class RelayDesk extends DurableObject<Bindings> {
  private relay: Relay;
  private indexer: Indexer;

  constructor(ctx: DurableObjectState, env: Bindings) {
    super(ctx, env);
    const league = leagueOf(env);
    const chain = new Chain(league.rpc, league.passphrase);
    this.relay = new Relay(chain, league, new Fleet(chain, env.SPONSORS), env.ACCOUNT_HASH);
    this.indexer = new Indexer(env.DB, chain, league);
  }
  /** Answers that need the chain itself. A plain call has too little computing time for them. */
  async look(path: string): Promise<string> {
    return json((await route(new Request(`https://league${path}`), this.env)) ?? null);
  }
  open(address: string, connection: string): Promise<boolean> {
    return this.relay.open(address, connection);
  }
  async send(body: RelayBody, connection: string): Promise<string> {
    const out = await this.relay.send(body, connection);
    // The next screen should already show what just happened.
    if (out.success) {
      await this.indexer.catchUp().catch((e) => console.error("index after relay", e));
      // A new squad or deposit is bought straight away, not at the next minute.
      this.ctx.waitUntil(clockOf(this.env).run().then(() => undefined));
    }
    return json(out);
  }
}

/** Routes that read the chain, so they run in the relay's object. */
const DEEP = ["mini", "versus", "minis", "deposits"];
const relayOf = (env: Bindings) => env.RELAY.get(env.RELAY.idFromName("relay"));
const clockOf = (env: Bindings) => env.CLOCK.get(env.CLOCK.idFromName("clock"));

/** A mini-league by the code that opens it now. */
interface Mini { code: string; name: string; owner: string; members: string[]; starts: number }
const miniOf = (league: League, code: string) =>
  new Chain(league.rpc, league.passphrase).read<Mini | null>(league.contracts.minis, "mini", v.sym(code.toUpperCase().slice(0, 6)));

async function route(req: Request, env: Bindings): Promise<unknown> {
  const url = new URL(req.url);
  const [, name, ...rest] = url.pathname.split("/");
  const league = leagueOf(env);
  const now = Math.floor(Date.now() / 1000);
  const db = env.DB;

  if (req.method === "POST") {
    const from = req.headers.get("cf-connecting-ip") ?? "local";
    if (name === "relay") {
      const body = (await req.json()) as RelayBody;
      return JSON.parse(await relayOf(env).send(body, from));
    }
    if (name === "open") {
      const { address } = (await req.json()) as { address: string };
      return { ok: /^G[A-Z2-7]{55}$/.test(address) && (await relayOf(env).open(address, from)) };
    }
    if (name === "advance") return { jobs: await clockOf(env).run() };
    if (name === "alerts") {
      const s = (await req.json()) as { player: string; endpoint: string; keys: object; off?: string[]; stop?: boolean };
      if (!s.endpoint?.startsWith("https://")) return null;
      if (s.stop) await db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(s.endpoint).run();
      else {
        await db
          .prepare("INSERT INTO push_subscriptions (endpoint, player, keys, off) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET player = ?2, keys = ?3, off = ?4")
          .bind(s.endpoint, s.player, JSON.stringify(s.keys), (s.off ?? []).join(","))
          .run();
      }
      return { ok: true };
    }
    if (name === "arrivals") {
      const a = (await req.json()) as { vault: string; chain: string; tx: string };
      if (!(a.chain in DOMAINS) || !/^0x[0-9a-f]{64}$/i.test(a.tx)) return null;
      await db
        .prepare("INSERT OR IGNORE INTO arrivals VALUES (?, ?, ?, ?, 'waiting', ?, NULL)")
        .bind(`${a.chain}:${a.tx}`, a.vault, a.chain, a.tx, now)
        .run();
      return { ok: true };
    }
    return null;
  }

  switch (name) {
    case "":
    case "health": {
      await clockOf(env).wake();
      const jobs = await db.prepare("SELECT value FROM cursors WHERE name = 'jobs'").first<string>("value");
      return { ok: true, ...(jobs ? JSON.parse(jobs) : {}) };
    }
    case "state":
      return { ...(await api.state(db, league, now)), country: req.cf?.country ?? null };
    case "player":
      return api.player(db, rest[0]);
    case "name":
      return { taken: !!(await db.prepare("SELECT 1 FROM players WHERE lower(name) = lower(?)").bind(rest[0] ?? "").first()) };
    case "table":
      return api.table(db, +rest[0], +rest[1], +rest[2], currentGameweek(league.clock, now));
    case "divisions":
      return api.divisions(db, +rest[0]);
    case "managers":
      return api.managers(db, league);
    case "followers":
      return api.followers(db, rest[0]);
    case "club":
      return api.club(db, +rest[0]);
    case "mini": {
      const m = await miniOf(league, rest[0] ?? "");
      return m && { code: m.code, name: m.name, owner: m.owner, starts: m.starts, rows: await api.miniTable(db, m.members, m.starts) };
    }
    case "versus": {
      // Head-to-head and cup for a mini-league, this season, from the scores already in.
      const m = await miniOf(league, rest[0] ?? "");
      if (!m) return null;
      const { season } = weekOf(league.clock, currentGameweek(league.clock, now));
      const marks = m.members.map(() => "?").join(",");
      const got = m.members.length
        ? (await db.prepare(`SELECT player, gameweek, points FROM scores WHERE player IN (${marks})`).bind(...m.members).all<{ player: string; gameweek: number; points: number }>()).results
        : [];
      const scores = new Map<number, Map<string, number>>();
      for (const r of got) {
        if (weekOf(league.clock, r.gameweek).season !== season) continue;
        if (!scores.has(r.gameweek)) scores.set(r.gameweek, new Map());
        scores.get(r.gameweek)!.set(r.player, r.points);
      }
      const first = firstOf(league.clock, season);
      const weeks = Array.from({ length: weeksIn(league.clock, season) }, (_, i) => first + i).filter((g) => g >= m.starts);
      return { season, gameweeks: weeks, members: await api.members(db, m.members), h2h: headToHead(m.members, weeks, scores), cup: cup(m.members, weeks, scores) };
    }
    case "minis": {
      const chain = new Chain(league.rpc, league.passphrase);
      const codes = await chain.read<string[]>(league.contracts.minis, "minis", v.addr(rest[0]));
      return Promise.all(codes.map(async (code) => ({ code, name: (await miniOf(league, code))?.name ?? "" })));
    }
    case "gameweek":
      return api.gameweek(db, +rest[0]);
    case "history":
      return api.history(db);
    case "stats":
      return api.stats(db, league);
    case "automatic":
      return ["overall", "late", "rookies", "gameweek"].includes(rest[0]) ? api.automatic(db, league, rest[0], +rest[1] || 0) : null;
    case "gameweeks":
      return api.gameweeksOf(db, league, rest[0] ?? "");
    case "proof":
      return { ...(await api.proof(db, league)), upper: mainnet.contracts, router: mainnet.router, feeds: { redstone: mainnet.redstone, reflector: mainnet.reflector } };
    case "arrivals":
      return (await db.prepare("SELECT * FROM arrivals WHERE vault = ? ORDER BY at DESC LIMIT 10").bind(rest[0]).all()).results;
    case "deposits":
      return deposits(new Chain(league.rpc, league.passphrase), league.tokens[0], rest[0]);
    case "push-key":
      return { key: env.VAPID_PUBLIC ?? "" };
  }
  return null;
}

/** About half a day of ledgers. */
const DEPOSIT_LEDGERS = 8_000;

/** Money lately sent to a vault's tagged address, with the pot each amount was meant for. */
async function deposits(chain: Chain, usdc: string, vault: string) {
  const { sequence } = await chain.server.getLatestLedger();
  const topics = [[v.sym("transfer").toXdr("base64"), "*", v.addr(vault).toXdr("base64"), "**"]];
  const got = await chain.server.getEvents({
    filters: [{ type: "contract", contractIds: [usdc], topics }], startLedger: sequence - DEPOSIT_LEDGERS, limit: 200,
  });
  return got.events.flatMap((e) => {
    const d = scValToNative(e.value) as { amount: bigint; to_muxed_id: bigint } | bigint;
    if (typeof d === "bigint" || typeof d.to_muxed_id !== "bigint") return [];
    return [{ id: e.id, pot: Number(d.to_muxed_id), amount: String(d.amount), at: Math.floor(Date.parse(e.ledgerClosedAt) / 1000), tx: e.txHash }];
  });
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("origin") ?? "";
    const headers: Record<string, string> = {
      "access-control-allow-origin": env.APP_ORIGIN.split(",").includes(origin) ? origin : env.APP_ORIGIN.split(",")[0],
      "access-control-allow-headers": "content-type,x-client-name,x-client-version",
      "access-control-allow-methods": "GET,POST",
      "content-type": "application/json",
      vary: "origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers });
    try {
      const { pathname } = new URL(req.url);
      const deep = req.method === "GET" && DEEP.includes(pathname.split("/")[1]);
      const out = deep ? JSON.parse(await relayOf(env).look(pathname)) : await route(req, env);
      if (out === null || out === undefined) return new Response('{"error":"not found"}', { status: 404, headers });
      return new Response(json(out), { headers });
    } catch (e) {
      console.error((e as Error).message);
      return new Response(json({ error: "Something went wrong. Try again in a moment." }), { status: 500, headers });
    }
  },
  /** The timer keeps itself going. These calls only restart it if it ever stops. */
  async scheduled(_, env) {
    await clockOf(env).wake();
  },
} satisfies ExportedHandler<Bindings>;
