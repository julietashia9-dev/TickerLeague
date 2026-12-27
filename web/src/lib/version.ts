import { useEffect, useState } from "react";
import { read, vaultVersion } from "./chain";

/** The newest vault version, and whether this vault is behind it. An old vault's squad can't trade. */
export function useVersion(vault: string | null | undefined) {
  const [seen, setSeen] = useState<{ latest: string; mine: string | null } | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!vault) return;
    let live = true;
    Promise.all([read<string>("registry", "latest"), vaultVersion(vault)])
      .then(([latest, mine]) => live && setSeen({ latest, mine }))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, [vault, turn]);
  return { latest: seen?.latest, old: !!seen?.mine && seen.mine !== seen.latest, again: () => setTurn((n) => n + 1) };
}
