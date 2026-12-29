"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { copy, DIVISIONS, REAL } from "@/copy";
import { ASSETS } from "@/game/assets";
import { clubName } from "@/config/clubs";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { read, v } from "@/lib/chain";
import { liveScore } from "@/lib/live";
import { useService, type Manager, type Player, type PotRow } from "@/lib/service";
import { day, dollars, percent, short, toUnits, tone, units } from "@/lib/words";
import { Crest } from "./club-picker";
import { Glyph, Icon } from "./icons";
import { AmountField, badges, History, useVault, type PotNow } from "./me";
import { Pitch, Points } from "./pitch";
import { Logo } from "./shirt";
import { HouseTag } from "./table";
import { Bones, Choice, Empty, Part, Sheet, Title, Toggle, Wait, Working } from "./ui";

const FLOORS: [number, string][] = [[1000, "10%"], [1500, "15%"], [2500, "25%"], [0, copy.manager.none]];
/** What a manager keeps of a follower's new profit, by division. House squads count as Division 2. */
const CUT = [20, 10, 5];

export function ManagerPage() {
  return <Suspense fallback={<Bones tall rows={3} />}><Profile /></Suspense>;
}
function Profile() {
  const id = useSearchParams().get("id") ?? "";
  const { state, me, session, act, busy, say } = useApp();
  const router = useRouter();
  const found = useService<Player>(id ? `player/${id}` : null, 60);
  const list = useService<Manager[]>("managers");
  const vault = useVault(me.data?.vault);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("100");
  const [mode, setMode] = useState(0);
  const [floor, setFloor] = useState(1500);
  const c = copy.manager;
  const p = found.data;
  if (p === null || !id) return <><Title back="/table">{c.title}</Title><Empty text={c.missing} go={copy.table.title} href="/table" /></>;
  if (!p) return <Wait on={found} tall rows={3} />;
  const row = list.data?.find((m) => m.player === id);
  const mine = me.data?.player === id;
  const following = me.data?.pots.some((x) => x.manager === id && x.open);
  const last = p.squads.find((q) => q.state === "open" && q.squad);
  const now = last && liveScore(state.data, last.squad);
  const worst = Math.min(0, ...p.scores.map((s) => s.points / 10));
  const n = Number(amount);
  const real = p.entries.filter((e) => e.division < 2);
  const past = p.entries.filter((e) => e.division >= 2);
  return (
    <>
      <Title back="/table" aside={row?.house ? <HouseTag /> : undefined}>{p.name}</Title>
      <p className="-mt-3 mb-5 flex items-center gap-2 text-quiet">{p.club > 0 && <Crest id={p.club} size={26} />}{[clubName(p.club), p.division !== null && DIVISIONS[p.division], `${row?.followers ?? 0} ${c.followers.toLowerCase()}`].filter(Boolean).join(" · ")}</p>
      {last?.squad && (
        <Pitch squad={last.squad} className="min-h-[25rem] rounded-[28px] shadow-lift" under={(_, i) => (now ? <Points n={now.each[i]} /> : `${last.squad!.shares[i] * 10}%`)} />
      )}
      {row && !mine && (
        <button type="button" disabled={!p.accepting || following || !!state.staleSince || (!!session && me.data === undefined)} onClick={() => (me.data ? setOpen(true) : router.push(session ? "/name" : "/signin"))} className="btn btn-main mt-4 min-h-14 w-full">
          {following ? copy.following.title : p.accepting ? c.follow : c.closed}
        </button>
      )}
      <Part title={c.real}>
        {real.length ? <History entries={real} /> : <p className="text-quiet">{c.noReal}. {c.noOwn}.</p>}
      </Part>
      <Part title={c.demo}>
        <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
          {[[c.seasons, String(p.entries.filter((e) => e.season > 0).length)], [c.worst, p.scores.length ? signed(worst) : "0.0"], [copy.me.badges, String(badges(p.entries, (e) => e.season < (state.data?.season ?? 0)).length)]].map(([k, x]) => (
            <div key={k} className="rounded-2xl bg-card px-2 py-3.5 shadow-lift"><dt className="label">{k}</dt><dd className="num text-2xl font-bold">{x}</dd></div>
          ))}
        </dl>
        <History entries={past} />
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Link href={`/result?id=${p.player}`} className="btn">{c.points}</Link>
          <Link href={`/history?id=${p.player}`} className="btn">{copy.gwHistory.open}</Link>
        </div>
      </Part>
      <Leagues_ id={p.player} division={p.division} club={p.club} />
      <Part title={c.last}>
        <ul className="grid gap-2.5">
          {p.squads.filter((q) => q.squad && q.state === "open").slice(0, 5).map((q) => {
            const got = p.scores.find((x) => x.gameweek === q.gameweek);
            return (
              <li key={q.gameweek} className="card flex items-center gap-2 p-3">
                <span className="flex flex-1 -space-x-1.5">{q.squad!.starters.map((a) => <Logo key={a} id={a} size={32} className="ring-2 ring-card" />)}</span>
                <span className="text-sm text-quiet">C {ASSETS[q.squad!.captain].code}</span>
                <span className="num w-14 text-right text-lg font-bold">{got ? signed(got.points / 10) : "–"}</span>
              </li>
            );
          })}
        </ul>
      </Part>

      <Sheet open={open} onClose={() => setOpen(false)} title={`${c.follow}`}>
        <form
          className="grid gap-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const done = await act("follow", me.data!.vault!, "follow", [v.addr(id), v.i128(toUnits(n)), v.u32(mode), v.i128(floor)]);
            if (done) {
              say(c.done);
              router.push("/following");
            }
          }}
        >
          <AmountField label={c.amount} value={amount} onChange={setAmount} max={vault.data?.cash} />
          <div><p className="mb-2 font-semibold">{c.mode}</p><Choice label={c.mode} value={mode} onChange={setMode} options={[[0, c.ask], [1, c.auto]]} /></div>
          <div><p className="mb-2 font-semibold">{c.floor}</p><Choice label={c.floor} value={floor} onChange={setFloor} options={FLOORS} /></div>
          <p className="text-sm text-quiet">{c.cut}: {CUT[Math.min(p.division ?? 2, 2)]}%. {c.cutLead}</p>
          <button className="btn btn-main min-h-14" disabled={n < 10 || !!busy || !vault.data || n > vault.data.cash}><Working on={busy === "follow"}>{c.approve}</Working></button>
          {vault.data && n > vault.data.cash && <Link href="/add-money" className="text-center text-sm font-semibold text-gain">{copy.addMoney.title}</Link>}
        </form>
      </Sheet>
    </>
  );
}

