"use client";
import Image from "next/image";
import Link from "next/link";
import { copy, DIVISIONS, REAL } from "@/copy";
import { ASSETS } from "@/game/assets";
import type { Squad } from "@/game/squad";
import { useApp } from "@/lib/app";
import { liveScore } from "@/lib/live";
import { percent, price, tone } from "@/lib/words";
import { Footer } from "./footer";
import { Icon } from "./icons";
import { Logotype } from "./logotype";
import { Pitch, Points } from "./pitch";
import { Logo } from "./shirt";
import { Countdown } from "./ui";

const SHOWN: Squad = { starters: [6, 7, 4, 3, 0], shares: [2, 3, 1, 2, 2], bench: [5, 1], captain: 7, vice: 6, chip: 0 };

export function Welcome() {
  const { state, session } = useApp();
  const s = state.data;
  const now = liveScore(s, SHOWN);
  const w = copy.welcome;
  return (
    <div className="mx-auto max-w-[76rem] px-4 pb-6 sm:px-6">
      <header className="flex h-20 items-center justify-between">
        <Logotype />
        <Link href={session ? "/matchday" : "/signin"} className="btn min-h-11 px-5">
          {w.play}
        </Link>
      </header>

      <section className="grid items-center gap-8 rounded-[36px] bg-sheet p-3 shadow-lift lg:grid-cols-[1fr_1.05fr] lg:gap-4">
        <div className="min-w-0 px-3 pb-2 pt-6 sm:px-8 lg:py-12 lg:pl-12">
          <h1 className="text-[clamp(1.875rem,9vw,3.500rem)] font-semibold leading-[1.04]">
            {w.title.map((line, i) => (
              <span key={line} className={`rise block ${i === 1 ? "text-soft" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
                {i === w.title.length - 1 ? <span className="mark">{line}</span> : line}
              </span>
            ))}
          </h1>
          <p className="mt-4 text-lg text-quiet sm:mt-6 sm:text-xl">{w.lead}</p>
          <div className="mt-6 flex gap-2 sm:mt-8 sm:gap-3">
            <Link href={session ? "/squad" : "/signin"} className="btn btn-main min-h-14 max-sm:flex-1 max-sm:!pl-3 max-sm:!pr-12 max-sm:text-[0.9375rem] sm:text-[1.0625rem]">
              {w.play}
            </Link>
            <Link href="/replay?watch=1" className="btn min-h-14 max-sm:flex-1 max-sm:px-2 max-sm:text-[0.9375rem]">
              <Icon name="replay" size={19} className="max-sm:hidden" />
              {w.watch}
            </Link>
          </div>
        </div>
        <div className="overflow-hidden rounded-[28px]">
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

      <section className="mt-14">
        <h2 className="text-[1.75rem] font-semibold">{w.movers}</h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ASSETS.map((a) => {
            const [open, live] = [s?.open?.prices[a.id], s?.live?.prices[a.id]];
            const move = open && live ? live / open - 1 : 0;
            return (
              <li key={a.id}>
                <Link href={`/asset/${a.code.toLowerCase()}`} className="card flex items-center gap-3 p-3.5 transition-transform hover:-translate-y-0.5">
                  <Logo id={a.id} size={40} />
                  <span className="min-w-0">
                    <span className="num block truncate text-lg font-bold leading-tight">{a.code}</span>
                    <span className="num block text-sm text-quiet">{live ? price(live) : "…"}</span>
                    <span className={`num block text-sm font-semibold ${tone(move)}`}>{live ? percent(move) : "…"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-14 grid gap-8 lg:grid-cols-[20rem_1fr]">
        <div>
          <h2 className="text-[1.75rem] font-semibold">{w.climb}</h2>
          <p className="mt-3 max-w-[36ch] text-quiet">{w.climbLead}</p>
          <Link href="/divisions" className="btn mt-6">
            {w.divisions}
          </Link>
          <Image src="/art/hero-pitch.webp" alt="" width={1200} height={675} sizes="(min-width: 1024px) 20rem, 100vw" className="mt-8 rounded-[24px] border-[6px] border-card shadow-float" />
        </div>
        <ol className="space-y-2">
          {DIVISIONS.map((name, i) => (
            <li
              key={name}
              className={`num flex min-h-14 whitespace-nowrap items-center justify-between rounded-2xl border-2 px-5 text-xl font-bold ${i < 2 ? "border-gold bg-gold/12" : "border-dashed border-quiet/35"}`}
              style={{ marginInline: `${(4 - i) * 2.5}%` }}
            >
              {name}
              {i < 2 && <span className="font-sans text-xs font-semibold text-goldtext">{REAL}</span>}
            </li>
          ))}
        </ol>
      </section>

      <Footer />
    </div>
  );
}
