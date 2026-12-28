"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import league from "@/config/testnet.json";
import { copy, DIVISIONS } from "@/copy";
import { climb, fresh, HOUSE, HOUSE_SQUADS, nextSeason, outcome, playWeek, scoreWeek, standings, WEEKS, YOU, type Run } from "@/game/replay";
import { check, Chip, lineUp, RULES, signed, transfersFrom, type Squad } from "@/game/squad";
import { useApp } from "@/lib/app";
import { read, squadVal, v } from "@/lib/chain";
import { ordinal, percent, tone } from "@/lib/words";
import { Editor, START } from "./editor";
import { Icon } from "./icons";
import { Offer } from "./offer";
import { Pitch, Points } from "./pitch";
import { HouseTag } from "./table";
import { Bones, Sheet, Title, Working } from "./ui";

/** A saved run belongs to the prices and rules it was played with. */
const KEEP = `replay:${league.contracts.replay.slice(-8)}`;
interface OnChain {
  division: number; week: number; points: bigint; index: bigint; free: number; chips: number; squad: Squad[]; weekly: bigint[]; past: [number, number][];
}
const fromChain = (r: OnChain): Run => ({
  division: r.division, week: r.week, points: Number(r.points) / 10, index: Number(r.index) / 1e12, free: r.free, chips: r.chips,
  squad: r.squad[0] ?? null, weekly: r.weekly.map((p) => Number(p) / 10), past: r.past.map(([d, p]) => [d, p]),
});

export function Replay() {
  return (
    <Suspense fallback={<Bones tall />}>
      <Body />
    </Suspense>
  );
}

function Body() {
  const watch = useSearchParams().get("watch") === "1";
  const [watching, setWatching] = useState(watch);
  const c = copy.replay;
  return (
    <>
      <Title back="/">{c.title}</Title>
      <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-chalk">
        <Icon name="replay" size={16} className="text-brand" />
        {c.label}
      </p>
      {watching ? <Watch onStop={() => setWatching(false)} /> : <Play onWatch={() => setWatching(true)} />}
      <p className="mt-8 text-sm leading-relaxed text-quiet">
        {c.assumed} {c.cant}
      </p>
    </>
  );
}

