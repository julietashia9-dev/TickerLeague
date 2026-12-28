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
import { Icon } from "./icons";
import { Logotype } from "./logotype";
import { Pitch, Points } from "./pitch";
import { PlayersForm } from "./player-card";
import { firstStop } from "./sign-in";
import { SlideButton } from "./slide-button";
import { SwapWord } from "./swap-word";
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

      <section className="relative isolate flex min-h-[calc(100svh-6rem)] flex-col pb-10 pt-6 sm:min-h-[calc(100svh-7rem)] sm:pb-14 sm:pt-4">
        <div className="relative -z-10 aspect-[1.050] max-h-[52svh] [mask-image:linear-gradient(#000_72%,transparent)] sm:aspect-auto sm:max-h-none sm:min-h-[20rem] sm:flex-1">
          <Image src="/art/hero-pitch.webp" alt="" fill priority sizes="(min-width: 1216px) 73rem, 100vw" className="rounded-t-[32px] object-cover object-[52%_50%] sm:rounded-t-[44px] lg:object-[50%_28%]" />
        </div>
        <div className="-mt-[clamp(2.250rem,8vw,6rem)] flex flex-1 flex-col gap-x-8 px-1 sm:flex-none sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:px-10">
          <h1 className="text-[clamp(1.625rem,8.200vw,4rem)] font-semibold leading-[1.05] lg:text-[clamp(2.750rem,4.700vw,4.250rem)]">
            {w.title.map((line, i) => (
              <span key={line} className={`rise block whitespace-nowrap ${i === 1 ? "text-soft" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
                {i === w.title.length - 1 ? <span className="mark">{line}</span> : line}
                {i === 0 && <> <SwapWord words={w.five} /></>}
              </span>
            ))}
          </h1>
          <div className="flex flex-1 flex-col lg:block lg:flex-none lg:pb-2">
            <p className="mt-5 text-lg text-quiet sm:text-xl lg:mt-0">{w.lead}</p>
            <div className="mt-auto flex gap-2 pt-8 sm:mt-0 sm:gap-3 lg:pt-6">
              <button type="button" disabled={busy} onClick={play} className="btn btn-main hero-btn min-h-14 sm:!pl-8 sm:text-[1.0625rem]">
                <Working on={busy}>{w.start}</Working>
              </button>
              <Link href="/replay?watch=1" className="btn hero-btn min-h-14">
                <Icon name="replay" size={19} />
                {w.watch}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-10 overflow-hidden rounded-[28px] bg-ink text-chalk shadow-lift sm:mt-16 sm:rounded-[36px] lg:grid lg:grid-cols-[0.550fr_1fr]">
        <Pitch
          squad={SHOWN}
          className="min-h-[26rem] sm:min-h-[36rem] sm:[&_.drop]:[zoom:1.250] lg:order-2"
          under={(_, i) => (now ? <Points n={now.each[i]} /> : copy.matchday.livePrice)}
        />
        <div className="flex items-center justify-between px-5 py-5 lg:flex-col lg:items-start lg:justify-end lg:p-10">
          <p className="text-sm text-chalk/75 lg:text-lg">{copy.matchday.next}</p>
          <Countdown to={s?.deadline ?? 0} className="text-2xl !text-chalk lg:mt-2 lg:text-[2.750rem]" />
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
