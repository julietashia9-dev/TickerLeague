"use client";
/** The numbers FPL puts in a player sheet, for one asset. */
import { copy } from "@/copy";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { lineFor, news, useStats } from "@/lib/stats";
import { tone } from "@/lib/words";

const c = copy.stats;
const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);

export function NewsLine({ id }: { id: number }) {
  const { state, trouble } = useApp();
  const n = news(state.data, id, trouble === "paused");
  if (!n) return null;
  return (
    <p role="note" className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-medium ${n.flag === "out" ? "bg-flare/20" : "bg-gold/20"}`}>
      <span aria-hidden className={`mt-1 size-2.5 shrink-0 rounded-full ${n.flag === "out" ? "bg-flare" : "bg-gold"}`} />
      {n.text}
    </p>
  );
}

export function AssetFacts({ id }: { id: number }) {
  const stats = useStats();
  const a = lineFor(stats.data, id);
  const cells: [string, string, string?][] = [
    [c.form, a.form === null ? "–" : signed(a.form), c.formLead],
    [c.total, signed(a.total)],
    [c.started, pct(a.started)],
    [c.captained, pct(a.captained)],
  ];
  return (
    <div className="grid gap-3">
      <NewsLine id={id} />
      <dl className="grid grid-cols-4 gap-1.5 text-center">
        {cells.map(([k, x, title]) => (
          <div key={k} className="rounded-2xl bg-line px-1 py-2.5" title={title}>
            <dt className="text-[0.6875rem] font-semibold leading-tight text-quiet">{k}</dt>
            <dd className="num mt-0.5 text-lg font-bold">{x}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="mb-1.5 text-sm font-semibold">{c.last}</p>
        {a.last.length ? (
          <ul className="grid grid-cols-3 gap-1.5 text-center">
            {a.last.map((g) => (
              <li key={g.gameweek} className="rounded-2xl border border-line bg-card px-2 py-2">
                <span className="block text-xs text-quiet">{c.gw} {g.gameweek}</span>
                <span className={`num text-lg font-bold ${g.points === null ? "text-quiet" : tone(g.points / 100)}`}>{g.points === null ? "–" : signed(g.points)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-quiet">{c.none}</p>
        )}
      </div>
    </div>
  );
}
