"use client";
/** FPL's Status page: what everybody did in a gameweek, from squads already opened. */
import Link from "next/link";
import { useState } from "react";
import { copy } from "@/copy";
import { ASSETS } from "@/game/assets";
import { CHIPS, signed } from "@/game/squad";
import { assetOfTheWeek, dreamTeam, useStats, type Pulse } from "@/lib/stats";
import { tone } from "@/lib/words";
import { Icon } from "./icons";
import { Pitch, Points } from "./pitch";
import { Logo } from "./shirt";
import { Empty, Part, Title, Wait } from "./ui";

const c = copy.status;

function Top({ title, counts, of }: { title: string; counts: number[]; of: number }) {
  const ranked = counts.map((n, a) => [a, n] as const).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]).slice(0, 3);
  return (
    <div className="card p-4">
      <h3 className="label mb-2">{title}</h3>
      {ranked.length ? (
        <ol className="grid gap-2">
          {ranked.map(([a, n]) => (
            <li key={a}>
              <Link href={`/asset/${ASSETS[a].code.toLowerCase()}`} className="flex min-h-11 items-center gap-2.5">
                <Logo id={a} size={28} />
                <span className="num flex-1 text-lg font-bold">{ASSETS[a].code}</span>
                <span className="num font-semibold">{n}</span>
                {of > 0 && <span className="num w-11 text-right text-sm text-quiet">{Math.round((n / of) * 100)}%</span>}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-quiet">{c.nobody}</p>
      )}
    </div>
  );
}

export function Status() {
  const stats = useStats();
  const [pick, setPick] = useState<number | null>(null);
  if (!stats.data) return <><Title>{c.title}</Title><Wait on={stats} rows={6} /></>;
  const weeks = stats.data.pulse;
  if (!weeks.length) return <><Title>{c.title}</Title><Empty text={c.empty} go={copy.tabs.squad} href="/squad" /></>;
  const i = pick ?? weeks.length - 1;
  const p: Pulse = weeks[i];
  const done = stats.data.points.find((x) => x.gameweek === p.gameweek);
  const star = done ? assetOfTheWeek(done.points) : null;
  const dream = done ? dreamTeam(done.points) : null;
  const totals: [string, React.ReactNode][] = [
    [c.managers, p.managers],
    [c.transfers, p.transfers],
    [c.average, p.average === null ? "–" : signed(p.average / 10)],
    [c.highest, p.highest ? <Link key="h" href={`/manager?id=${p.highest.player}`} className="underline underline-offset-4">{signed(p.highest.points / 10)}</Link> : "–"],
  ];
  return (
    <>
      <Title>{c.title}</Title>
      <div className="mb-5 flex items-center justify-between gap-2">
        <button type="button" aria-label={c.earlier} disabled={i === 0} onClick={() => setPick(i - 1)} className="grid size-11 place-items-center rounded-full bg-card shadow-lift disabled:opacity-40">
          <Icon name="back" />
        </button>
        <p className="num text-2xl font-bold">{copy.stats.gw} {p.gameweek}</p>
        <button type="button" aria-label={c.later} disabled={i === weeks.length - 1} onClick={() => setPick(i + 1)} className="grid size-11 place-items-center rounded-full bg-card shadow-lift disabled:opacity-40">
          <Icon name="go" />
        </button>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {totals.map(([k, x]) => (
          <div key={k} className="rounded-2xl bg-line px-3 py-3 text-center">
            <dt className="label">{k}</dt>
            <dd className="num text-2xl font-bold">{x}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-quiet">{c.note}</p>

      {star !== null && done && (
        <Part title={c.star}>
          <Link href={`/asset/${ASSETS[star].code.toLowerCase()}`} className="pitch flex items-center gap-4 rounded-[24px] p-4 text-chalk shadow-lift">
            <Logo id={star} size={52} />
            <span className="flex-1">
              <span className="num block text-2xl font-bold">{ASSETS[star].code}</span>
              <span className="text-sm text-chalk/85">{ASSETS[star].name}</span>
            </span>
            <span className="num text-3xl font-extrabold">{signed(done.points[star]!)}</span>
          </Link>
        </Part>
      )}

      <Part title={c.chips}>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[1, 2, 3, 4].map((chip) => (
            <li key={chip} className="rounded-2xl bg-line px-3 py-3 text-center">
              <span className="label block">{CHIPS[chip]}</span>
              <span className="num text-2xl font-bold">{p.chips[chip]}</span>
            </li>
          ))}
        </ul>
      </Part>

      <Part title={c.who}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Top title={c.bought} counts={p.bought} of={0} />
          <Top title={c.sold} counts={p.sold} of={0} />
          <Top title={c.captained} counts={p.captained} of={p.managers} />
          <Top title={c.started} counts={p.started} of={p.managers} />
        </div>
      </Part>

      {dream && done && (
        <Part title={c.dream} action={<span className={`num font-bold ${tone(dream.points / 100)}`}>{signed(dream.points)}</span>}>
          <div className="overflow-hidden rounded-[30px] shadow-lift">
            <Pitch squad={dream.squad} className="min-h-[24rem]" under={(a) => <Points n={(done.points[a] ?? 0) * (a === dream.squad.captain ? 2 : 1)} />} />
          </div>
          <p className="mt-3 text-sm text-quiet">{c.dreamNote}</p>
        </Part>
      )}
    </>
  );
}
