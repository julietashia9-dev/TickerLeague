"use client";
import Link from "next/link";
import { copy, DIVISIONS } from "@/copy";
import { useApp } from "@/lib/app";
import { useService } from "@/lib/service";
import { DivisionBar, SEATS } from "./division-bar";
import { Icon } from "./icons";
import type { Seats } from "./table-screen";
import { Part, Title } from "./ui";

export function Divisions() {
  const { state, me } = useApp();
  const seats = useService<Seats>(state.data ? `divisions/${state.data.season}` : null, 60);
  const c = copy.divisions;
  return (
    <>
      <Title back="/matchday">{c.title}</Title>
      <p className="-mt-2 mb-6 text-quiet">{c.lead}</p>
      <ol className="space-y-8 pt-3 sm:space-y-11">
        {DIVISIONS.map((name, d) => {
          const leagues = seats.data?.leagues.filter((l) => l.division === d) ?? [];
          const taken = leagues.reduce((n, l) => n + l.managers, 0);
          const [real, here] = [d < 2, me.data?.division === d];
          return (
            <li key={name}>
              <DivisionBar division={d} as="h2" note={here ? c.you : undefined} />
              <div className="flex items-center gap-3 pt-2.5 text-sm text-quiet">
                {SEATS[d] > 0 && (
                  <span className="h-1.5 flex-1 bg-line"><span className={`block h-full ${real ? "bg-gold" : "bg-brand"}`} style={{ width: `${Math.min(100, (taken / SEATS[d]) * 100)}%` }} /></span>
                )}
                <span>{taken} {c.filled}</span>
                {!leagues.length && d < 4 && <span className="font-medium text-text">{c.soon}</span>}
              </div>
              {leagues.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {leagues.map((l) => (
                    <Link key={l.number} href={`/table?l=${seats.data!.season}/${d}/${l.number}`} className="num inline-flex min-h-11 items-center rounded-full bg-line px-4 font-bold">
                      {copy.table.league} {l.number + 1}
                    </Link>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Part title={c.moves}>
        {seats.data?.moves.length ? (
          <ul className="card divide-y divide-line px-4">
            {seats.data.moves.map((m) => (
              <li key={`${m.season}${m.player}`}>
                <Link href={`/manager?id=${m.player}`} className="flex min-h-13 items-center gap-3">
                  <Icon name={m.up ? "up" : "down"} className={m.up ? "text-gain" : "text-loss"} size={18} />
                  <span className="flex-1 font-medium">{m.name}</span>
                  <span className="text-sm text-quiet">{DIVISIONS[m.division]}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-quiet">{c.noMoves}</p>
        )}
      </Part>
    </>
  );
}
