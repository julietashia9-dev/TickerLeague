"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { copy, DEMO_LINE } from "@/copy";
import { ASSETS } from "@/game/assets";
import { autoPick, check, Chip, RULES, STYLES, transfersFrom, type Squad } from "@/game/squad";
import { useApp } from "@/lib/app";
import { fingerprint, read, squadVal, v } from "@/lib/chain";
import { lock, recall, remember } from "@/lib/seal";
import type { SquadRow } from "@/lib/service";
import { day, price, units, zone } from "@/lib/words";
import { news } from "@/lib/stats";
import { AssetFacts } from "./asset-facts";
import { Editor, START } from "./editor";
import { Icon } from "./icons";
import { Logo } from "./shirt";
import { Bones, Countdown, Empty, Sheet, Title, Wait, Working } from "./ui";

/** The squad that plays next if nothing changes: the last one that wasn't a Free Hit. */
export const standing = (rows: SquadRow[], next: number) =>
  rows.find((r) => r.state === "open" && r.gameweek < next && r.squad && r.squad.chip !== Chip.FreeHit)?.squad ?? null;

const HELPED = "helped-first-squad";

interface Book {
  free: number | null;
  chips: number;
  cash: number;
}

export function SquadScreen() {
  return (
    <Suspense fallback={<Bones tall rows={3} />}>
      <Loader />
    </Suspense>
  );
}

function Loader() {
  const { me, state, session } = useApp();
  if (session === null || (session && me.data === null)) {
    return (
      <>
        <Title>{copy.squad.title}</Title>
        <Empty text={copy.matchday.empty} go={session ? copy.name.go : copy.me.signIn} href={session ? "/name" : "/signin"} />
      </>
    );
  }
  if (!me.data || !state.data) return <Wait on={me.data ? state : me} tall rows={3} />;
  // A new gameweek starts a fresh draft.
  return <Builder key={`${me.data.player}:${state.data.next}`} />;
}

