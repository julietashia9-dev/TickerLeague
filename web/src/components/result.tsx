"use client";
import { copy } from "@/copy";
import { ASSETS } from "@/game/assets";
import { CHIPS, lineUp, score, signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { explorer } from "@/lib/chain";
import { useService, type Snapshot } from "@/lib/service";
import { percent, tone } from "@/lib/words";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "./icons";
import { Pitch, Points } from "./pitch";
import { Logo } from "./shirt";
import { Empty, Part, Title, Wait } from "./ui";

export function Result() {
  const { me, state, session } = useApp();
  const [back, setBack] = useState(0);
  const c = copy.result;
  const s = state.data;
  const last = s ? s.gameweek - 1 - back : -1;
  const pair = useService<{ open: Snapshot; close: Snapshot }>(last >= 0 ? `gameweek/${last}` : null);
  if (session === null) return <Head><Empty text={copy.me.signedOut} go={copy.me.signIn} href="/signin" /></Head>;
  if (!me.data || !s) return <Wait on={me.data ? state : me} tall />;
  const row = me.data.squads.find((q) => q.state === "open" && q.squad && (q.gameweek === last || (q.gameweek < last && q.squad.chip !== 2)));
  if (last < 0 || pair.data === null || !row?.squad) return <Head><Empty text={c.none} go={copy.tabs.matchday} href="/matchday" icon="matchday" /></Head>;
  if (!pair.data) return <Wait on={pair} tall />;
  const fresh = row.gameweek === last;
  const squad = { ...row.squad, chip: fresh ? row.squad.chip : 0 };
  const line = lineUp(squad, pair.data.open.ok);
  const got = score(line, squad.chip, pair.data.open.prices, pair.data.close.prices, fresh ? row.extra : 0);
  const saved = me.data.scores.find((x) => x.gameweek === last);
  const early = me.data.entries.some((e) => e.season === s.season && e.starts > last);
  const bonuses: [boolean, string, string][] = [
    [got.cleanSheet, c.clean, "+4"], [got.solidDefence, c.solid, "+4"], [got.redCard, c.red, "−10"],
    [fresh && row.extra > 0, c.extra, `−${row.extra * 4}`],
  ];
  return (
    <Head>
      <div className="overflow-hidden rounded-[30px] shadow-lift">
        <div className="flex items-end justify-between bg-ink px-6 py-5 text-chalk">
          <div>
            <p className="text-sm text-chalk/75">{c.points}</p>
            <p className="num text-[4.500rem] font-extrabold leading-[0.85]">{signed(saved ? saved.points / 10 : got.points)}</p>
          </div>
          <p className="text-right">
            <span className="block text-xs text-chalk/75">{c.ret}</span>
            <span className={`num text-2xl font-bold ${got.ret < 0 ? "text-[#ff9b84]" : "text-brand"}`}>{percent(got.ret)}</span>
          </p>
        </div>
        <Pitch squad={{ ...squad, starters: line.asset.map((a, i) => a ?? squad.starters[i]) }} className="min-h-[26rem]" under={(_, i) => <Points n={got.each[i]} />} />
      </div>
      {early && <p className="mt-4 rounded-2xl bg-line px-4 py-3 text-sm">{c.early}</p>}
      {line.asset.some((a, i) => a !== squad.starters[i]) && (
        <ul className="mt-4 space-y-2">
          {line.asset.map((a, i) =>
            a === squad.starters[i] ? null : (
              <li key={i} className="flex items-center gap-2 rounded-2xl bg-line px-4 py-3 text-sm font-medium">
                {ASSETS[squad.starters[i]].code}
                <Icon name="go" size={14} />
                {a === null ? "—" : ASSETS[a].code}
              </li>
            ),
          )}
        </ul>
      )}
      <Part title={c.bonus}>
        <ul className="card divide-y divide-line px-4">
          {bonuses.filter(([on]) => on).map(([, name, n]) => (
            <li key={name} className="flex min-h-13 items-center justify-between font-medium">
              {name}
              <span className={`num text-lg font-bold ${n.startsWith("+") ? "text-gain" : "text-loss"}`}>{n}</span>
            </li>
          ))}
          {squad.chip > 0 && <li className="flex min-h-13 items-center font-medium">{CHIPS[squad.chip]}</li>}
          {squad.bench.map((a, i) => (
            <li key={a} className="flex min-h-13 items-center gap-3 text-quiet">
              <Logo id={a} size={26} />
              <span className="flex-1">{ASSETS[a].code}</span>
              <span className={`num font-bold ${tone(got.each[5 + i])}`}>{squad.chip === 1 ? signed(got.each[5 + i]) : copy.squad.bench}</span>
            </li>
          ))}
        </ul>
      </Part>
      <div className="mt-6 flex flex-wrap gap-3">
        <a className="btn" href={explorer("tx", saved?.tx ?? pair.data.close.tx)} target="_blank" rel="noreferrer">
          {c.proof}
          <Icon name="out" size={17} />
        </a>
        {last > 0 && (
          <button type="button" className="btn btn-quiet" onClick={() => setBack(back + 1)}>
            {c.before}
          </button>
        )}
        <Link href="/squad" className="btn btn-main ml-auto">
          {c.next}
        </Link>
      </div>
    </Head>
  );
}
const Head = ({ children }: { children: React.ReactNode }) => (
  <>
    <Title back="/matchday">{copy.result.title}</Title>
    {children}
  </>
);