function Ladder({ run }: { run: Run }) {
  return (
    <ol className="mb-5 grid grid-cols-5 gap-1.5" aria-label={copy.divisions.title}>
      {[4, 3, 2, 1, 0].map((d) => {
        const been = run.past.filter(([x]) => x === d).at(-1);
        return (
          <li key={d} className={`rounded-xl px-1 py-2 text-center transition-colors duration-300 ${run.division === d ? "bg-brand text-ink" : "bg-card text-quiet"}`}>
            <span className="num block truncate text-sm font-bold">{copy.replay.short[d]}</span>
            <span className="num block text-xs">{been ? ordinal(been[1]) : "–"}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Table({ run, name, watched }: { run: Run; name: string; watched?: number }) {
  // A watched house squad already has its own line.
  const rows = useMemo(() => standings(run).filter((r) => r.who !== watched), [run, watched]);
  return (
    <ol className="card mt-5 overflow-hidden">
      {rows.map((r, i) => (
        <li key={r.who} className={`relative flex min-h-12 items-center gap-3 border-b border-line px-4 last:border-0 ${r.who === YOU ? "bg-brand/18 font-bold" : ""}`}>
          {run.division > 0 && i < 3 && <span className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-brand" />}
          {run.division < 4 && i > 13 && <span className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-flare" />}
          <span className="num w-6 text-lg font-bold">{i + 1}</span>
          <span className="flex flex-1 items-center gap-2">
            {r.who === YOU ? name : HOUSE[r.who]}
            {r.who !== YOU && <HouseTag />}
          </span>
          <span className="num font-bold">{signed(r.points)}</span>
          <span className={`num w-16 text-right text-sm font-semibold ${tone(r.index - 1)}`}>{percent(r.index - 1)}</span>
        </li>
      ))}
    </ol>
  );
}

function Watch({ onStop }: { onStop: () => void }) {
  const line = useMemo(() => climb(), []);
  const [run, setRun] = useState<Run>(fresh);
  const done = run.past.length === 5;
  const squad = line[Math.min(run.past.length, 4)];
  const name = HOUSE[HOUSE_SQUADS.indexOf(squad)];
  useEffect(() => {
    if (done) return;
    const t = setTimeout(() => setRun((r) => (r.week === WEEKS ? nextSeason(r) : playWeek(r, squad))), run.week === WEEKS ? 1_600 : 900);
    return () => clearTimeout(t);
  }, [run, squad, done]);
  const c = copy.replay;
  const week = run.week ? scoreWeek(squad, run.division, run.week - 1) : null;
  return (
    <>
      <Ladder run={run} />
      <p className="mb-3 text-quiet">{c.watching}</p>
      <div className="flex items-baseline justify-between">
        <h2 className="text-3xl font-bold">{name}</h2>
        <p className="num text-xl font-bold">{c.weekly} {Math.max(1, run.week)}</p>
      </div>
      <Pitch key={run.past.length} squad={squad} className="mt-3 min-h-[25rem] rounded-[28px]" size={72} under={(_, i) => (week ? <Points n={week.each[i]} /> : `${squad.shares[i] * 10}%`)} />
      {done ? <p className="mt-5 text-center text-xl font-bold">{c.top}</p> : <Table run={run} name={name} watched={HOUSE_SQUADS.indexOf(squad)} />}
      <div className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 mt-4 grid grid-cols-[1fr_1.45fr] gap-2 lg:bottom-6">
        <button type="button" className="btn min-h-14" onClick={() => setRun(fresh())}>{c.again}</button>
        <button type="button" className="btn btn-main min-h-14" onClick={onStop}>{c.begin}</button>
      </div>
    </>
  );
}

function Play({ onWatch }: { onWatch: () => void }) {
  const { session, act, busy } = useApp();
  const [run, setRun] = useState<Run>(fresh);
  const [draft, setDraft] = useState<Squad>(START);
  const [last, setLast] = useState<{ squad: Squad; division: number; week: number; points: number } | null>(null);
  const [offer, setOffer] = useState(false);
  const c = copy.replay;
  const signedIn = session?.address;
  const load = (r: Run) => {
    setRun(r);
    if (r.squad) setDraft({ ...r.squad, chip: 0 });
  };
  useEffect(() => {
    let live = true;
    const kept = async () => {
      if (signedIn) {
        const r = await read<OnChain | undefined>("replay", "run", v.addr(signedIn)).catch(() => undefined);
        return r ? fromChain(r) : null;
      }
      return JSON.parse(localStorage.getItem(KEEP) ?? "null") as Run | null;
    };
    kept().then((r) => live && r && load(r));
    return () => {
      live = false;
    };
  }, [signedIn]);

  const over = run.week === WEEKS;
  const end = over ? outcome(run) : null;
  const rule = check(draft);
  const free = run.free + 1;
  const moves = run.week && run.squad ? transfersFrom(draft, run.squad) : 0;
  const waived = run.week === 0 || draft.chip === Chip.Wildcard || draft.chip === Chip.FreeHit;

  async function play(all: boolean) {
    const weeks = all ? WEEKS - run.week : 1;
    const squads = Array.from({ length: weeks }, (_, i) => ({ ...draft, chip: i ? 0 : draft.chip }));
    let next = squads.reduce(playWeek, run);
    if (session) {
      // The contract plays it too, and its answer is the one that's kept.
      const done = await act("replay", "replay", "play", [v.addr(session.address), v.vec(squads.map(squadVal))]);
      if (!done) return;
      next = fromChain(await read<OnChain>("replay", "run", v.addr(session.address)));
    } else localStorage.setItem(KEEP, JSON.stringify(next));
    setLast({ squad: squads.at(-1)!, division: run.division, week: next.week - 1, points: next.weekly.at(-1) ?? 0 });
    setRun(next);
    setDraft({ ...draft, chip: 0 });
    scrollTo({ top: 0, behavior: "smooth" });
  }
  function onward() {
    const next = nextSeason(run);
    if (!session) localStorage.setItem(KEEP, JSON.stringify(next));
    setLast(null);
    load(next);
    setOffer(false);
    scrollTo({ top: 0 });
  }

  const score = last && scoreWeek(last.squad, last.division, last.week);
  return (
    <>
      <Ladder run={run} />
      {!run.past.length && !run.week && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[38ch] text-quiet">{c.lead}</p>
          <button type="button" className="btn" onClick={onWatch}>{c.watch}</button>
        </div>
      )}
      {last && score && (
        <div className="rise mb-5 overflow-hidden rounded-[28px] shadow-lift">
          <div className="flex items-end justify-between bg-ink px-5 py-4 text-chalk">
            <p>
              <span className="block text-sm text-chalk/75">{c.weekly} {last.week + 1}</span>
              <span className="num text-6xl font-extrabold leading-[0.9]">{signed(last.points)}</span>
            </p>
            <p className={`num text-2xl font-bold ${score.ret < 0 ? "text-[#ff9b84]" : "text-brand"}`}>{percent(score.ret)}</p>
          </div>
          {over && <Pitch squad={{ ...last.squad, starters: lineUp(last.squad).asset.map((a) => a!) }} className="min-h-[24rem]" size={70} under={(_, i) => <Points n={score.each[i]} />} />}
        </div>
      )}
      {end ? (
        <>
          <div className={`rise card p-6 text-center ${end.next < run.division ? "ring-2 ring-brand" : ""}`}>
            <p className="num text-7xl font-extrabold leading-none">{ordinal(end.place)}</p>
            <p className="num mt-2 text-2xl font-bold">
              {run.division === 0 && end.place === 1 ? c.done : `${end.next < run.division ? c.up : end.next > run.division ? c.down : c.stay} ${DIVISIONS[end.next]}`}
            </p>
            <button type="button" className="btn btn-main mt-5 min-h-14 px-10" onClick={() => (run.division === 2 && end.next === 1 ? setOffer(true) : onward())}>{c.season}</button>
          </div>
          <Table run={run} name={c.you} />
        </>
      ) : (
        <>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-2xl font-bold">{DIVISIONS[run.division]}</h2>
            <p className="num text-lg font-bold">{c.weekly} {run.week + 1} {c.of} {WEEKS}</p>
          </div>
          <Editor
            draft={draft}
            onChange={setDraft}
            used={run.chips}
            division={run.division}
            free={waived ? <span className="text-base">{copy.squad.firstFree}</span> : Math.max(0, free - moves)}
            note={!waived && moves > free && <p className="mt-3 text-center text-sm font-semibold text-loss">{moves - free} {copy.squad.extra}: −{(moves - free) * 4}</p>}
          >
            <div className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 mt-4 grid grid-cols-[1fr_1.45fr] gap-2 lg:bottom-6">
              <button type="button" className="btn min-h-14 !whitespace-normal px-3 text-[0.9375rem] leading-tight" disabled={!!rule || !!busy} onClick={() => play(true)}>{c.all}</button>
              <button type="button" className="btn btn-main min-h-14 !whitespace-normal px-3 leading-tight" disabled={!!rule || !!busy} onClick={() => play(false)}>
                <Working on={busy === "replay"}>{c.next}</Working>
              </button>
            </div>
            {rule > 0 && <p className="mt-3 text-center text-sm text-quiet">{RULES[rule][0].toUpperCase() + RULES[rule].slice(1)}.</p>}
          </Editor>
          {run.week > 0 && <Table run={run} name={c.you} />}
        </>
      )}
      <Sheet open={offer} onClose={() => setOffer(false)} title={copy.offer.title}>
        <Offer
          replay
          place={end?.place ?? 1}
          onGo={onward}
          onStay={() => setOffer(false)}
        />
      </Sheet>
    </>
  );
}