export function Following() {
  const { me, state, session, act, busy } = useApp();
  const list = useService<Manager[]>("managers", 60);
  const vault = useVault(me.data?.vault);
  const [top, setTop] = useState<PotNow | null>(null);
  const [amount, setAmount] = useState("50");
  const c = copy.following;
  // A slice of your own squad on its way to being sold isn't someone you follow.
  const pots = vault.data?.pots.filter((p) => p.id !== 0 && p.manager !== me.data?.player) ?? [];
  const g = state.data?.gameweek ?? 0;
  const run = async (what: string, fn: string, args: Parameters<typeof act>[3]) => {
    const ok = await act(what, me.data!.vault!, fn, args);
    if (ok) await vault.reload();
    return ok;
  };
  return (
    <>
      <Title>{c.title}</Title>
      {session && !vault.data && me.data !== null ? <Bones rows={2} /> : !pots.length ? <Empty text={c.empty} go={session ? c.emptyGo : copy.me.signIn} href={session ? "#managers" : "/signin"} icon="following" /> : (
        <ul className="grid gap-4">
          {pots.map((p) => {
            const m = list.data?.find((x) => x.player === p.manager);
            const name = m?.name ?? me.data?.pots.find((x) => x.manager === p.manager)?.manager_name ?? short(p.manager);
            const waiting = p.mode === 0 && !p.leaving && (p.approved ?? -1) < g;
            const [put, gain] = [units(p.put_in), p.value - units(p.put_in)];
            return (
              <li key={p.id} className="card p-5">
                <Link href={`/manager?id=${p.manager}`} className="flex items-center justify-between">
                  <span className="num text-2xl font-bold">{name}</span>
                  <span className="flex -space-x-1.5">{m?.squad?.starters.map((a) => <Logo key={a} id={a} size={28} className="ring-2 ring-card" />)}</span>
                </Link>
                <dl className="mt-4 grid grid-cols-3 gap-2">
                  <div><dt className="label">{c.value}</dt><dd className="num text-xl font-bold">{dollars(p.value)}</dd></div>
                  <div><dt className="label">{c.putIn}</dt><dd className="num text-xl font-bold">{dollars(put)}</dd></div>
                  <div><dt className="label">{copy.table.ret}</dt><dd className={`num text-xl font-bold ${tone(put ? gain / put : 0)}`}>{percent(put ? gain / put : 0)}</dd></div>
                </dl>
                <p className="mt-2 text-sm text-quiet">{copy.manager.cut}: {Number(p.rate) / 100}%. {p.floor ? `${copy.manager.floor} ${Number(p.floor) / 100}%` : ""}</p>
                {p.leaving ? <p className="mt-4 font-semibold text-quiet">{c.leaving}</p> : (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {waiting && <button type="button" className="btn btn-main" disabled={!!busy} onClick={() => run(`copy${p.id}`, "approve_gameweek", [v.u32(p.id), v.u32(g)])}><Working on={busy === `copy${p.id}`}>{c.copy}</Working></button>}
                    <button type="button" className="btn" onClick={() => setTop(p)}>{c.top}</button>
                    <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => run(`leave${p.id}`, "leave", [v.u32(p.id)])}><Working on={busy === `leave${p.id}`}>{c.leave}</Working></button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div id="managers" className="scroll-mt-6">
        <Part title={c.managers}>
          {!list.data ? <Wait on={list} rows={5} /> : (
            <ul className="card divide-y divide-line">
              {list.data.map((m) => (
                <li key={m.player}>
                  <Link href={`/manager?id=${m.player}`} className="flex min-h-16 items-center gap-3 px-4">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="truncate font-semibold">{m.name}</span>{m.house && <HouseTag />}</span>
                      <span className="mt-1 flex -space-x-1">{m.squad?.starters.map((a) => <Logo key={a} id={a} size={20} />)}</span>
                    </span>
                    {m.division !== null && m.division < 2 && <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-ink">{REAL}</span>}
                    <span className="text-right"><span className="num block text-lg font-bold leading-tight">{signed((m.points ?? 0) / 10)}</span><span className={`num text-sm font-semibold ${tone(m.ret ?? 0)}`}>{percent(m.ret ?? 0)}</span></span>
                    <Icon name="go" size={16} className="text-quiet" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Part>
      </div>
      <Sheet open={!!top} onClose={() => setTop(null)} title={c.top}>
        {top && (
          <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); if (await run("top", "top_up", [v.u32(top.id), v.i128(toUnits(Number(amount)))])) setTop(null); }}>
            <AmountField label={copy.me.amount} value={amount} onChange={setAmount} max={vault.data?.cash} />
            <button className="btn btn-main min-h-14" disabled={Number(amount) < 10 || !!busy}><Working on={busy === "top"}>{c.top}</Working></button>
          </form>
        )}
      </Sheet>
    </>
  );
}

export function Followers() {
  const { me, session, act, busy } = useApp();
  const id = me.data?.player;
  const rows = useService<PotRow[]>(id ? `followers/${id}` : null, 60);
  const [behind, setBehind] = useState<number | null>(null);
  const c = copy.followers;
  useEffect(() => {
    if (!id) return;
    let live = true;
    read<{ behind: bigint }>("registry", "player", v.addr(id)).then((p) => live && setBehind(units(p.behind))).catch(() => null);
    return () => {
      live = false;
    };
  }, [id]);
  if (session && me.data === undefined) return <><Title back="/me">{c.title}</Title><Wait on={me} tall rows={3} /></>;
  if (!me.data) return <><Title back="/me">{c.title}</Title><Empty text={c.empty} go={copy.me.signIn} href="/signin" icon="following" /></>;
  const earned = me.data.earned.reduce((n, f) => n + units(f.amount), 0);
  return (
    <>
      <Title back="/me">{c.title}</Title>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[[c.behind, behind === null ? "…" : dollars(behind, 0)], [c.earned, dollars(earned)], [c.room, c.noLimit]].map(([k, x], i) => (
          <div key={k} className="rounded-2xl bg-card px-2 py-4 shadow-lift"><dt className="label">{k}</dt><dd className={`num font-bold ${i === 2 ? "mt-1 text-sm leading-tight" : "text-2xl"}`}>{x}</dd></div>
        ))}
      </dl>
      <div className="card mt-4 px-5 py-1">
        <Toggle label={c.accept} on={!!me.data.accepting} onChange={(on) => !busy && act("accept", "registry", "accept_followers", [v.addr(id!), v.bool(on)])} />
      </div>
      <Part title={copy.manager.followers}>
        {rows.data?.length ? (
          <ul className="card divide-y divide-line px-4">{rows.data.map((r) => <li key={r.vault} className="flex min-h-13 items-center font-medium">{(r as PotRow & { name: string }).name ?? short(r.owner)}</li>)}</ul>
        ) : rows.data ? <p className="text-quiet">{c.empty}</p> : <Wait on={rows} rows={2} />}
      </Part>
      {me.data.earned.length > 0 && (
        <Part title={c.earned}><ul className="card divide-y divide-line px-4">{me.data.earned.map((f) => <li key={f.id} className="flex min-h-13 items-center justify-between"><span className="text-sm text-quiet">{day(f.at)}</span><span className="num font-bold text-gain">+{dollars(units(f.amount))}</span></li>)}</ul></Part>
      )}
    </>
  );
}

/** The leagues a manager plays in. Mini-league codes stay private: only the names show. */
function Leagues_({ id, division, club }: { id: string; division: number | null; club: number }) {
  const minis = useService<{ code: string; name: string }[]>(`minis/${id}`, 300);
  const c = copy.manager;
  const rows = [
    division !== null && [DIVISIONS[division], "/table"],
    club > 0 && [clubName(club), "/leagues"],
    ...(minis.data ?? []).map((m) => [m.name, null] as const),
  ].filter(Boolean) as (readonly [string, string | null])[];
  if (!rows.length) return null;
  return (
    <Part title={c.leagues}>
      <ul className="card divide-y divide-line">
        {rows.map(([name, href]) => (
          <li key={name}>
            {href ? (
              <Link href={href} className="flex min-h-13 items-center gap-3 px-4 font-medium"><Glyph name="trophy" /><span className="flex-1">{name}</span><Icon name="go" size={14} className="text-quiet" /></Link>
            ) : (
              <span className="flex min-h-13 items-center gap-3 px-4 font-medium"><Glyph name="trophy" tone="quiet" />{name}</span>
            )}
          </li>
        ))}
      </ul>
    </Part>
  );
}
