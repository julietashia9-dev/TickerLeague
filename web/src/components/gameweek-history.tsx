"use client";
/** FPL's Gameweek History and Transfer History, for any manager. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { copy } from "@/copy";
import { ASSETS } from "@/game/assets";
import { CHIPS, signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { explorer } from "@/lib/chain";
import { useService } from "@/lib/service";
import { ordinal, tone } from "@/lib/words";
import { Icon } from "./icons";
import { Logo } from "./shirt";
import { Bones, Empty, Part, Title, Wait } from "./ui";

interface Week {
  gameweek: number; season: number; week: number; points: number | null; tx: string | null;
  rank: number | null; of: number; place: number | null; managers: number | null;
  transfers: number; cost: number; chip: number; in: number[]; out: number[]; bench: number;
}

const c = copy.gwHistory;

export function GameweekHistory() {
  return (
    <Suspense fallback={<Bones rows={6} />}>
      <Loader />
    </Suspense>
  );
}

function Loader() {
  const { session } = useApp();
  const id = useSearchParams().get("id") ?? session?.address ?? null;
  const got = useService<{ rows: Week[] }>(id ? `gameweeks/${id}` : null, 120);
  const back = useSearchParams().get("id") ? `/manager?id=${id}` : "/me";
  if (session === null && !id) return <><Title back="/me">{c.title}</Title><Empty text={copy.me.signedOut} go={copy.me.signIn} href="/signin" /></>;
  if (!got.data) return <><Title back={back}>{c.title}</Title><Wait on={got} rows={6} /></>;
  const rows = got.data.rows;
  if (!rows.length) return <><Title back={back}>{c.title}</Title><Empty text={c.empty} go={copy.tabs.squad} href="/squad" /></>;
  const seasons = [...new Set(rows.map((r) => r.season))].sort((a, b) => b - a);
  const chips = rows.filter((r) => r.chip > 0);
  const moves = rows.filter((r) => r.in.length || r.out.length).reverse();
  return (
    <>
      <Title back={back}>{c.title}</Title>
      {seasons.map((season) => {
        const these = rows.filter((r) => r.season === season);
        const total = these.reduce((a, r) => a + (r.points ?? 0), 0);
        return (
          <Part key={season} title={season === 0 ? copy.matchday.preseason : `${copy.me.season} ${season}`} action={<span className="num font-bold">{signed(total / 10)}</span>}>
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left">
                <thead>
                  <tr className="border-b border-line text-xs text-quiet">
                    <th className="px-4 py-2 font-semibold">{copy.stats.gw}</th>
                    <th className="px-2 py-2 text-right font-semibold">{c.points}</th>
                    <th className="px-2 py-2 text-right font-semibold">{c.rank}</th>
                    <th className="px-2 py-2 text-right font-semibold">{c.place}</th>
                    <th className="px-2 py-2 text-right font-semibold">{c.transfers}</th>
                    <th className="px-2 py-2 text-right font-semibold">{c.cost}</th>
                    <th className="px-4 py-2 text-right font-semibold">{c.bench}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...these].reverse().map((r) => (
                    <tr key={r.gameweek} className="num h-12">
                      <td className="px-4 font-semibold">
                        {r.gameweek}
                        {r.chip > 0 && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 font-sans text-xs text-ink">{CHIPS[r.chip]}</span>}
                      </td>
                      <td className={`px-2 text-right font-bold ${r.points === null ? "text-quiet" : tone(r.points / 1000)}`}>
                        {r.points === null ? "–" : r.tx ? <a href={explorer("tx", r.tx)} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4">{signed(r.points / 10)}</a> : signed(r.points / 10)}
                      </td>
                      <td className="px-2 text-right">{r.rank === null ? "–" : `${r.rank} / ${r.of}`}</td>
                      <td className="px-2 text-right">{r.place === null ? "–" : ordinal(r.place)}</td>
                      <td className="px-2 text-right">{r.transfers}</td>
                      <td className={`px-2 text-right ${r.cost ? "text-loss" : "text-quiet"}`}>{r.cost ? `−${r.cost}` : "0"}</td>
                      <td className="px-4 text-right text-quiet">{signed(r.bench / 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Part>
        );
      })}

      <Part title={c.chips}>
        {chips.length ? (
          <ul className="card divide-y divide-line px-4">
            {chips.map((r) => (
              <li key={r.gameweek} className="flex min-h-13 items-center justify-between font-medium">
                {CHIPS[r.chip]}
                <span className="num text-quiet">{copy.stats.gw} {r.gameweek}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-quiet">{c.noChips}</p>
        )}
      </Part>

      <Part title={c.moves}>
        {moves.length ? (
          <ul className="card divide-y divide-line px-4">
            {moves.map((r) => (
              <li key={r.gameweek} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="num w-14 font-semibold text-quiet">{copy.stats.gw} {r.gameweek}</span>
                <span className="flex flex-1 flex-wrap items-center gap-2">
                  {r.out.map((a, i) => (
                    <span key={a} className="flex items-center gap-1.5">
                      <Logo id={a} size={22} />
                      <span className="num font-bold">{ASSETS[a].code}</span>
                      <Icon name="go" size={14} className="text-quiet" />
                      {r.in[i] !== undefined && (
                        <Link href={`/asset/${ASSETS[r.in[i]].code.toLowerCase()}`} className="flex items-center gap-1.5">
                          <Logo id={r.in[i]} size={22} />
                          <span className="num font-bold">{ASSETS[r.in[i]].code}</span>
                        </Link>
                      )}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-quiet">{c.noMoves}</p>
        )}
      </Part>
      <p className="mt-4 text-sm text-quiet">{c.note}</p>
    </>
  );
}
