"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copy, DIVISIONS } from "@/copy";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { v } from "@/lib/chain";
import type { Entry, Player, State } from "@/lib/service";
import { ordinal, percent } from "@/lib/words";
import { share } from "./matchday";
import { Icon } from "./icons";
import { badges } from "./me";
import { Offer } from "./offer";
import { Empty, Sheet, Title, Wait } from "./ui";

const SEEN = "season-seen";
/** The last season that has really ended for this player. */
export const ended = (p: Player | null | undefined, s: State | null | undefined): Entry | undefined =>
  p && s ? p.entries.find((e) => e.season > 0 && (e.season < s.season || (e.season === s.season && !s.playing))) : undefined;
const openOffer = (p: Player, now: number) => p.offers.find((o) => o.answer === null && o.until > now);

/** The first thing a player sees after a season, wherever they open the app. */
export function SeasonGate() {
  const { me, state, now } = useApp();
  const router = useRouter();
  const over = ended(me.data, state.data);
  const offer = me.data && now ? openOffer(me.data, now) : undefined;
  const key = me.data && (offer ? `o${offer.season}` : over ? `s${over.season}` : null);
  useEffect(() => {
    if (!key || localStorage.getItem(`${SEEN}:${me.data!.player}`) === key) return;
    localStorage.setItem(`${SEEN}:${me.data!.player}`, key);
    router.push("/season-end");
  }, [key, me.data, router]);
  return null;
}

export function SeasonEnd() {
  const { me, state, act, busy, now, say, session } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState<boolean | null>(null);
  const c = copy.seasonEnd;
  if (session !== null && me.data === undefined && me.staleSince === null) return <Wait on={me} />;
  const e = ended(me.data, state.data);
  if (!me.data || !e) return <><Title back="/matchday">{c.title}</Title><Empty text={c.none} go={copy.tabs.matchday} href="/matchday" icon="trophy" /></>;
  const move = me.data.moves.find((m) => m.season === e.season);
  const offer = openOffer(me.data, now);
  const won = badges([e], () => true);
  const answer = async (yes: boolean) => {
    if (!(await act("offer", "league", "answer_offer", [v.addr(me.data!.player), v.bool(yes)]))) return;
    setOpen(false);
    if (yes) router.push("/go-real");
    else say(c.later);
  };
  return (
    <>
      <Title back="/matchday">{c.title}</Title>
      <div className="pitch rise rounded-[30px] px-6 py-12 text-center text-chalk shadow-lift">
        <p className="text-chalk/85">{DIVISIONS[e.division]}</p>
        <p className="num text-[7rem] font-extrabold leading-[0.9]">{ordinal(e.place)}</p>
        <p className="num mt-2 text-2xl font-bold">{signed(e.points / 10)} · {percent(e.ret)}</p>
        <p className="stamp num mt-6 inline-flex items-center gap-2 rounded-xl border-[3px] border-brand bg-ink/85 px-4 py-2 text-2xl font-extrabold text-brand">
          {move && <Icon name={move.up ? "up" : "down"} />}
          {move ? (move.up ? c.up : c.down) : c.stay}
        </p>
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-2">
        {won.map((b) => <li key={b} className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-semibold shadow-lift"><Icon name="trophy" size={17} className="text-gain" />{b}</li>)}
      </ul>
      <div className="mt-6 grid gap-3">
        {offer && <button type="button" className="btn btn-gold min-h-14" onClick={() => setOpen(true)}>{copy.offer.title}</button>}
        <button type="button" className="btn btn-main min-h-14" onClick={() => router.push("/matchday")}>{c.go}</button>
        <button type="button" className="btn" onClick={() => share(`${me.data!.name}: ${ordinal(e.place)}, ${DIVISIONS[e.division]}.`, say)}><Icon name="share" size={18} />{c.share}</button>
      </div>
      <Sheet open={!!offer && open !== false} onClose={() => setOpen(false)} title={copy.offer.title}>
        <Offer place={e.place} busy={!!busy} onGo={() => answer(true)} onStay={() => answer(false)} />
      </Sheet>
    </>
  );
}
