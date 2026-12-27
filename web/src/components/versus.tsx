"use client";
/** Head-to-head and cup views of a mini-league, worked out by the service from the season's scores. */
import Link from "next/link";
import { copy } from "@/copy";
import { signed } from "@/game/squad";
import { useService } from "@/lib/service";
import { Wait } from "./ui";

interface Fixture { gameweek: number; home: string; away: string | null; homePoints: number | null; awayPoints: number | null }
interface Row { player: string; played: number; won: number; drawn: number; lost: number; points: number; scored: number }
interface Tie { gameweek: number; a: string | null; b: string | null; aPoints: number | null; bPoints: number | null; winner: string | null }
interface Versus {
  season: number; gameweeks: number[]; members: { player: string; name: string }[];
  h2h: { fixtures: Fixture[]; rows: Row[] }; cup: { rounds: Tie[][]; winner: string | null };
}

const c = copy.versus;
const pts = (n: number | null) => (n === null ? "–" : signed(n / 10));

export function Versus({ code, mode, me }: { code: string; mode: "h2h" | "cup"; me?: string }) {
  const got = useService<Versus>(`versus/${code}`, 120);
  if (!got.data) return <Wait on={got} rows={4} />;
  const v = got.data;
  const name = (p: string | null) => (p === null ? c.rest : (v.members.find((m) => m.player === p)?.name ?? `${p.slice(0, 4)}…`));
  const Who = ({ p, bold }: { p: string | null; bold?: boolean }) =>
    p ? <Link href={`/manager?id=${p}`} className={`truncate ${bold ? "font-bold" : ""} ${p === me ? "text-gain" : ""}`}>{name(p)}</Link> : <span className="text-quiet">{c.rest}</span>;
  if (v.members.length < 2) return <p className="card p-5 text-center text-quiet">{c.few}</p>;

  if (mode === "h2h") {
    const weeks = [...new Set(v.h2h.fixtures.map((f) => f.gameweek))];
    return (
      <div className="grid gap-4">
        <div className="card overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line text-xs text-quiet">
                <th className="px-4 py-2 font-semibold">{c.manager}</th>
                {[c.w, c.d, c.l].map((k) => <th key={k} className="px-2 py-2 text-right font-semibold">{k}</th>)}
                <th className="px-4 py-2 text-right font-semibold">{c.points}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {v.h2h.rows.map((r, i) => (
                <tr key={r.player} className={`h-12 ${r.player === me ? "bg-brand/18" : ""}`}>
                  <td className="max-w-[10rem] px-4"><span className="num mr-2 font-bold">{i + 1}</span><Who p={r.player} /></td>
                  <td className="num px-2 text-right">{r.won}</td>
                  <td className="num px-2 text-right">{r.drawn}</td>
                  <td className="num px-2 text-right">{r.lost}</td>
                  <td className="num px-4 text-right text-lg font-bold">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {weeks.map((g) => (
          <div key={g}>
            <p className="label mb-2">{copy.stats.gw} {g}</p>
            <ul className="card divide-y divide-line">
              {v.h2h.fixtures.filter((f) => f.gameweek === g).map((f) => (
                <li key={f.home} className="grid min-h-12 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 text-sm">
                  <Who p={f.home} bold={f.homePoints !== null && f.awayPoints !== null && f.homePoints > f.awayPoints} />
                  <span className="num whitespace-nowrap text-center font-bold">{f.away ? `${pts(f.homePoints)} – ${pts(f.awayPoints)}` : c.bye}</span>
                  <span className="text-right"><Who p={f.away} bold={f.homePoints !== null && f.awayPoints !== null && f.awayPoints > f.homePoints} /></span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="text-sm text-quiet">{c.h2hNote}</p>
      </div>
    );
  }

  const total = v.cup.rounds.length;
  const label = (i: number) => (i === total - 1 && v.cup.rounds[i].length === 1 ? c.final : i === total - 2 && v.cup.rounds[i].length === 2 ? c.semi : c.round(i + 1));
  return (
    <div className="grid gap-4">
      {v.cup.winner && <p className="rounded-2xl bg-brand px-4 py-3 font-semibold text-ink">{c.won(name(v.cup.winner))}</p>}
      {v.cup.rounds.map((ties, i) => (
        <div key={i}>
          <p className="label mb-2">{label(i)}{ties[0]?.gameweek >= 0 ? ` · ${copy.stats.gw} ${ties[0].gameweek}` : ""}</p>
          <ul className="card divide-y divide-line">
            {ties.map((t, j) => (
              <li key={j} className="grid min-h-12 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 text-sm">
                <Who p={t.a} bold={!!t.winner && t.winner === t.a} />
                <span className="num whitespace-nowrap text-center font-bold">{t.a && t.b ? `${pts(t.aPoints)} – ${pts(t.bPoints)}` : c.bye}</span>
                <span className="text-right"><Who p={t.b} bold={!!t.winner && t.winner === t.b} /></span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-sm text-quiet">{c.cupNote}</p>
    </div>
  );
}
