"use client";
import { useState } from "react";
import { copy } from "@/copy";
import { clubName, crestOf, leagueLogo, leagueOf, LEAGUES } from "@/config/clubs";
import { Icon } from "./icons";
import { Sheet } from "./ui";

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A club's crest on a white tile, so dark crests still show in dark mode. */
export function Crest({ id, size = 48, className = "" }: { id: number; size?: number; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-[28%] bg-white shadow-[0_1px_3px_#02140a26] ${className}`} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small static files, no resizing needed */}
      <img src={crestOf(id)} alt="" width={size * 0.72} height={size * 0.72} className="object-contain" style={{ width: size * 0.72, height: size * 0.72 }} />
    </span>
  );
}

export function LeagueLogo({ league, size = 56 }: { league: number; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-[28%] bg-white shadow-[0_1px_3px_#02140a26]" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small static files, no resizing needed */}
      <img src={leagueLogo(league)} alt="" className="object-contain" style={{ width: size * 0.7, height: size * 0.7 }} />
    </span>
  );
}

/** The five leagues, one big card each. */
export function LeagueList({ value, onPick }: { value: number | null; onPick: (league: number) => void }) {
  return (
    <ul className="grid gap-2.5">
      {LEAGUES.map((l, i) => (
        <li key={l.name}>
          <button
            type="button"
            onClick={() => onPick(i)}
            aria-pressed={value === i}
            className={`flex min-h-[4.75rem] w-full items-center gap-4 rounded-[22px] bg-card px-3.5 text-left shadow-lift transition-transform active:scale-[0.98] ${value === i ? "ring-2 ring-brand" : ""}`}
          >
            <LeagueLogo league={i} />
            <span className="flex-1">
              <span className="block text-lg font-bold leading-tight">{l.name}</span>
              <span className="text-sm text-quiet">{copy.name.clubs(l.clubs.length)}</span>
            </span>
            <Icon name="go" size={20} className="text-quiet" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One league's clubs as a grid of crests, with a search box. */
export function ClubGrid({ league, value, onPick }: { league: number; value: number; onPick: (club: number) => void }) {
  const [find, setFind] = useState("");
  const clubs = LEAGUES[league].clubs.filter((id) => plain(clubName(id) ?? "").includes(plain(find)));
  return (
    <div>
      <label className="relative block">
        <span className="sr-only">{copy.name.find}</span>
        <Icon name="find" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-quiet" />
        <input className="field !pl-11" value={find} onChange={(e) => setFind(e.target.value)} placeholder={copy.name.find} autoComplete="off" spellCheck={false} />
      </label>
      <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {clubs.map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onPick(id)}
              aria-pressed={value === id}
              className={`flex h-full min-h-[7.25rem] w-full flex-col items-center gap-2 rounded-[20px] px-1.5 pb-2.5 pt-3 text-center transition-[transform,background] active:scale-95 ${value === id ? "bg-card shadow-lift ring-2 ring-brand" : "hover:bg-card/70"}`}
            >
              <Crest id={id} size={value === id ? 60 : 56} className="transition-[width,height] duration-200" />
              <span className="text-[0.8125rem] font-semibold leading-tight">{clubName(id)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!clubs.length && <p className="mt-6 text-center text-quiet">{copy.name.noneFound}</p>}
    </div>
  );
}

/** For Settings: shows the club, and opens a sheet to pick a league and then a club. */
export function ClubButton({ value, onChange }: { value: number; onChange: (club: number) => void }) {
  const [open, setOpen] = useState(false);
  const [league, setLeague] = useState<number | null>(null);
  const close = () => { setOpen(false); setLeague(null); };
  return (
    <>
      <button type="button" onClick={() => { setLeague(value ? leagueOf(value) : null); setOpen(true); }} className="flex min-h-14 flex-1 items-center gap-3 rounded-2xl bg-card px-3 text-left shadow-lift">
        {value ? <Crest id={value} size={38} /> : <span className="grid size-[38px] place-items-center rounded-[28%] bg-line text-quiet"><Icon name="plus" size={18} /></span>}
        <span className="flex-1 font-semibold">{(value && clubName(value)) || copy.name.none}</span>
        <Icon name="go" size={18} className="text-quiet" />
      </button>
      <Sheet open={open} onClose={close} title={league === null || league < 0 ? copy.name.leagueTitle : LEAGUES[league].name}>
        {league === null || league < 0 ? (
          <>
            <LeagueList value={null} onPick={setLeague} />
            <button type="button" className="btn mt-4 w-full" onClick={() => { onChange(0); close(); }}>{copy.name.noClub}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setLeague(null)} className="-mt-2 mb-3 inline-flex min-h-11 items-center gap-1 font-semibold text-quiet">
              <Icon name="back" size={18} />{copy.name.otherLeague}
            </button>
            <ClubGrid league={league} value={value} onPick={(id) => { onChange(id); close(); }} />
          </>
        )}
      </Sheet>
    </>
  );
}
