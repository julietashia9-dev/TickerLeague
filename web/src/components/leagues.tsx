"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { clubName } from "@/config/clubs";
import { copy, DIVISIONS } from "@/copy";
import { signed } from "@/game/squad";
import { firstOf, weekOf } from "@/game/clock";
import { league, useApp } from "@/lib/app";
import { v } from "@/lib/chain";
import { ask, useService } from "@/lib/service";
import { share } from "./matchday";
import { Crest } from "./club-picker";
import { Glyph, Icon } from "./icons";
import { Choice, Empty, Part, Sheet, Title, Wait, Working } from "./ui";
import { Versus } from "./versus";

interface Member { player: string; name: string; division: number | null; points: number | null; place?: number | null; week?: number | null; last?: number | null }
interface Mini { code: string; name: string; owner: string; starts: number; rows: Member[] }

/** Up or down since the last scored gameweek, like FPL's arrows. */
function Moved({ now, last }: { now: number; last?: number | null }) {
  if (!last || last === now) return <span className="w-4" aria-hidden />;
  const up = last > now;
  return (
    <span className={`w-4 text-center text-xs font-bold ${up ? "text-gain" : "text-loss"}`} aria-label={copy.leagues.moved(up, Math.abs(last - now))}>
      {up ? "▲" : "▼"}
    </span>
  );
}

