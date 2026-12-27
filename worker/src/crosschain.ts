/** Finishes USDC coming from another chain through Circle's transfer service. */
import type { Fleet } from "./league.ts";
import { v } from "./chain.ts";

/** Circle's numbers for the chains a player can send from. */
export const DOMAINS: Record<string, number> = { ethereum: 0, arbitrum: 3, base: 6 };
const WAIT_DAYS = 3;

interface Arrival {
  id: string;
  chain: string;
  tx: string;
  at: number;
}
interface Message {
  status: string;
  message: string;
  attestation: string;
}

const unhex = (s: string) => Uint8Array.from(s.replace(/^0x/, "").match(/../g) ?? [], (x) => parseInt(x, 16));

export async function finishArrivals(db: D1Database, fleet: Fleet, circle: string, transmitter: string): Promise<string[]> {
  if (!transmitter) return [];
  const due = await db.prepare("SELECT id, chain, tx, at FROM arrivals WHERE state = 'waiting' LIMIT 5").all<Arrival>();
  const did: string[] = [];
  const settle = (id: string, state: string, result: string) =>
    db.prepare("UPDATE arrivals SET state = ?, result = ? WHERE id = ?").bind(state, result, id).run();
  for (const a of due.results) {
    const r = await fetch(`${circle}/v2/messages/${DOMAINS[a.chain]}?transactionHash=${a.tx}`);
    const m = r.ok ? ((await r.json()) as { messages?: Message[] }).messages?.[0] : undefined;
    if (m?.status === "complete") {
      const sent = await fleet.call(transmitter, "receive_message", v.bytes(unhex(m.message)), v.bytes(unhex(m.attestation)));
      await settle(a.id, "arrived", sent.hash);
      did.push(`finished ${a.chain} transfer`);
    } else if (Date.now() / 1000 - a.at > WAIT_DAYS * 86_400) {
      await settle(a.id, "not found", "");
    }
  }
  return did;
}
