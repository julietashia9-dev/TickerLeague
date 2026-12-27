/** Works out who should hear about what, and sends each alert once. */
import { currentGameweek, deadline, nextGameweek } from "../../web/src/game/clock.ts";
import type { League } from "./league.ts";
import { sendPush, type VapidKeys } from "./push.ts";

interface Row {
  endpoint: string;
  player: string;
  keys: string;
  /** Kinds this player switched off. */
  off: string;
  /** Recent alerts, so none goes twice. */
  sent: string;
}
export type Kind = "deadline" | "result" | "move" | "offer" | "approve" | "floor";

export async function sendAlerts(db: D1Database, league: League, now: number, vapid: VapidKeys | null): Promise<number> {
  if (!vapid) return 0;
  const next = nextGameweek(league.clock, now);
  const left = deadline(league.clock, next) - now;
  const last = currentGameweek(league.clock, now) - 1;
  const people = (await db.prepare("SELECT * FROM push_subscriptions").all<Row>()).results;
  let count = 0;
  for (const p of people) {
    const say: [Kind, string, string, string][] = [];
    if (left > 0 && left < 3_600) say.push(["deadline", `d${next}`, "One hour to the deadline", "Lock your squad before it closes."]);
    const score = await db
      .prepare("SELECT points FROM scores WHERE player = ? AND gameweek = ?")
      .bind(p.player, last)
      .first<number>("points");
    if (score !== null) say.push(["result", `r${last}`, "Your gameweek result is in", `${(score / 10).toFixed(1)} points.`]);
    const move = await db
      .prepare("SELECT season, up FROM moves WHERE player = ? ORDER BY season DESC")
      .bind(p.player)
      .first<{ season: number; up: number }>();
    if (move) say.push(["move", `m${move.season}`, move.up ? "You’re going up" : "You’re going down", "See your new league."]);
    const offer = await db
      .prepare("SELECT season, until FROM offers WHERE player = ? AND answer IS NULL AND until > ?")
      .bind(p.player, now)
      .first<{ season: number; until: number }>();
    if (offer) {
      say.push(["offer", `o${offer.season}`, "A Championship seat is yours", "Your offer is open for three days."]);
      if (offer.until - now < 86_400) say.push(["offer", `l${offer.season}`, "Last day for your Championship seat", "Answer before the offer closes."]);
    }
    const waiting = await db
      .prepare(
        `SELECT s.gameweek FROM pots JOIN squads s ON s.player = pots.manager AND s.state = 'open'
         WHERE pots.owner = ?1 AND pots.manager != ?1 AND pots.open = 1 ORDER BY s.gameweek DESC`,
      )
      .bind(p.player)
      .first<number>("gameweek");
    if (waiting !== null && waiting === last + 1) say.push(["approve", `a${waiting}`, "A new squad to copy", "A manager you follow has a new squad."]);
    const closed = await db
      .prepare("SELECT manager FROM pots WHERE owner = ?1 AND manager != ?1 AND open = 0 LIMIT 1")
      .bind(p.player)
      .first<string>("manager");
    if (closed) say.push(["floor", `f${closed.slice(0, 8)}`, "A squad you followed was sold", "The money is back in your cash."]);

    const sent = new Set(p.sent.split(",").filter(Boolean));
    let kept = true;
    for (const [kind, id, title, body] of say) {
      if (sent.has(id)) continue;
      sent.add(id);
      if (p.off.split(",").includes(kind)) continue;
      kept = await sendPush({ endpoint: p.endpoint, keys: JSON.parse(p.keys) }, { title, body, kind }, vapid).catch(() => true);
      if (!kept) break;
      count++;
    }
    await (kept
      ? db.prepare("UPDATE push_subscriptions SET sent = ? WHERE endpoint = ?").bind([...sent].slice(-30).join(","), p.endpoint)
      : db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(p.endpoint)
    ).run();
  }
  return count;
}
