"use client";
/** FPL's Statistics: every asset in one table, sorted however you like. */
import Link from "next/link";
import { useState } from "react";
import { copy } from "@/copy";
import { ASSETS, positionOf, POSITIONS, type Position } from "@/game/assets";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { lineFor, news, useStats } from "@/lib/stats";
import { useService } from "@/lib/service";
import { useWatchlist } from "@/lib/watch";
import { percent, price, tone } from "@/lib/words";
import { Icon } from "./icons";
import { PlayersForm } from "./player-card";
import { Logo } from "./shirt";
import { Title, Wait } from "./ui";

const c = copy.statsTable;
type Key = "price" | "day" | "move" | "form" | "total" | "started" | "captained" | "bought" | "sold";
const COLUMNS: [Key, string][] = [
  ["price", c.price], ["day", c.day], ["move", c.move], ["form", copy.stats.form], ["total", copy.stats.total],
  ["started", copy.stats.started], ["captained", copy.stats.captained], ["bought", copy.stats.bought], ["sold", copy.stats.sold],
];

export function StatsTable() {
  const { state, trouble } = useApp();
  const stats = useStats();
  const history = useService<{ at: number; prices: number[] }[]>("history", 300);
  const watch = useWatchlist();
  const [by, setBy] = useState<Key>("form");
  const [up, setUp] = useState(false);
  const [only, setOnly] = useState<Position | "all" | "watch">("all");
  if (!stats.data || !state.data) return <><Title>{c.title}</Title><Wait on={stats.data ? state : stats} rows={8} /></>;
  const s = state.data;
  /** How far a price has moved in the last day, from the copies taken every five minutes. */
  const dayMove = (id: number, live: number) => {
    const t = history.data;
    if (!t?.length || !live) return 0;
    const then = t.find((x) => x.at >= t.at(-1)!.at - 86_400)?.prices[id];
    return then ? live / then - 1 : 0;
  };
  const rows = ASSETS.map((a) => {
    const l = lineFor(stats.data, a.id);
    const [live, open] = [s.live?.prices[a.id] ?? 0, s.open?.prices[a.id] ?? 0];
    return {
      a, l, live, flag: news(s, a.id, trouble === "paused")?.flag ?? null,
      values: {
        price: live, day: dayMove(a.id, live), move: live && open ? live / open - 1 : 0, form: l.form ?? -Infinity, total: l.total,
        started: l.started ?? 0, captained: l.captained ?? 0, bought: l.bought, sold: l.sold,
      } as Record<Key, number>,
    };
  })
    .filter((r) => only === "all" || (only === "watch" ? watch.watching(r.a.id) : r.a.position === only))
    .sort((x, y) => (up ? 1 : -1) * (x.values[by] - y.values[by]));
  const filters: [Position | "all" | "watch", string][] = [["all", c.all], ["watch", c.watch], ...[...POSITIONS].reverse().map((p) => [p, `${p}s`] as [Position, string])];
  const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);
  const cell = (r: (typeof rows)[number], k: Key) => {
    const { l } = r;
    switch (k) {
      case "price": return r.live ? price(r.live) : "–";
      case "day": return <span className={tone(r.values.day)}>{percent(r.values.day)}</span>;
      case "move": return <span className={tone(r.values.move)}>{percent(r.values.move)}</span>;
      case "form": return l.form === null ? "–" : signed(l.form);
      case "total": return signed(l.total);
      case "started": return pct(l.started);
      case "captained": return pct(l.captained);
      default: return l[k];
    }
  };
  return (
    <>
      <Title>{c.title}</Title>
      <div className="mb-6"><PlayersForm compact /></div>
      <div role="radiogroup" aria-label={c.filter} className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {filters.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={only === k} onClick={() => setOnly(k)} className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${only === k ? "bg-ink text-chalk" : "bg-line text-quiet"}`}>
            {label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="card p-6 text-center text-quiet">{c.noWatch}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left">
            <thead>
              <tr className="border-b border-line text-xs text-quiet">
                <th className="sticky left-0 bg-card px-3 py-2 pl-12 font-semibold">{c.asset}</th>
                {COLUMNS.map(([k, label]) => (
                  <th key={k} className="px-1.5 py-1 text-right font-semibold" aria-sort={by === k ? (up ? "ascending" : "descending") : "none"}>
                    <button type="button" className={`min-h-11 ${by === k ? "text-text" : ""}`} onClick={() => (by === k ? setUp(!up) : (setBy(k), setUp(false)))}>
                      {label}
                      {by === k && <span aria-hidden>{up ? " ↑" : " ↓"}</span>}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.a.id} className="h-14">
                  <td className="sticky left-0 bg-card pl-1 pr-2">
                    <span className="flex items-center gap-2">
                      <button type="button" aria-pressed={watch.watching(r.a.id)} aria-label={`${c.watchOne} ${r.a.code}`} onClick={() => watch.toggle(r.a.id)} className={`grid size-11 shrink-0 place-items-center ${watch.watching(r.a.id) ? "text-gold" : "text-quiet/50"}`}>
                        <Icon name="star" size={18} />
                      </button>
                      <Link href={`/asset/${r.a.code.toLowerCase()}`} className="flex min-h-11 items-center gap-2">
                        <Logo id={r.a.id} size={28} />
                        <span>
                          <span className="num flex items-center gap-1.5 text-[1.0625rem] font-bold leading-tight">
                            {r.a.code}
                            {r.flag && <span aria-label={c.flag} className={`size-2 rounded-full ${r.flag === "out" ? "bg-flare" : "bg-gold"}`} />}
                          </span>
                          <span className="block text-xs text-quiet">{positionOf(r.a.id)}</span>
                        </span>
                      </Link>
                    </span>
                  </td>
                  {COLUMNS.map(([k]) => (
                    <td key={k} className="num px-1.5 text-right font-semibold">{cell(r, k)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
