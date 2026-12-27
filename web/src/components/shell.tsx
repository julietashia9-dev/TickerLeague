"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { brand } from "@/config/brand";
import { copy, DEMO_LINE, DIVISIONS, REAL } from "@/copy";
import { useApp } from "@/lib/app";
import { day } from "@/lib/words";
import { Help } from "./help";
import { WhatsNew } from "./whats-new";
import { Icon, type IconName } from "./icons";
import { SeasonGate } from "./season-end";
import { MiniTable } from "./table";
import { Countdown, Sheet } from "./ui";

const TABS: [string, keyof typeof copy.tabs][] = [
  ["/matchday", "matchday"], ["/squad", "squad"], ["/table", "table"], ["/following", "following"], ["/me", "me"],
];
const MORE: [string, keyof typeof copy.more, IconName][] = [
  ["/status", "status", "star"], ["/stats", "stats", "chip"], ["/calendar", "calendar", "bell"], ["/divisions", "divisions", "steps"], ["/leagues", "leagues", "trophy"], ["/replay", "replay", "replay"],
  ["/rules", "rules", "book"], ["/proof", "proof", "proof"], ["/settings", "settings", "cog"],
];
/** These stand alone, without the tabs. */
const BARE = ["/", "/signin", "/name"];

export function Badge({ division }: { division: number }) {
  const [open, setOpen] = useState(false);
  const real = division < 2;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`num inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-3.5 text-[1.0625rem] font-bold ${real ? "border-solid border-gold bg-gold/15" : "border-dashed border-quiet/50"}`}
      >
        {DIVISIONS[division]}
        {real && <span className="rounded-full bg-gold px-2 py-0.5 text-xs text-ink">{REAL}</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={DIVISIONS[division]}>
        <p className="text-quiet">{real ? "Everything here is bought with the managers’ own money." : DEMO_LINE}</p>
        <Link href="/divisions" onClick={() => setOpen(false)} className="btn mt-5 w-full">
          {copy.welcome.divisions}
        </Link>
      </Sheet>
    </>
  );
}

export const Mark = () => (
  <span className="num inline-flex min-h-11 items-center gap-2 text-[1.375rem] font-extrabold leading-none">
    {/* eslint-disable-next-line @next/next/no-img-element -- a small vector, nothing to optimise */}
    <img src="/logo.svg" width={32} height={32} alt="" />
    {brand.name}
  </span>
);

function Notices() {
  const { state, note, now, trouble } = useApp();
  return (
    <>
      {state.staleSince && (
        <p role="status" className="mb-4 rounded-2xl bg-line px-4 py-3 text-sm">
          {copy.states.offline} {day(state.staleSince / 1000)}.
        </p>
      )}
      {trouble && <p role="status" className="mb-4 rounded-2xl bg-flare/20 px-4 py-3 text-sm font-medium">{copy.states[trouble]}</p>}
      {note && now > 0 && (
        <p
          role="alert"
          className={`rise fixed inset-x-4 bottom-28 z-50 mx-auto max-w-md rounded-2xl px-5 py-4 text-center text-[0.9375rem] font-medium shadow-2xl lg:bottom-8 ${note.bad ? "bg-ink text-chalk ring-2 ring-flare" : "bg-brand text-ink"}`}
        >
          {note.text}
        </p>
      )}
    </>
  );
}

function RailLink({ href, icon, text, on }: { href: string; icon: IconName; text: string; on: boolean }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-full px-4 text-[0.9375rem] font-medium transition-[background,box-shadow] duration-200 ${on ? "bg-card font-semibold shadow-lift" : "text-quiet hover:text-text"}`}
    >
      <Icon name={icon} size={20} className={on ? "text-gain" : ""} />
      <span className="flex-1">{text}</span>
      {on && <Icon name="go" size={16} className="text-quiet" />}
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { me, state } = useApp();
  const [more, setMore] = useState(false);
  if (BARE.includes(path)) {
    return (
      <>
        {children}
        <Notices />
      </>
    );
  }
  const division = me.data?.division ?? 4;
  return (
    <div className="mx-auto lg:grid lg:max-w-[88rem] lg:grid-cols-[15rem_minmax(0,1fr)_19rem] lg:gap-5 lg:px-5">
      <nav aria-label="Main" className="sticky top-0 hidden h-dvh flex-col py-7 lg:flex">
        <Link href="/" className="mb-8 px-3">
          <Mark />
        </Link>
        <div className="space-y-1">
          {TABS.map(([href, k]) => (
            <RailLink key={href} href={href} icon={k} text={copy.tabs[k]} on={path.startsWith(href)} />
          ))}
        </div>
        <div className="mt-6 space-y-1 border-t border-line pt-6">
          {MORE.map(([href, k, icon]) => (
            <RailLink key={href} href={href} icon={icon} text={copy.more[k]} on={path.startsWith(href)} />
          ))}
        </div>
      </nav>

      <main className="min-h-dvh px-4 pb-32 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 lg:my-3 lg:rounded-[32px] lg:bg-sheet lg:px-8 lg:pb-12 lg:pt-6 lg:ring-1 lg:ring-line">
        <div className="mx-auto max-w-[44rem]">
          <div className="mb-5 flex items-center justify-between">
            <Badge division={division} />
            <span className="flex gap-2">
              <Help />
              <button type="button" onClick={() => setMore(true)} aria-label="More" className="grid size-11 place-items-center rounded-full bg-card shadow-lift lg:hidden">
                <Icon name="more" />
              </button>
            </span>
          </div>
          <SeasonGate />
          <WhatsNew />
          <Notices />
          {children}
        </div>
      </main>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto py-7 lg:flex">
        <div className="card p-5">
          <p className="label">{copy.matchday.next}</p>
          <Countdown to={state.data?.deadline ?? 0} className="mt-1 text-[2rem] leading-none" />
          <p className="mt-2 text-sm text-quiet">{state.data && day(state.data.deadline)}</p>
        </div>
        <MiniTable />
      </aside>

      <nav aria-label="Main" className="glass fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-full bg-card/85 px-2 shadow-float backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {TABS.map(([href, k]) => {
            const on = path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${on ? "" : "text-quiet"}`}>
                <Icon name={k} size={24} className={on ? "text-gain" : ""} />
                {copy.tabs[k]}
              </Link>
            );
          })}
        </div>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} title={brand.name}>
        <div className="grid grid-cols-2 gap-3">
          {MORE.map(([href, k, icon]) => (
            <Link key={href} href={href} onClick={() => setMore(false)} className="card flex min-h-20 flex-col justify-between p-4 font-semibold">
              <Icon name={icon} className="text-gain" />
              <span className="mt-3">{copy.more[k]}</span>
            </Link>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
