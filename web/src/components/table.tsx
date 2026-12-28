"use client";
import Link from "next/link";
import { copy, DIVISIONS } from "@/copy";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { liveTable, type LiveRow } from "@/lib/live";
import { useService, type League } from "@/lib/service";
import { percent, tone } from "@/lib/words";
import { Icon } from "./icons";
import { Empty, Wait } from "./ui";

/** The league the player is in, or the first league going while they're not in one. */
export function useMyLeague() {
  const { me, state } = useApp();
  const mine = me.data?.entries[0];
  const season = state.data?.season ?? 0;
  const path = mine ? `table/${mine.season}/${mine.division}/${mine.number}` : state.data ? `table/${season}/4/0` : null;
  return { mine, league: useService<League>(path, 60) };
}

export const HouseTag = () => (
  <span role="img" aria-label={copy.table.house} title={copy.table.house} className="grid size-6 shrink-0 place-items-center rounded-full bg-line text-quiet">
    <Icon name="bot" size={15} />
  </span>
);

export function zoneOf(place: number, division: number, size: number): "up" | "down" | null {
  if (division > 0 && place <= 3) return "up";
  // Empty seats are the bottom places, so a short league sends fewer down.
  if (division < 4 && place > 14 && size > 14) return "down";
  return null;
}

export function LeagueTable({ rows, league, me }: { rows: LiveRow[]; league: League; me?: string }) {
  return (
    <div className="card overflow-hidden">
      <div className="label grid grid-cols-[2.25rem_minmax(0,1fr)_3.5rem_4rem] items-center gap-2 border-b border-line px-3 py-3 sm:grid-cols-[2.25rem_minmax(0,1fr)_2.5rem_3.5rem_4.5rem]">
        <span />
        <span />
        <span className="hidden text-right sm:block">{copy.table.played}</span>
        <span className="text-right">{copy.table.points}</span>
        <span className="text-right">{copy.table.ret}</span>
      </div>
      <ol>
        {rows.map((r) => {
          const zone = zoneOf(r.place, league.division, rows.length);
          const mine = r.player === me;
          return (
            <li key={r.player} className={`relative border-b border-line last:border-0 ${mine ? "bg-brand/18" : ""}`}>
              {zone && <span className={`absolute inset-y-1.5 left-0 w-1 rounded-r ${zone === "up" ? "bg-brand" : "bg-flare"}`} />}
              <Link
                href={`/manager?id=${r.player}`}
                className="grid min-h-13 grid-cols-[2.25rem_minmax(0,1fr)_3.5rem_4rem] items-center gap-2 px-3 sm:grid-cols-[2.25rem_minmax(0,1fr)_2.5rem_3.5rem_4.5rem]"
              >
                <span className="num flex items-center gap-0.5 text-lg font-bold">
                  {r.place}
                  {r.move !== 0 && <Icon name={r.move > 0 ? "up" : "down"} size={13} className={r.move > 0 ? "text-gain" : "text-loss"} />}
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className={`truncate ${mine ? "font-bold" : "font-medium"}`}>{r.name ?? "…"}</span>
                  {!!r.house && <HouseTag />}
                </span>
                <span className="num hidden text-right text-quiet sm:block">{r.weeks}</span>
                <span className="num text-right text-lg font-bold">{signed(r.total)}</span>
                <span className={`num text-right text-[0.9375rem] font-semibold ${tone(r.ret)}`}>{percent(r.ret)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The live panel beside the screen on a computer. */
export function MiniTable() {
  const { state, me } = useApp();
  const { league } = useMyLeague();
  if (!league.data) return league.data === undefined ? <Wait on={league} rows={4} /> : <Empty text={copy.table.empty} icon="table" />;
  const rows = liveTable(state.data, league.data);
  return (
    <div className="card overflow-hidden">
      <Link href="/table" className="flex items-center justify-between px-5 pb-2 pt-4">
        <span className="num text-lg font-bold">{DIVISIONS[league.data.division]}</span>
        <Icon name="go" size={16} className="text-quiet" />
      </Link>
      <ol className="pb-2">
        {rows.slice(0, 12).map((r) => (
          <li key={r.player} className={`flex items-center gap-3 px-5 py-2 text-sm ${r.player === me.data?.player ? "bg-brand/18 font-bold" : ""}`}>
            <span className="num w-5 text-quiet">{r.place}</span>
            <span className="flex-1 truncate">{r.name}</span>
            <span className="num font-bold">{signed(r.total)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
