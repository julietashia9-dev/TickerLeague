"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { copy, DIVISIONS } from "@/copy";
import { useApp } from "@/lib/app";
import { liveTable } from "@/lib/live";
import { useService, type League } from "@/lib/service";
import { DivisionBar } from "./division-bar";
import { LateNotice } from "./matchday";
import { LeagueTable, useMyLeague } from "./table";
import { Bones, Empty, Title, Wait } from "./ui";

export interface Seats {
  season: number;
  leagues: { division: number; number: number; scored: number; finished: number; managers: number }[];
  moves: { season: number; division: number; up: number; player: string; name: string }[];
}

export function TableScreen() {
  return (
    <Suspense fallback={<Bones rows={10} />}>
      <Body />
    </Suspense>
  );
}
function Body() {
  const { state, me } = useApp();
  const router = useRouter();
  const asked = useSearchParams().get("l");
  const home = useMyLeague();
  const other = useService<League>(asked ? `table/${asked}` : null, 60);
  const shown = asked ? other : home.league;
  const seats = useService<Seats>(state.data ? `divisions/${state.data.season}` : null);
  const c = copy.table;
  const t = shown.data;
  const key = t && `${t.season}/${t.division}/${t.number}`;
  return (
    <>
      <Title>{c.title}</Title>
      <LateNotice />
      {t && <div className="mb-3 pt-4 sm:pt-6"><DivisionBar division={t.division} href="/divisions" note={`${c.league} ${t.number + 1}`} /></div>}
      {seats.data && seats.data.leagues.length > 0 && t && (
        <label className="mb-4 block">
          <span className="sr-only">{c.switch}</span>
          <select className="field font-semibold" value={key ?? ""} onChange={(e) => router.replace(`/table?l=${e.target.value}`)}>
            {!seats.data.leagues.some((l) => `${seats.data!.season}/${l.division}/${l.number}` === key) && <option value={key ?? ""}>{DIVISIONS[t.division]}</option>}
            {seats.data.leagues.map((l) => (
              <option key={`${l.division}/${l.number}`} value={`${seats.data!.season}/${l.division}/${l.number}`}>
                {DIVISIONS[l.division]}, {c.league} {l.number + 1}
              </option>
            ))}
          </select>
        </label>
      )}
      {t === undefined ? (
        <Wait on={shown} rows={12} />
      ) : t === null ? (
        <Empty text={c.empty} go={c.emptyGo} href="/divisions" icon="table" />
      ) : (
        <>
          <LeagueTable rows={liveTable(state.data, t)} league={t} me={me.data?.player} />
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-quiet">
            {t.division > 0 && (
              <li className="flex items-center gap-2">
                <span className="h-4 w-1 rounded bg-brand" />
                {c.up}
              </li>
            )}
            {t.division < 4 && (
              <li className="flex items-center gap-2">
                <span className="h-4 w-1 rounded bg-flare" />
                {c.down}
              </li>
            )}
            {!t.finished && <li>{t.season === 0 ? copy.matchday.counts : c.liveNote}</li>}
          </ul>
        </>
      )}
    </>
  );
}
