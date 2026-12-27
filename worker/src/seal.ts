/** Opens time-locked squads. The app closes them with the same drand network. */
import { mainnetClient, timelockDecrypt } from "tlock-js";
import type { Squad } from "../../web/src/game/squad.ts";

export interface Opened {
  squad: Squad;
  salt: Uint8Array;
}

/** A sealed copy is the squad in 15 bytes, then 32 bytes of salt. */
export function unpack(b: Uint8Array): Opened {
  if (b.length !== 47) throw new Error("not a squad");
  return {
    squad: {
      starters: [...b.slice(0, 5)], shares: [...b.slice(5, 10)], bench: [...b.slice(10, 12)],
      captain: b[12], vice: b[13], chip: b[14],
    },
    salt: b.slice(15),
  };
}

export async function open(lockedCopy: Uint8Array): Promise<Opened> {
  const text = new TextDecoder().decode(lockedCopy);
  return unpack(new Uint8Array(await timelockDecrypt(text, mainnetClient())));
}
