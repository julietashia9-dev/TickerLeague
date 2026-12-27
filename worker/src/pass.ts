/**
 * Signs the passes that move a manager between the two networks, which can't read each other.
 * This is the one trusted step in the game, so every pass is kept with the result behind it.
 */
import { hash, Keypair } from "@stellar/stellar-sdk";
import type { Squad } from "../../web/src/game/squad.ts";
import { squadVal, v, type Val } from "./chain.ts";

export interface Pass {
  player: string;
  season: number;
  division: number;
  from: { season: number; division: number; number: number };
  place: number;
  /** Transaction on the other network that proves the result. */
  proof: string;
}

const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));

export const passVal = (p: Pass): Val =>
  v.struct({
    player: v.addr(p.player),
    season: v.u32(p.season),
    division: v.u32(p.division),
    from: v.struct({ season: v.u32(p.from.season), division: v.u32(p.from.division), number: v.u32(p.from.number) }),
    place: v.u32(p.place),
    proof: v.bytes(unhex(p.proof)),
  });

/** Bound to the contract it's for, so a pass can't be used anywhere else. */
export const signPass = (k: Keypair, league: string, p: Pass) =>
  k.sign(v.vec([v.addr(league), passVal(p)]).toXdr() as never);

export const signCarry = (k: Keypair, squads: string, player: string, gameweek: number, s: Squad) =>
  k.sign(v.vec([v.addr(squads), v.addr(player), v.u32(gameweek), squadVal(s)]).toXdr() as never);

export const passId = (p: Pass) =>
  [...(hash(passVal(p).toXdr() as never) as Uint8Array)].map((x) => x.toString(16).padStart(2, "0")).join("");