function Builder() {
  const { me, state, session, act, busy, say, now, trouble } = useApp();
  const router = useRouter();
  const wanted = Number(useSearchParams().get("put") ?? -1);
  const [player, s] = [me.data!, state.data!];
  const before = standing(player.squads, s.next);
  const first = !player.squads.length;
  const mine = player.squads.find((q) => q.gameweek === s.next && q.state === "sealed");
  const [kept] = useState(() => recall(player.player));
  const sealed = mine && kept?.gameweek === s.next ? kept.squad : null;
  const [saved] = useState<Squad>(() => sealed ?? { ...(before ?? START), chip: 0 });
  const [draft, setDraft] = useState<Squad>(saved);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const [book, setBook] = useState<Book | null>(null);
  const [sealing, setSealing] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [asking, setAsking] = useState(false);
  // FPL asks a new manager whether they want help building their first team.
  const [helping, setHelping] = useState(() => first && !sealed && !localStorage.getItem(HELPED));
  const c = copy.squad;
  const g = copy.guide;
  const pick = (s: Squad, toast?: string) => {
    setDraft(s);
    setStamped(false);
    if (toast) say(toast);
  };
  const doneHelping = () => {
    localStorage.setItem(HELPED, "1");
    setHelping(false);
  };

  useEffect(() => {
    let live = true;
    const who = v.addr(player.player);
    Promise.all([
      read<number | undefined>("squads", "transfers", who),
      read<number>("squads", "chips", who),
      player.vault ? read<bigint>(player.vault, "cash") : 0n,
    ])
      .then(([free, used, cash]) => live && setBook({ free: free ?? null, chips: used, cash: units(cash) }))
      .catch(() => null);
    return () => {
      live = false;
    };
  }, [player.player, player.vault, player.squads.length]);

  const rule = check(draft);
  const moves = before ? transfersFrom(draft, before) : 0;
  const waived = first || book?.free === null || draft.chip === Chip.Wildcard || draft.chip === Chip.FreeHit;
  const extra = waived ? 0 : Math.max(0, moves - (book?.free ?? moves));
  const same = useMemo(() => JSON.stringify(draft) === JSON.stringify(sealed), [draft, sealed]);
  const working = sealing || busy === "squad";

  async function lockIt() {
    if (rule || !session) return;
    setAsking(false);
    const who = v.addr(session.address);
    if (first) {
      const cash = await read<bigint>(player.vault!, "cash").catch(() => 0n);
      if (await act("squad", "door", "first_squad", [who, squadVal(draft), v.i128(cash)])) {
        say(c.bought);
        router.push("/matchday");
      }
      return;
    }
    setSealing(true);
    try {
      const salt = crypto.getRandomValues(new Uint8Array(32));
      const copyOf = await lock(draft, salt, s.deadline);
      // Kept before sending, so a lost reply can never lose the squad.
      remember(session.address, { gameweek: s.next, squad: draft, salt: btoa(String.fromCharCode(...salt)) });
      const done = await act("squad", "squads", "seal", [
        who, v.u32(s.next), v.bytes(fingerprint(session.address, s.next, draft, salt)), v.bytes(copyOf),
      ]);
      if (done) {
        setStamped(true);
        say(c.locked);
      } else if (kept) remember(session.address, kept);
    } catch (e) {
      console.error("seal", e);
      say(copy.states.wrong, true);
    } finally {
      setSealing(false);
    }
  }

  const done = same || stamped;
  return (
    <>
      <Title aside={<Countdown to={s.deadline} className="text-xl" />}>{first ? c.first : c.title}</Title>
      {first && <p className="-mt-2 mb-5 text-quiet">{DEMO_LINE}</p>}
      <Editor
        draft={draft}
        onChange={(d) => {
          setDraft(d);
          setStamped(false);
        }}
        used={book?.chips ?? 0}
        division={player.division ?? 4}
        chipsOff={first}
        free={waived ? <span className="text-base">{c.firstFree}</span> : book ? Math.max(0, book.free! - moves) : "…"}
        money={first ? book?.cash : undefined}
        stamp={done}
        facts={(id) => {
          const [is, was] = [s.live?.prices[id], s.open?.prices[id]];
          return is ? { price: price(is), move: was ? is / was - 1 : 0 } : null;
        }}
        about={(id) => <AssetFacts id={id} />}
        flag={(id) => news(s, id, trouble === "paused")?.flag ?? null}
        start={wanted >= 0 && wanted < 8 ? wanted : null}
        note={
          first ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn" onClick={() => pick(autoPick(), g.picked)}>{g.auto}</button>
              <button type="button" className="btn btn-quiet" onClick={() => setHelping(true)}>{g.help}</button>
            </div>
          ) : (
            <>
              {extra > 0 && (
                <p className="mt-3 text-center text-sm font-semibold text-loss">
                  {extra} {c.extra}: −{extra * 4}
                </p>
              )}
              {changed && !done && (
                <button type="button" className="btn btn-quiet mx-auto mt-3 flex" onClick={() => setDraft(saved)}>{c.reset}</button>
              )}
            </>
          )
        }
      >
        <div className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 mt-4 lg:bottom-6">
          <button type="button" disabled={!!rule || working || !!state.staleSince || done || !now} onClick={() => (before && moves ? setAsking(true) : lockIt())} className="btn btn-main min-h-14 w-full text-[1.0625rem] disabled:opacity-100 disabled:brightness-90 disabled:saturate-50">
            <Working on={working} text={sealing ? c.locking : c.lock}>
              <Icon name="lock" size={19} />
              {rule === 5 ? `${draft.shares.reduce((a, b) => a + b, 0) * 10}% ${c.total}` : done ? c.stamp : c.lock}
            </Working>
          </button>
        </div>
        <p className="mt-3 text-center text-sm text-quiet">
          {rule ? `${RULES[rule][0].toUpperCase()}${RULES[rule].slice(1)}.` : mine ? c.locked : first ? null : c.kept}
          <span className="block">
            {day(s.deadline)}, {zone()}
          </span>
        </p>
      </Editor>
      <Sheet open={helping} onClose={doneHelping} title={g.title}>
        <div className="grid gap-3">
          <p className="text-quiet">{g.lead}</p>
          {(Object.keys(STYLES) as (keyof typeof STYLES)[]).map((k) => (
            <button key={k} type="button" className="card flex items-center gap-3 p-4 text-left active:scale-[0.99]" onClick={() => { pick(STYLES[k], g.chose(g.styles[k][0])); doneHelping(); }}>
              <span className="flex -space-x-2">
                {STYLES[k].starters.map((a) => <Logo key={a} id={a} size={28} className="ring-2 ring-card" />)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="num block text-lg font-bold">{g.styles[k][0]}</span>
                <span className="block text-sm text-quiet">{g.styles[k][1]}</span>
              </span>
            </button>
          ))}
          <button type="button" className="btn" onClick={() => { pick(autoPick(), g.picked); doneHelping(); }}>{g.auto}</button>
          <button type="button" className="btn btn-quiet" onClick={doneHelping}>{g.solo}</button>
        </div>
      </Sheet>
      <Sheet open={asking} onClose={() => setAsking(false)} title={c.confirm}>
        {before && (
          <div className="grid gap-5">
            <div className="grid grid-cols-2 gap-3">
              {([[c.goingOut, before.starters, draft.starters], [c.comingIn, draft.starters, before.starters]] as const).map(([title, from, to]) => (
                <div key={title}>
                  <p className="mb-2 font-semibold">{title}</p>
                  <ul className="grid gap-2">
                    {from.filter((a) => !to.includes(a)).map((a) => (
                      <li key={a} className="flex min-h-14 items-center gap-2.5 rounded-2xl bg-line px-3">
                        <Logo id={a} size={32} />
                        <span className="num text-lg font-bold">{ASSETS[a].code}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="flex items-center justify-between font-semibold">
              {c.cost}
              <span className={`num text-xl font-bold ${extra ? "text-loss" : ""}`}>{extra ? `−${extra * 4}` : c.noCost}</span>
            </p>
            <button type="button" className="btn btn-main min-h-14" onClick={lockIt}>{c.lock}</button>
          </div>
        )}
      </Sheet>
    </>
  );
}
