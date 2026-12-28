"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copy, DIVISIONS, explain } from "@/copy";
import type { Squad } from "@/game/squad";
import { useApp } from "@/lib/app";
import { liveScore } from "@/lib/live";
import { lookForPasskey } from "@/lib/passkey";
import { DivisionBar } from "./division-bar";
import { Footer } from "./footer";
import { Glitch } from "./glitch";
import { Icon } from "./icons";
import { Logotype } from "./logotype";
import { Pitch, Points } from "./pitch";
import { PlayersForm } from "./player-card";
import { firstStop } from "./sign-in";
import { SlideButton } from "./slide-button";
import { Countdown, Working } from "./ui";
import { WelcomeBack } from "./welcome-back";

const SHOWN: Squad = { starters: [6, 7, 4, 3, 0], shares: [2, 3, 1, 2, 2], bench: [5, 1], captain: 7, vice: 6, chip: 0 };

export function Welcome() {
  const { state, session, setSession, say } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const s = state.data;
  const now = liveScore(s, SHOWN);
  const w = copy.welcome;
  useEffect(() => {
    if (session === null) delete document.documentElement.dataset.back;
  }, [session]);
  /** A phone that holds a passkey goes straight in. Anyone else gets the sign-in screen. */
  async function play() {
    setBusy(true);
    try {
      const held = await lookForPasskey();
      if (!held) return router.push("/signin");
      const found = await (await import("@/lib/wallet")).openWith(held);
      const next = await firstStop(found);
      setSession(found);
      router.push(next);
    } catch (e) {
      say(explain(e), true);
      router.push("/signin");
    }
  }
  if (session && !busy) return <WelcomeBack session={session} />;
  return (
    <div className="landing">
    <div className="mx-auto max-w-[76rem] px-4 sm:px-6">
      <header className="flex h-24 items-center justify-between sm:h-28">
        <Logotype />
        <SlideButton busy={busy} onClick={play}>{w.play}</SlideButton>
      </header>

      <section className="grid gap-6 rounded-[36px] bg-sheet p-2.5 shadow-lift lg:grid-cols-[1fr_1.05fr] lg:gap-4">
        <div className="relative isolate flex min-w-0 flex-col justify-end px-2 pb-3 pt-[clamp(9.500rem,43vw,17rem)] sm:px-8 lg:pb-10 lg:pl-12 lg:pr-0 lg:pt-[15rem]">
          <Image src="/art/hero-pitch.webp" alt="" width={1200} height={675} priority sizes="(min-width: 1024px) 36rem, 100vw" className="absolute inset-x-0 top-0 -z-10 h-[clamp(12.500rem,56vw,22rem)] w-full rounded-t-[28px] object-cover object-[55%_60%] [mask-image:linear-gradient(#000_48%,transparent_94%)] lg:h-[22rem]" />
          <h1 className="text-[clamp(1.625rem,7.700vw,3.500rem)] font-semibold leading-[1.05] lg:text-[clamp(1.875rem,3.200vw,2.875rem)]">
            {w.title.map((line, i) => (
              <span key={line} className={`rise block ${i === 1 ? "text-soft" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
                {i === w.title.length - 1 ? <span className="mark">{line}</span> : line}
                {i === 0 && <> <Glitch words={w.five} /></>}
              </span>
            ))}
          </h1>
          <p className="mt-4 text-lg text-quiet sm:mt-6 sm:text-xl">{w.lead}</p>
          <div className="mt-6 flex gap-2 sm:mt-8 sm:gap-3">
            <button type="button" disabled={busy} onClick={play} className="btn btn-main hero-btn min-h-14 sm:!pl-8 sm:text-[1.0625rem]">
              <Working on={busy}>{w.start}</Working>
            </button>
            <Link href="/replay?watch=1" className="btn hero-btn min-h-14">
              <Icon name="replay" size={19} />
              {w.watch}
            </Link>
          </div>
        </div>
        <div className="overflow-hidden rounded-[28px] bg-ink">
          <Pitch
            squad={SHOWN}
            size={66}
            className="min-h-[22rem] sm:min-h-[32rem]"
            under={(_, i) => (now ? <Points n={now.each[i]} /> : copy.matchday.livePrice)}
          />
          <div className="flex items-center justify-between bg-ink px-5 py-4 text-chalk">
            <p className="text-sm text-chalk/75">{copy.matchday.next}</p>
            <Countdown to={s?.deadline ?? 0} className="text-2xl !text-chalk" />
          </div>
        </div>
      </section>

      <div className="mt-14 sm:mt-20">
        <PlayersForm />
      </div>

      <section className="mt-16 sm:mt-24">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="font-head text-[2.75rem] leading-[0.95] tracking-normal sm:text-[4.500rem]">{w.climb[0]}<br />{w.climb[1]}</h2>
          <div className="max-w-[34ch] sm:pb-1.5">
            <p className="text-quiet">{w.climbLead}</p>
            <Link href="/divisions" className="mt-1 inline-flex min-h-11 items-center gap-1.5 font-semibold underline-offset-4 hover:underline">{w.divisions}<Icon name="go" size={16} /></Link>
          </div>
        </div>
        <ol className="mt-9 space-y-6 sm:mt-14 sm:space-y-9">
          {DIVISIONS.map((name, d) => <li key={name}><DivisionBar division={d} href="/divisions" /></li>)}
        </ol>
      </section>

    </div>
      <Footer onPlay={play} busy={busy} />
    </div>
  );
}
