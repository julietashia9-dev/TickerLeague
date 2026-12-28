"use client";
import { useEuroUp } from "@/lib/euro-up";
import { copy } from "@/copy";
import { ASSETS } from "@/game/assets";
import { CHIPS, lineUp, score, signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { explorer } from "@/lib/chain";
import { useService, type Player, type Snapshot } from "@/lib/service";
import { percent, tone } from "@/lib/words";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Icon } from "./icons";
import { Pitch, Points } from "./pitch";
import { Logo } from "./shirt";
import { AssetFacts } from "./asset-facts";
import { Bones, Empty, Part, Sheet, Title, Wait } from "./ui";
import { useStats } from "@/lib/stats";

/** A gameweek's points: yours, or with `?id=` any manager's, like FPL's points screen for a rival. */
export function Result() {
  return <Suspense fallback={<Bones tall rows={3} />}><Points_ /></Suspense>;
}
function Points_() {
  const { me: mine, state, session } = useApp();
  const euroUp = useEuroUp();
  const id = useSearchParams().get("id");
  const theirs = id && id !== mine.data?.player ? id : null;
  const found = useService<Player>(theirs ? `player/${theirs}` : null, 60);
  const me = theirs ? found : mine;
  const head = { back: theirs ? `/manager?id=${theirs}` : "/matchday", title: theirs && found.data ? copy.result.of(found.data.name) : copy.result.title };
  const [back, setBack] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const stats = useStats();
  const c = copy.result;
  const s = state.data;
  const last = s ? s.gameweek - 1 - back : -1;
  const pair = useService<{ open: Snapshot; close: Snapshot }>(last >= 0 ? `gameweek/${last}` : null);
  if (session === null && !theirs) return <Head {...head}><Empty text={copy.me.signedOut} go={copy.me.signIn} href="/signin" /></Head>;
  if (theirs && found.data === null) return <Head {...head}><Empty text={copy.manager.missing} go={copy.table.title} href="/table" /></Head>;
  if (!me.data || !s) return <Wait on={me.data ? state : me} tall />;
  const row = me.data.squads.find((q) => q.state === "open" && q.squad && (q.gameweek === last || (q.gameweek < last && q.squad.chip !== 2)));
  if (last < 0 || pair.data === null || !row?.squad) return <Head {...head}><Empty text={c.none} go={copy.tabs.matchday} href="/matchday" icon="matchday" /></Head>;
  if (!pair.data) return <Wait on={pair} tall />;
  const fresh = row.gameweek === last;
  const squad = { ...row.squad, chip: fresh ? row.squad.chip : 0 };
  const line = lineUp(squad, pair.data.open.ok);
  const got = score(line, squad.chip, pair.data.open.prices, pair.data.close.prices, fresh ? row.extra : 0);
  const saved = me.data.scores.find((x) => x.gameweek === last);
  const played = { ...squad, starters: line.asset.map((a, i) => a ?? squad.starters[i]) };
  const pulse = stats.data?.pulse.find((p) => p.gameweek === last);
  const place = shown === null ? -1 : played.starters.indexOf(shown);
  const rows: [string, string, number | null][] = [];
  if (place >= 0) {
    const a = shown!;
    const move = got.moves[a];
    const lead = line.captain === a ? (squad.chip === 3 ? 3 : 2) : 1;
    const base = move * 100 * (line.share[place] / 2);
    rows.push([c.move, percent(move), null]);
    rows.push([c.share, `${line.share[place] * 10}%`, base]);
    if (lead > 1) rows.push([lead === 3 ? CHIPS[3] : copy.squad.captain, `×${lead}`, base * (lead - 1)]);
    if (a !== squad.starters[place]) rows.push([c.cameOn, ASSETS[squad.starters[place]].code, null]);
    if (got.cleanSheet && ASSETS[a].position === "Keeper") rows.push([c.clean, "", 4]);
    if (got.solidDefence && ASSETS[a].position === "Defender") rows.push([c.solid, c.squadWide, null]);
  }
  const early = me.data.entries.some((e) => e.season === s.season && e.starts > last);
  const bonuses: [boolean, string, string][] = [
    [got.cleanSheet, c.clean, "+4"], [got.solidDefence, c.solid, "+4"], [got.redCard, c.red, "−10"],
    [fresh && row.extra > 0, c.extra, `−${row.extra * 4}`],
  ];
  return (
    <Head {...head}>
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
        {pulse && (pulse.average !== null || pulse.highest) && (
          <dl className="grid grid-cols-2 divide-x divide-chalk/15 bg-ink px-2 pb-4 text-center text-chalk">
            <div>
              <dt className="text-xs text-chalk/75">{c.average}</dt>
              <dd className="num text-2xl font-bold">{pulse.average === null ? "–" : signed(pulse.average / 10)}</dd>
            </div>
            <div>
              <dt className="text-xs text-chalk/75">{c.highest}</dt>
              <dd className="num text-2xl font-bold">
                {pulse.highest ? (
                  <Link href={`/manager?id=${pulse.highest.player}`} className="underline decoration-chalk/40 underline-offset-4">{signed(pulse.highest.points / 10)}</Link>
                ) : "–"}
              </dd>
            </div>
          </dl>
        )}
        <Pitch up={euroUp} squad={played} onPick={setShown} className="min-h-[25rem]" under={(_, i) => <Points n={got.each[i]} />} />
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
      <Sheet open={place >= 0} onClose={() => setShown(null)} title={shown === null ? "" : ASSETS[shown].name}>
        {place >= 0 && (
          <div className="grid gap-5">
            <table className="w-full text-left">
              <thead>
                <tr className="text-xs text-quiet">
                  <th className="pb-2 font-semibold">{c.stat}</th>
                  <th className="pb-2 font-semibold">{c.value}</th>
                  <th className="pb-2 text-right font-semibold">{c.points}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(([k, val, n]) => (
                  <tr key={k} className="h-12">
                    <td className="font-medium">{k}</td>
                    <td className="num">{val}</td>
                    <td className={`num text-right font-bold ${n === null ? "text-quiet" : tone(n / 100)}`}>{n === null ? "" : signed(n, 2)}</td>
                  </tr>
                ))}
                <tr className="h-12">
                  <td className="font-semibold">{c.total}</td>
                  <td />
                  <td className={`num text-right text-lg font-bold ${tone(got.each[place] / 100)}`}>{signed(got.each[place])}</td>
                </tr>
              </tbody>
            </table>
            <AssetFacts id={shown!} />
            <Link href={`/asset/${ASSETS[shown!].code.toLowerCase()}`} className="btn">{copy.squad.profile}</Link>
          </div>
        )}
      </Sheet>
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
        {back > 0 && (
          <button type="button" className="btn btn-quiet" onClick={() => setBack(back - 1)}>
            {c.later}
          </button>
        )}
        <Link href="/status" className="btn btn-quiet">{c.team}</Link>
        {!theirs && (
          <Link href="/squad" className="btn btn-main ml-auto">
            {c.next}
          </Link>
        )}
      </div>
    </Head>
  );
}
const Head = ({ back, title, children }: { back: string; title: string; children: React.ReactNode }) => (
  <>
    <Title back={back}>{title}</Title>
    {children}
  </>
);
