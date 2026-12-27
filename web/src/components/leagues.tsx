"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { clubName } from "@/config/clubs";
import { copy, DIVISIONS } from "@/copy";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { v } from "@/lib/chain";
import { ask, useService } from "@/lib/service";
import { share } from "./matchday";
import { Icon } from "./icons";
import { Choice, Empty, Part, Sheet, Title, Wait, Working } from "./ui";
import { Versus } from "./versus";

interface Member { player: string; name: string; division: number | null; points: number | null; place: number | null }
interface Mini { code: string; name: string; owner: string; rows: Member[] }

function Members({ rows, me }: { rows: Member[]; me?: string }) {
  return (
    <ol className="card divide-y divide-line overflow-hidden">
      {rows.map((r, i) => (
        <li key={r.player} className={r.player === me ? "bg-brand/18 font-bold" : ""}>
          <Link href={`/manager?id=${r.player}`} className="flex min-h-14 items-center gap-3 px-4">
            <span className="num w-6 text-lg font-bold">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <span className="text-sm font-normal text-quiet">{r.division !== null && DIVISIONS[r.division]}</span>
            <span className="num w-12 text-right text-lg font-bold">{signed((r.points ?? 0) / 10)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function MiniLeague({ code, onLeft }: { code: string; onLeft: () => void }) {
  const { me, act, busy, say } = useApp();
  const mini = useService<Mini>(`mini/${code}`, 120);
  const [mode, setMode] = useState<"classic" | "h2h" | "cup">("classic");
  const c = copy.leagues;
  if (!mini.data) return <Wait on={mini} rows={3} />;
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3 rounded-2xl bg-ink p-4 text-chalk">
        <p className="flex-1">
          <span className="block text-xs text-chalk/75">{c.codeIs}</span>
          <span className="num text-4xl font-extrabold tracking-[0.12em]">{code}</span>
        </p>
        <button type="button" className="btn btn-main" onClick={() => share(c.invite(mini.data!.name, code, `${location.origin}/leagues?join=${code}`), say)}>
          <Icon name="share" size={18} />
          {c.inviteGo}
        </button>
      </div>
      <Choice label={c.mode} value={mode} options={[["classic", c.classic], ["h2h", copy.versus.h2h], ["cup", copy.versus.cup]]} onChange={setMode} />
      {mode === "classic" ? <Members rows={mini.data.rows} me={me.data?.player} /> : <Versus code={code} mode={mode} me={me.data?.player} />}
      <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={async () => (await act("leave", "league", "leave_mini", [v.addr(me.data!.player), v.sym(code)])) && onLeft()}>
        <Working on={busy === "leave"}>{c.leave}</Working>
      </button>
    </div>
  );
}

export function Leagues() {
  const { me, session, act, busy, say } = useApp();
  const id = me.data?.player;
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
      const done = await act("mini", "league", "create_mini", [v.addr(id!), v.str(text.trim())]);
      if (!done) return;
      setSheet(String(done.value));
    } else {
      const code = text.trim().toUpperCase();
      if (!(await ask(`mini/${code}`).catch(() => null))) return say(c.missing, true);
      if (!(await act("mini", "league", "join_mini", [v.addr(id!), v.sym(code)]))) return;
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
                  <Icon name="trophy" className="text-gain" />
                  <span className="flex-1 font-semibold">{m.name}</span>
                  <span className="num text-lg font-bold tracking-widest text-quiet">{m.code}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-quiet">{c.empty}</p>}
      </Part>
      <Part title={me.data?.club ? `${clubName(me.data.club)}` : c.club}>
        {me.data && !me.data.club ? <p className="text-quiet">{c.noClub}</p> : club.data ? <Members rows={club.data} me={id} /> : <Wait on={club} rows={3} />}
      </Part>
      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === "create" ? c.create : sheet === "join" ? c.join : (mine.data?.find((m) => m.code === sheet)?.name ?? c.title)}>
        {form ? (
          <form onSubmit={go} className="grid gap-5">
            <label className="block">
              <span className="mb-2 block font-semibold">{sheet === "create" ? c.name : c.code}</span>
              <input className={`field ${sheet === "join" ? "num text-center !text-3xl font-bold uppercase tracking-[0.2em]" : ""}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={sheet === "create" ? 24 : 6} autoComplete="off" />
            </label>
            <button className="btn btn-main min-h-14" disabled={text.trim().length < (sheet === "create" ? 3 : 6) || !!busy}>
              <Working on={busy === "mini"}>{sheet === "create" ? c.go : c.joinGo}</Working>
            </button>
          </form>
        ) : sheet ? <MiniLeague code={sheet} onLeft={() => { setSheet(null); mine.reload(); }} /> : null}
      </Sheet>
    </>
  );
}
