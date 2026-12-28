"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import mainnet from "@/config/mainnet.json";
import { copy } from "@/copy";
import { ASSETS } from "@/game/assets";
import { useApp } from "@/lib/app";
import { poolSize } from "@/lib/chain";
import { useService } from "@/lib/service";
import { day, dollars, percent, price, short } from "@/lib/words";
import { Shirt } from "./shirt";
import { Ground } from "./pitch";
import { AssetFacts } from "./asset-facts";
import { Icon } from "./icons";
import { Part, Title } from "./ui";
import { useStats } from "@/lib/stats";
import { useWatchlist } from "@/lib/watch";
import { signed } from "@/game/squad";
import { tone } from "@/lib/words";

function Chart({ points }: { points: { at: number; price: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const c = copy.asset;
  if (points.length < 3) return <p className="card p-6 text-center text-quiet">{c.noChart}</p>;
  const all = points.map((p) => p.price);
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  // A steady asset should look steady, so the chart never zooms in past half a percent.
  const span = Math.max(hi - lo, hi * 0.005);
  const mid = (hi + lo) / 2;
  const [t0, t1] = [points[0].at, points.at(-1)!.at];
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * 100;
  const y = (p: number) => 50 - ((p - mid) / span) * 84;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(2)} ${y(p.price).toFixed(2)}`).join("");
  const shown = at === null ? points.at(-1)! : points[at];
  return (
    <figure className="card p-4">
      <figcaption className="mb-3 flex items-baseline justify-between">
        <span className="num text-xl font-bold">{price(shown.price)}</span>
        <span className="text-sm text-quiet">{day(shown.at)}</span>
      </figcaption>
      <div
        className="relative h-40 touch-pan-y"
        onPointerLeave={() => setAt(null)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const t = t0 + ((e.clientX - box.left) / box.width) * (t1 - t0);
          setAt(points.reduce((best, p, i) => (Math.abs(p.at - t) < Math.abs(points[best].at - t) ? i : best), 0));
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible" role="img" aria-label={`${copy.asset.chart}: ${price(lo)} – ${price(hi)}`}>
          <path d={`${line}V100H0Z`} fill="#44cf6c" opacity=".16" />
          <path d={line} fill="none" stroke="#2fa957" strokeWidth="2.200" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <span className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-brand" style={{ left: `${x(shown.at)}%`, top: `${y(shown.price)}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-quiet">
        <span>{day(t0)}</span>
        <span>{day(t1)}</span>
      </div>
    </figure>
  );
}

export function AssetPage({ code }: { code: string }) {
  const { state } = useApp();
  const a = ASSETS.find((x) => x.code.toLowerCase() === code)!;
  const history = useService<{ at: number; prices: number[] }[]>("history", 300);
  const stats = useStats();
  const watch = useWatchlist();
  const c = copy.asset;
  const [pool, setPool] = useState<number | null>(null);
  const known = !!state.data?.live;
  useEffect(() => {
    if (!known) return;
    let on = true;
    poolSize(a.id, state.data!.live!.prices).then((n) => on && setPool(n)).catch(() => null);
    return () => {
      on = false;
    };
    // One look is enough: pools don't change much while a page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id, known]);
  const [live, open] = [state.data?.live?.prices[a.id], state.data?.open?.prices[a.id]];
  const move = live && open ? live / open - 1 : 0;
  const issuer = mainnet.assets[a.id].issuer;
  const facts: [string, React.ReactNode][] = [
    [c.position, a.position],
    [c.what, a.what],
    [c.issuer, a.issuer],
    [c.freeze, a.freeze],
    [c.pool, a.id === 0 ? c.base : pool === null ? "…" : dollars(pool, 0)],
  ];
  return (
    <>
      <Title back="/matchday">{a.name}</Title>
      <div className="pitch flex items-center gap-5 rounded-[28px] p-6 text-chalk shadow-lift">
        <Ground faint />
        <Shirt id={a.id} size={118} />
        <div>
          <p className="num text-xl font-bold text-chalk/85">{a.code}</p>
          <p className="num text-[2.750rem] font-extrabold leading-none">{live ? price(live) : "…"}</p>
          <p className={`num mt-1 text-lg font-bold ${move < 0 ? "text-[#ff9b84]" : "text-[#7be79b]"}`}>{percent(move)}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Link href={`/squad?put=${a.id}`} className="btn btn-main min-h-14">{c.put}</Link>
        <button type="button" aria-pressed={watch.watching(a.id)} onClick={() => watch.toggle(a.id)} className={`btn min-h-14 ${watch.watching(a.id) ? "text-gold" : ""}`}>
          <Icon name="star" size={18} />
          {watch.watching(a.id) ? c.watching : c.watch}
        </button>
      </div>
      <div className="mt-5">
        <AssetFacts id={a.id} />
      </div>
      <Part title={c.chart}>
        <Chart points={(history.data ?? []).map((h) => ({ at: h.at, price: h.prices[a.id] })).filter((p) => p.price > 0)} />
      </Part>
      {!!stats.data?.points.length && (
        <Part title={c.weeks}>
          <div className="card overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line text-xs text-quiet">
                  <th className="px-4 py-2 font-semibold">{copy.stats.gw}</th>
                  <th className="px-2 py-2 text-right font-semibold">{c.weekMove}</th>
                  <th className="px-2 py-2 text-right font-semibold">{copy.stats.started}</th>
                  <th className="px-2 py-2 text-right font-semibold">{copy.stats.captained}</th>
                  <th className="px-4 py-2 text-right font-semibold">{copy.result.points}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...stats.data.points].reverse().map((g) => {
                  const p = stats.data!.pulse.find((x) => x.gameweek === g.gameweek);
                  const n = g.points[a.id];
                  const of = (k: "started" | "captained") => (p?.managers ? `${Math.round((p[k][a.id] / p.managers) * 100)}%` : "–");
                  return (
                    <tr key={g.gameweek} className="num h-12">
                      <td className="px-4 font-semibold">{g.gameweek}</td>
                      <td className={`px-2 text-right ${n === null ? "text-quiet" : tone(n / 100)}`}>{n === null ? "–" : percent(n / 100)}</td>
                      <td className="px-2 text-right">{of("started")}</td>
                      <td className="px-2 text-right">{of("captained")}</td>
                      <td className={`px-4 text-right font-bold ${n === null ? "text-quiet" : tone(n / 100)}`}>{n === null ? "–" : signed(n)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Part>
      )}
      <dl className="card mt-5 divide-y divide-line px-4">
        {facts.map(([k, x]) => (
          <div key={k} className="flex min-h-13 items-center justify-between gap-4 py-2">
            <dt className="text-quiet">{k}</dt>
            <dd className="text-right font-semibold">{x}</dd>
          </div>
        ))}
        {issuer?.startsWith("G") && (
          <div className="flex min-h-13 items-center justify-between gap-4 py-2">
            <dt className="text-quiet">{c.account}</dt>
            <dd>
              <a className="num font-semibold underline underline-offset-4" href={`${mainnet.explorer}/account/${issuer}`} target="_blank" rel="noreferrer">{short(issuer)}</a>
            </dd>
          </div>
        )}
      </dl>
    </>
  );
}