function Members({ rows, me, remove }: { rows: Member[]; me?: string; remove?: (player: string) => void }) {
  return (
    <ol className="card divide-y divide-line overflow-hidden">
      {rows.map((r, i) => (
        <li key={r.player} className={`flex items-center ${r.player === me ? "bg-brand/18 font-bold" : ""}`}>
          <Link href={`/manager?id=${r.player}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-4">
            <span className="num w-6 text-lg font-bold">{i + 1}</span>
            <Moved now={i + 1} last={r.last} />
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <span className="text-sm font-normal text-quiet">{r.week !== undefined ? r.week !== null && `${copy.stats.gw} ${signed(r.week / 10)}` : r.division !== null && DIVISIONS[r.division]}</span>
            <span className="num w-12 text-right text-lg font-bold">{signed((r.points ?? 0) / 10)}</span>
          </Link>
          {remove && r.player !== me && (
            <button type="button" className="mr-2 min-h-11 rounded-full px-3 text-sm font-semibold text-loss" onClick={() => remove(r.player)}>
              {copy.leagues.remove}
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The gameweeks a league can start scoring from: this season's first, then the ones still to come. */
function startsFrom(gameweek: number, next: number): [number, string][] {
  const c = league.clock;
  const { season } = weekOf(c, gameweek);
  const out: [number, string][] = [];
  const first = firstOf(c, season);
  if (first < next) out.push([first, copy.leagues.fromSeason(season)]);
  for (let g = next; out.length < 5; g++) if (weekOf(c, g).playing) out.push([g, copy.leagues.fromWeek(g)]);
  return out;
}

/** What only a league's owner can do: rename it, choose when scoring starts, change its code, remove members. */
function Manage({ mini, onCode, onChanged, removing, setRemoving }: { mini: Mini; onCode: (code: string) => void; onChanged: () => void; removing: boolean; setRemoving: (on: boolean) => void }) {
  const { me, act, busy, state } = useApp();
  const [name, setName] = useState(mini.name);
  const c = copy.leagues;
  const id = v.addr(me.data!.player);
  const code = v.sym(mini.code);
  const options = state.data ? startsFrom(state.data.gameweek, state.data.next) : [];
  if (!options.some(([g]) => g === mini.starts)) options.unshift([mini.starts, c.fromWeek(mini.starts)]);
  return (
    <Part title={c.manage}>
      <div className="grid gap-4">
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act("rename", "minis", "rename", [id, code, v.str(name.trim())])) onChanged();
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">{c.name}</span>
            <input className="field" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
          <button className="btn" disabled={name.trim().length < 3 || name.trim() === mini.name || !!busy}>
            <Working on={busy === "rename"}>{c.rename}</Working>
          </button>
        </form>
        <div>
          <span className="mb-2 block font-semibold">{c.starts}</span>
          <Starts label={c.starts} value={mini.starts} disabled={!!busy} options={options} onChange={async (g) => (await act("starts", "minis", "set_start", [id, code, v.u32(g)])) && onChanged()} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" className="btn" disabled={!!busy} onClick={async () => {
            const done = await act("code", "minis", "new_code", [id, code]);
            if (done) onCode(String(done.value));
          }}>
            <Working on={busy === "code"}>{c.newCode}</Working>
          </button>
          <button type="button" className="btn" aria-pressed={removing} onClick={() => setRemoving(!removing)}>
            {removing ? c.doneRemoving : c.removeSome}
          </button>
        </div>
      </div>
    </Part>
  );
}

function MiniLeague({ code, onLeft, onCode, onChanged }: { code: string; onLeft: () => void; onCode: (code: string) => void; onChanged: () => void }) {
  const { me, act, busy, say } = useApp();
  const mini = useService<Mini>(`mini/${code}`, 120);
  const [mode, setMode] = useState<"classic" | "h2h" | "cup">("classic");
  const [removing, setRemoving] = useState(false);
  const c = copy.leagues;
  if (!mini.data || !me.data) return <Wait on={mini.data ? me : mini} rows={3} />;
  const owner = mini.data.owner === me.data?.player;
  const remove = async (player: string) => {
    const name = mini.data!.rows.find((r) => r.player === player)?.name ?? "";
    if (await act("remove", "minis", "remove", [v.addr(me.data!.player), v.sym(code), v.addr(player)])) {
      say(c.removed(name));
      await mini.reload();
    }
  };
  return (
    <div className="grid gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl bg-ink p-4 text-chalk">
        <p className="min-w-0 flex-1 basis-auto">
          <span className="block text-xs text-chalk/75">{c.codeIs}</span>
          <span className="num block whitespace-nowrap text-4xl font-extrabold tracking-[0.12em]">{code}</span>
        </p>
        <button type="button" className="btn btn-main grow sm:grow-0" onClick={() => share(c.invite(mini.data!.name, code, `${location.origin}/leagues?join=${code}`), say)}>
          <Icon name="share" size={18} />
          {c.inviteGo}
        </button>
      </div>
      <Choice label={c.mode} value={mode} options={[["classic", c.classic], ["h2h", copy.versus.h2h], ["cup", copy.versus.cup]]} onChange={setMode} />
      {mode === "classic" ? (
        <>
          <Members rows={mini.data.rows} me={me.data?.player} remove={owner && removing ? remove : undefined} />
        </>
      ) : <Versus code={code} mode={mode} me={me.data?.player} />}
      {owner && <Manage mini={mini.data} onCode={onCode} onChanged={() => { mini.reload(); onChanged(); }} removing={removing} setRemoving={setRemoving} />}
      {!owner && (
        <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={async () => (await act("leave", "minis", "leave", [v.addr(me.data!.player), v.sym(code)])) && onLeft()}>
          <Working on={busy === "leave"}>{c.leave}</Working>
        </button>
      )}
    </div>
  );
}

/** The first gameweek a mini-league counts. Listed in the sheet itself, so nothing hangs outside it. */
function Starts({ label, value, options, onChange, disabled }: { label: string; value: number; options: [number, string][]; onChange: (g: number) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-2xl bg-card p-1 shadow-lift">
      {options.map(([g, text]) => (
        <button key={g} type="button" role="radio" aria-checked={g === value} disabled={disabled} onClick={() => g !== value && onChange(g)} className={`flex min-h-11 items-center justify-between rounded-xl px-4 text-left text-[0.9375rem] transition-colors ${g === value ? "bg-line font-semibold" : "text-quiet hover:text-text"}`}>
          {text}
          {g === value && <Icon name="check" size={18} className="text-gain" />}
        </button>
      ))}
    </div>
  );
}

export function Leagues() {
  const { me, session, act, busy, say, state } = useApp();
  // Known from sign-in, before the rest of the player has loaded.
  const id = session?.address;
  const [starts, setStarts] = useState<number | null>(null);
  const mine = useService<{ code: string; name: string }[]>(id ? `minis/${id}` : null);
  const club = useService<Member[]>(me.data?.club ? `club/${me.data.club}` : null, 120);
  const [sheet, setSheet] = useState<"create" | "join" | string | null>(null);
  const [text, setText] = useState("");
  const c = copy.leagues;
  // An invite link opens Join with its code filled in.
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("join")?.toUpperCase().slice(0, 6);
    if (!code) return;
    const t = setTimeout(() => {
      setText(code);
      setSheet("join");
    }, 0);
    return () => clearTimeout(t);
  }, []);
  if (session === null || me.data === null) {
    return <><Title back="/matchday">{c.title}</Title><Empty text={c.empty} go={copy.me.signIn} href={session ? "/name" : "/signin"} icon="trophy" /></>;
  }
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (sheet === "create") {
      const from = starts ?? state.data!.next;
      const done = await act("mini", "minis", "create", [v.addr(id!), v.str(text.trim()), v.u32(from)]);
      if (!done) return;
      setSheet(String(done.value));
    } else {
      const code = text.trim().toUpperCase();
      if (!(await ask(`mini/${code}`).catch(() => null))) return say(c.missing, true);
      if (!(await act("mini", "minis", "join", [v.addr(id!), v.sym(code)]))) return;
      setSheet(code);
    }
    setText("");
    await mine.reload();
  }
  const form = sheet === "create" || sheet === "join";
  const open = (s: typeof sheet) => {
    setText("");
    setSheet(s);
  };
  return (
    <>
      <Title back="/matchday">{c.title}</Title>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className="btn btn-main min-h-14 !whitespace-normal leading-tight" onClick={() => open("create")}>{c.create}</button>
        <button type="button" className="btn min-h-14 !whitespace-normal leading-tight" onClick={() => open("join")}>{c.join}</button>
      </div>
      <Link href="/overall" className="card mt-3 flex min-h-15 items-center gap-3 px-4 font-semibold">
        <Icon name="table" className="text-gain" />
        <span className="flex-1">{copy.overall.open}</span>
        <Icon name="go" size={16} className="text-quiet" />
      </Link>
      <Part title={c.mine}>
        {!mine.data ? <Wait on={mine} rows={2} /> : mine.data.length ? (
          <ul className="card divide-y divide-line">
            {mine.data.map((m) => (
              <li key={m.code}>
                <button type="button" onClick={() => open(m.code)} className="flex min-h-15 w-full items-center gap-3 px-4 text-left">
                  <Glyph name="trophy" />
                  <span className="flex-1 font-semibold">{m.name}</span>
                  <span className="num text-lg font-bold tracking-widest text-quiet">{m.code}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-quiet">{c.empty}</p>}
      </Part>
      <Part title={me.data?.club ? `${clubName(me.data.club)}` : c.club} action={me.data?.club ? <Crest id={me.data.club} size={30} /> : undefined}>
        {me.data && !me.data.club ? <p className="text-quiet">{c.noClub}</p> : club.data ? <Members rows={club.data} me={id} /> : <Wait on={club} rows={3} />}
      </Part>
      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === "create" ? c.create : sheet === "join" ? c.join : (mine.data?.find((m) => m.code === sheet)?.name ?? c.title)}>
        {form ? (
          <form onSubmit={go} className="grid gap-5">
            <label className="block">
              <span className="mb-2 block font-semibold">{sheet === "create" ? c.name : c.code}</span>
              <input className={`field ${sheet === "join" ? "num text-center !text-3xl font-bold uppercase tracking-[0.2em]" : ""}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={sheet === "create" ? 24 : 6} autoComplete="off" />
            </label>
            {sheet === "create" && state.data && (
              <div>
                <span className="mb-2 block font-semibold">{c.starts}</span>
                <Starts label={c.starts} value={starts ?? state.data.next} options={startsFrom(state.data.gameweek, state.data.next)} onChange={setStarts} />
              </div>
            )}
            <button className="btn btn-main min-h-14" disabled={!id || !state.data || text.trim().length < (sheet === "create" ? 3 : 6) || !!busy}>
              <Working on={busy === "mini"}>{sheet === "create" ? c.go : c.joinGo}</Working>
            </button>
          </form>
        ) : sheet ? <MiniLeague key={sheet} code={sheet} onLeft={() => { setSheet(null); mine.reload(); }} onCode={(code) => { setSheet(code); mine.reload(); }} onChanged={() => mine.reload()} /> : null}
      </Sheet>
    </>
  );
}
