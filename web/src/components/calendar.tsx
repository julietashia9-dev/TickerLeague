"use client";
/** FPL's fixture list, for a game without opponents: every deadline, break week and season end ahead. */
import { copy } from "@/copy";
import { league, useApp } from "@/lib/app";
import { deadline, weekOf } from "@/game/clock";
import { day, zone } from "@/lib/words";
import { Title, Wait } from "./ui";

const c = copy.calendar;
const AHEAD = 10;

export function Calendar() {
  const { state } = useApp();
  if (!state.data) return <><Title>{c.title}</Title><Wait on={state} rows={8} /></>;
  const s = state.data;
  const clock = league.clock;
  const weeks = Array.from({ length: AHEAD }, (_, i) => s.gameweek + 1 + i).map((g) => ({ g, at: deadline(clock, g), ...weekOf(clock, g) }));
  return (
    <>
      <Title>{c.title}</Title>
      <p className="-mt-2 mb-5 text-sm text-quiet">{c.lead(zone() ?? "")}</p>
      <ol className="card divide-y divide-line">
        {weeks.map((w, i) => {
          const ends = w.playing && weekOf(clock, w.g + 1).playing === false;
          const what = w.season === 0 ? copy.matchday.preseason : w.playing ? c.week(w.season, w.week + 1) : c.rest(w.season);
          return (
            <li key={w.g} className={`flex min-h-15 items-center gap-4 px-4 py-2 ${i === 0 ? "bg-brand/18" : ""}`}>
              <span className="num w-12 text-2xl font-bold">{w.g}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{what}</span>
                <span className="text-sm text-quiet">{c.locks} {day(w.at)}</span>
              </span>
              {i === 0 && <span className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-ink">{c.next}</span>}
              {ends && <span className="rounded-full bg-line px-3 py-1 text-xs font-semibold">{c.last}</span>}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-sm text-quiet">{c.note}</p>
    </>
  );
}
