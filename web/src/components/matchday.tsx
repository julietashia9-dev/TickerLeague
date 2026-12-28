"use client";
import Link from "next/link";
import { copy } from "@/copy";
import { ASSETS, positionOf } from "@/game/assets";
import { CHIPS, signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { liveScore, liveTable } from "@/lib/live";
import { ask } from "@/lib/service";
import { day, ordinal, percent, price, tone, zone } from "@/lib/words";
import { useState } from "react";
import { Icon } from "./icons";
import { Pitch, Points } from "./pitch";
import { Logo } from "./shirt";
import { useMyLeague } from "./table";
import { Countdown, Empty, Part, Title, Wait, Working } from "./ui";

/** Shows when the service is more than two minutes late. Anyone can press it. */
export function LateNotice() {
  const { state } = useApp();
  const [busy, setBusy] = useState(false);
  if (!state.data?.late) return null;
  return (
    <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="font-medium">{copy.matchday.waiting}</p>
      <button
        type="button"
        disabled={busy}
        className="btn btn-main"
        onClick={async () => {
          setBusy(true);
          await ask("advance", {}).catch(() => null);
          await state.reload();
          setBusy(false);
        }}
      >
        <Working on={busy}>{copy.matchday.move}</Working>
      </button>
    </div>
  );
}

export async function share(text: string, say: (t: string) => void) {
  const url = location.origin;
  if (navigator.share) await navigator.share({ text, url }).catch(() => null);
  else {
    await navigator.clipboard.writeText(`${text} ${url}`);
    say(copy.addMoney.copied);
  }
}

export function Matchday() {
  const { state, me, session, say } = useApp();
  const { league, mine } = useMyLeague();
  const c = copy.matchday;
  const s = state.data;
  if (session === null || (session && me.data === null)) {
    return (
      <>
        <Title>{c.title}</Title>
        <Empty text={c.empty} go={c.emptyGo} href={session ? "/name" : "/signin"} />
      </>
    );
  }
  if (!s || !me.data) return <Wait on={me.data ? state : me} tall rows={3} />;
  const open = me.data.squads.find((q) => q.state === "open" && q.gameweek <= s.gameweek && (q.squad?.chip !== 2 || q.gameweek === s.gameweek));
  if (!open?.squad) {
    return (
      <>
        <Title>{c.title}</Title>
        <Empty text={c.empty} go={c.emptyGo} href="/squad" />
      </>
    );
  }
  const fresh = open.gameweek === s.gameweek;
  const squad = { ...open.squad, chip: fresh ? open.squad.chip : 0 };
  const now = liveScore(s, squad, fresh ? open.extra : 0);
  const row = league.data && mine ? liveTable(s, league.data).find((r) => r.player === me.data!.player) : null;
  const sealed = me.data.squads.find((q) => q.state === "sealed" && q.gameweek === s.next);
  return (
    <>
      <LateNotice />
      <div className="overflow-hidden rounded-[30px] bg-ink shadow-lift">
        <div className="flex items-end justify-between gap-4 bg-ink px-5 pb-5 pt-5 text-chalk sm:px-7">
          <div>
            <h1 className="text-sm font-normal tracking-normal text-chalk/75">{c.live}</h1>
            <p className="num text-[4.500rem] font-extrabold leading-[0.85]" aria-live="polite">
              {now ? signed(now.points) : "0.0"}
            </p>
          </div>
          <dl className="space-y-1.5 text-right">
            <div>
              <dt className="text-xs text-chalk/75">{c.money}</dt>
              <dd className={`num text-xl font-bold ${(now?.ret ?? 0) <= -0.00005 ? "text-[#ff9b84]" : "text-brand"}`}>{percent(now?.ret ?? 0)}</dd>
            </div>
            {row && (
              <div>
                <dt className="text-xs text-chalk/75">{c.place}</dt>
                <dd className="num text-xl font-bold">{ordinal(row.place)}</dd>
              </div>
            )}
          </dl>
        </div>
        <Pitch squad={squad} className="min-h-[25rem]" size={76} under={(a, i) => (now ? <Points n={now.each[i]} /> : positionOf(a))} />
        <div className="flex items-center gap-2 bg-[#0f2a1b] px-5 py-3.5 text-chalk">
          <span className="mr-1 text-xs text-chalk/75">{copy.squad.bench}</span>
          {squad.bench.map((a, i) => (
            <span key={a} className="flex items-center gap-2 rounded-full bg-chalk/10 py-1 pl-1 pr-3">
              <Logo id={a} size={26} />
              <span className="num text-[0.9375rem] font-bold">{ASSETS[a].code}</span>
              {squad.chip === 1 && now && <span className="text-xs"><Points n={now.each[5 + i]} /></span>}
            </span>
          ))}
        </div>
      </div>

      {now && (now.cleanSheet || now.solidDefence || now.redCard || squad.chip > 0) && (
        <ul className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
          {now.cleanSheet && <li className="rounded-full bg-brand/20 px-3 py-1.5">{copy.result.clean} +4</li>}
          {now.solidDefence && <li className="rounded-full bg-brand/20 px-3 py-1.5">{copy.result.solid} +4</li>}
          {now.redCard && <li className="rounded-full bg-flare/20 px-3 py-1.5">{copy.result.red} −10</li>}
          {squad.chip > 0 && <li className="rounded-full bg-line px-3 py-1.5">{CHIPS[squad.chip]}</li>}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="w-full sm:mr-auto sm:w-auto">
          <p className="label">{c.next}</p>
          <Countdown tiles to={s.deadline} className="my-1.5 text-[1.500rem] leading-none" />
          <p className="text-sm text-quiet">
            {day(s.deadline)}, {zone()}
          </p>
        </div>
        <Link href="/squad" className="btn btn-main min-h-14 flex-1 sm:flex-none sm:px-10">
          {sealed && <Icon name="lock" size={18} />}
          {c.open}
        </Link>
        <button type="button" aria-label={c.share} className="btn size-14 px-0" onClick={() => share(`${me.data!.name}: ${now ? signed(now.points) : 0} points live.`, say)}>
          <Icon name="share" size={19} />
        </button>
      </div>
      {!s.playing || s.season === 0 || (mine && mine.starts > s.gameweek) ? <p className="mt-4 rounded-2xl bg-line px-4 py-3 text-sm">{c.counts}</p> : null}

      <Part title={c.livePrice}>
        <ul className="card divide-y divide-line">
          {squad.starters.map((a, i) => (
            <li key={a}>
              <Link href={`/asset/${ASSETS[a].code.toLowerCase()}`} className="flex min-h-15 items-center gap-3 px-4 py-2">
                <Logo id={a} size={34} />
                <span className="flex-1">
                  <span className="block font-semibold leading-tight">{ASSETS[a].code}</span>
                  <span className="text-sm text-quiet">{squad.shares[i] * 10}%</span>
                </span>
                <span className="text-right">
                  <span className="num block font-bold">{s.live && price(s.live.prices[a])}</span>
                  <span className={`num text-sm font-semibold ${tone(now?.moves[a] ?? 0)}`}>{percent(now?.moves[a] ?? 0)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Part>
      <Link href="/result" className="btn btn-quiet mt-6 w-full">
        {c.last}
      </Link>
    </>
  );
}
