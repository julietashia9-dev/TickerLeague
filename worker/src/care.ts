/** Once a day: keeps storage alive and warns when an account that pays fees is running low. */
import { Keypair } from "@stellar/stellar-sdk";
import { Chain, v } from "./chain.ts";
import type { Fleet, League } from "./league.ts";

const DAY = 86_400;
const LOW_XLM = 50;

export async function care(db: D1Database, chain: Chain, league: League, fleet: Fleet, now: number, payers: string): Promise<string[]> {
  const last = Number((await db.prepare("SELECT value FROM cursors WHERE name = 'care'").first("value")) ?? 0);
  if (now - last < DAY) return [];
  await db.prepare("INSERT OR REPLACE INTO cursors VALUES ('care', ?)").bind(String(now)).run();
  const did: string[] = [];
  // Reading a contract keeps it alive. These extend what nobody has touched for a while.
  await fleet.call(league.contracts.registry, "extend", v.none());
  const quiet = await db
    .prepare(
      `SELECT owner FROM vaults v WHERE NOT EXISTS (SELECT 1 FROM trades t WHERE t.vault = v.vault AND t.at > ?) LIMIT 50`,
    )
    .bind(now - 60 * DAY)
    .all<{ owner: string }>();
  for (const { owner } of quiet.results) await fleet.call(league.contracts.registry, "extend", v.addr(owner));
  if (quiet.results.length) did.push(`kept ${quiet.results.length} vaults alive`);
  // Old price samples are only for charts.
  await db.prepare("DELETE FROM ticks WHERE at < ? AND at % 3600 != 0").bind(now - 2 * DAY).run();
  for (const secret of payers.split(",").filter(Boolean)) {
    const who = Keypair.fromSecret(secret).publicKey();
    const { balance } = await chain.server.getAccountEntry(who);
    const xlm = Number(balance) / 1e7;
    if (xlm < LOW_XLM) {
      console.warn(`low balance: ${who} has ${xlm} XLM`);
      did.push(`${who.slice(0, 6)} is low: ${Math.floor(xlm)} XLM`);
    }
  }
  return did;
}
