"use client";
/** Leagues everybody is in without joining, like FPL's Overall, Second Chance and Rookie leagues. */
import Link from "next/link";
import { useState } from "react";
import { copy, DIVISIONS } from "@/copy";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { useService } from "@/lib/service";
import { Icon } from "./icons";
import { Empty, Title, Wait } from "./ui";

type Kind = "overall" | "late" | "rookies" | "gameweek";
interface Row { player: string; name: string | null; division: number; points: number }

const c = copy.overall;

export function Overall() {
  const { state, me } = useApp();
  const [kind, setKind] = useState<Kind>("overall");
  const [back, setBack] = useState(0);
  const s = state.data;
  // The gameweek league shows the last finished gameweek, stepping back from there.
  const g = s ? Math.max(0, s.gameweek - 1 - back) : 0;
  const got = useService<{ rows: Row[] }>(s ? `automatic/${kind}/${kind === "gameweek" ? g : s.season}` : null, 120);
  const id = me.data?.player;
  const rows = got.data?.rows ?? [];
  const mine = rows.findIndex((r) => r.player === id);
  return (
    <>
      <Title back="/leagues">{c.title}</Title>
      <div role="radiogroup" aria-label={c.title} className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {(Object.keys(c.kinds) as Kind[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${kind === k ? "bg-ink text-chalk" : "bg-line text-quiet"}`}>
            {c.kinds[k][0]}
          </button>
        ))}
      </div>
      <p className="mb-4 text-sm text-quiet">{c.kinds[kind][1]}</p>
      {kind === "gameweek" && s && (
        <div className="mb-4 flex items-center justify-between">
          <button type="button" aria-label={copy.status.earlier} disabled={g === 0} onClick={() => setBack(back + 1)} className="grid size-11 place-items-center rounded-full bg-card shadow-lift disabled:opacity-40">
            <Icon name="back" />
          </button>
          <p className="num text-2xl font-bold">{copy.stats.gw} {g}</p>
          <button type="button" aria-label={copy.status.later} disabled={back === 0} onClick={() => setBack(back - 1)} className="grid size-11 place-items-center rounded-full bg-card shadow-lift disabled:opacity-40">
            <Icon name="go" />
          </button>
        </div>
      )}
      {mine >= 0 && (
        <p className="mb-3 rounded-2xl bg-brand/18 px-4 py-3 font-semibold">{c.you(mine + 1, rows.length)}</p>
      )}
      {!got.data ? (
        <Wait on={got} rows={6} />
      ) : rows.length ? (
        <ol className="card divide-y divide-line overflow-hidden">
          {rows.map((r, i) => (
            <li key={r.player} className={r.player === id ? "bg-brand/18 font-bold" : ""}>
              <Link href={`/manager?id=${r.player}`} className="flex min-h-14 items-center gap-3 px-4">
                <span className="num w-8 text-lg font-bold">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="text-sm font-normal text-quiet">{DIVISIONS[r.division]}</span>
                <span className="num w-14 text-right text-lg font-bold">{signed(r.points / 10)}</span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <Empty text={c.empty} icon="trophy" />
      )}
    </>
  );
}
