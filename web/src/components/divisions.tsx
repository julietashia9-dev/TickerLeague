"use client";
import Link from "next/link";
import { copy, DIVISIONS, REAL } from "@/copy";
import { useApp } from "@/lib/app";
import { useService } from "@/lib/service";
import { Icon } from "./icons";
import type { Seats } from "./table-screen";
import { Part, Title } from "./ui";

const SEATS = [20, 40, 80, 160, 0];

export function Divisions() {
  const { state, me } = useApp();
  const seats = useService<Seats>(state.data ? `divisions/${state.data.season}` : null, 60);
  const c = copy.divisions;
  return (
    <>
      <Title back="/matchday">{c.title}</Title>
      <p className="-mt-2 mb-6 text-quiet">{c.lead}</p>
      <ol className="space-y-3">
        {DIVISIONS.map((name, d) => {
          const leagues = seats.data?.leagues.filter((l) => l.division === d) ?? [];
          const taken = leagues.reduce((n, l) => n + l.managers, 0);
          const [real, here] = [d < 2, me.data?.division === d];
          return (
            <li key={name} className={`rounded-[24px] border-2 p-5 ${real ? "border-gold bg-gold/12" : "border-dashed border-quiet/35 bg-card"}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-[1.750rem] font-bold leading-none">{name}</h2>
                {real && <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-bold text-ink">{REAL}</span>}
                {here && <span className="rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-ink">{c.you}</span>}
              </div>
              <p className="mt-2 text-sm text-quiet">
                {SEATS[d] ? `${SEATS[d]} ${c.seats}, ${taken} ${c.filled}` : `${c.open}, ${taken} ${c.filled}`}
              </p>
              {SEATS[d] > 0 && (
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full ${real ? "bg-gold" : "bg-brand"}`} style={{ width: `${Math.min(100, (taken / SEATS[d]) * 100)}%` }} />
                </div>
              )}
              {leagues.length ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {leagues.map((l) => (
                    <Link key={l.number} href={`/table?l=${seats.data!.season}/${d}/${l.number}`} className="num inline-flex min-h-11 items-center rounded-full bg-line px-4 font-bold">
                      {copy.table.league} {l.number + 1}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm font-medium">{d < 4 ? c.soon : null}</p>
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
