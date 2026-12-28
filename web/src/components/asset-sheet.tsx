"use client";
/** An asset's stats card, opened by tapping its shirt on any pitch. */
import Link from "next/link";
import { copy } from "@/copy";
import { ASSETS, positionOf } from "@/game/assets";
import { useApp } from "@/lib/app";
import { percent, price, tone } from "@/lib/words";
import { AssetFacts } from "./asset-facts";
import { Icon } from "./icons";
import { Logo } from "./shirt";
import { Sheet } from "./ui";

export function AssetSheet({ id, up, onClose }: { id: number | null; up?: boolean; onClose: () => void }) {
  const { state } = useApp();
  const a = id === null ? null : ASSETS[id];
  const live = id === null ? undefined : state.data?.live?.prices[id];
  const open = id === null ? undefined : state.data?.open?.prices[id];
  const move = live && open ? live / open - 1 : null;
  return (
    <Sheet open={a !== null} onClose={onClose} title={a?.code ?? ""}>
      {a && (
        <div className="grid gap-4">
          <div className="flex items-center gap-3">
            <Logo id={a.id} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{a.name}</p>
              <p className="text-sm text-quiet">{positionOf(a.id, up)}</p>
            </div>
            <div className="text-right">
              <p className="num text-xl font-bold">{live ? price(live) : "…"}</p>
              {move !== null && <p className={`num text-sm font-semibold ${tone(move)}`}>{percent(move)}</p>}
            </div>
          </div>
          <AssetFacts id={a.id} />
          <Link href={`/asset/${a.code.toLowerCase()}`} onClick={onClose} className="btn min-h-12 w-full">
            {copy.squad.profile}
            <Icon name="go" size={18} />
          </Link>
        </div>
      )}
    </Sheet>
  );
}
