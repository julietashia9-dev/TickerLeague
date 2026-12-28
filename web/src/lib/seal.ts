/** Seals a squad so that nobody, us included, can read it before the deadline. */
import league from "@/config/testnet.json";
import type { Squad } from "@/game/squad";

export interface Sealed {
  gameweek: number;
  squad: Squad;
  salt: string;
}
/** A seal is only good for the contract it was made for. */
const KEEP = `sealed-squad:${league.contracts.squads.slice(-8)}`;

export async function lock(squad: Squad, salt: Uint8Array, deadline: number): Promise<Uint8Array> {
  const { Buffer } = await import("buffer");
  globalThis.Buffer ??= Buffer as never;
  const { mainnetClient, roundAt, timelockEncrypt } = await import("tlock-js");
  const { starters, shares, bench, captain, vice, chip } = squad;
  const plain = Buffer.from([...starters, ...shares, ...bench, captain, vice, chip, ...salt]);
  const drand = mainnetClient();
  // The round drand publishes just after the deadline.
  const round = roundAt(deadline * 1000 + 3_000, await drand.chain().info());
  return new TextEncoder().encode(await timelockEncrypt(round, plain as never, drand));
}

/** The phone keeps its own copy, so a player can open their squad even if our service is away. */
export const remember = (player: string, s: Sealed) => localStorage.setItem(`${KEEP}:${player}`, JSON.stringify(s));
export function recall(player: string): Sealed | null {
  const s = localStorage.getItem(`${KEEP}:${player}`);
  return s ? (JSON.parse(s) as Sealed) : null;
}
