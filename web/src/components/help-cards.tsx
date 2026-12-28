"use client";
/** The help deck's pictures: small live mock-ups of the app, each with a finger or an arrow showing what to do. */
import { useEffect, useState } from "react";
import { copy } from "@/copy";
import { Logo, Shirt } from "./shirt";

/**
 * Counts 0 to count − 1 every `ms`, holds the last frame for `hold` ticks, then starts again.
 * Stopped, it rests on the last frame, so reduced motion and the cards underneath show the end of the story.
 */
function useStep(live: boolean, count: number, ms: number, hold = 4) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setTick((n) => (n + 1) % (count + hold)), ms);
    return () => {
      clearInterval(t);
      setTick(0);
    };
  }, [live, count, ms, hold]);
  return live ? Math.min(tick, count - 1) : count - 1;
}

/** A fingertip: a soft white dot with a ring that pulses where it presses. */
function Finger({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span aria-hidden className={`hd-finger pointer-events-none absolute z-20 ${className}`} style={style}>
      <span className="hd-ring" />
    </span>
  );
}

/** A hand-drawn dashed arrow on a 100 × 100 box, stretched over the picture. */
function Arrow({ d, tip, className = "" }: { d: string; tip: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={`pointer-events-none absolute inset-0 z-10 size-full ${className}`}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.2" strokeDasharray="5 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="hd-dash" />
      <path d={tip} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const frame = "relative h-[15.25rem] overflow-hidden rounded-[18px]";

/** 1. A shirt is held on the bench and dragged into the empty slot up front, where it snaps in. */
function PickFive() {
  const slot = (left: string, top: number, id: number | null) => (
    <span className="absolute -translate-x-1/2" style={{ left, top }}>
      {id === null ? <span className="block size-11 rounded-full border-2 border-dashed border-chalk/55" /> : <Shirt id={id} size={44} />}
    </span>
  );
  return (
    <div className={`${frame} pitch`}>
      {slot("32%", 12, 7)}
      {slot("68%", 12, null)}
      {slot("50%", 70, 4)}
      {slot("50%", 128, 2)}
      {slot("50%", 186, 0)}
      <span className="absolute -translate-x-1/2" style={{ left: "16%", top: 186 }}>
        <span className="block size-11 rounded-full border-2 border-dashed border-chalk/35" />
      </span>
      <span className="hd-move absolute z-20" style={{ "--fx": "16%", "--fy": "186px", "--tx": "68%", "--ty": "12px" } as React.CSSProperties}>
        <Shirt id={6} size={44} />
      </span>
      <Finger className="hd-carry" style={{ "--fx": "16%", "--fy": "186px", "--tx": "68%", "--ty": "12px" } as React.CSSProperties} />
      <Arrow className="text-chalk/70" d="M 18 74 C 22 32, 40 14, 61 13" tip="M 56 8 L 62 13 L 56 18" />
    </div>
  );
}

/** 2. XLM rises 1% with a fifth of the money on it, and a point pops up. */
function Prices({ live }: { live: boolean }) {
  const step = useStep(live, 11, 260);
  const price = 0.24 * (1 + step / 1000);
  const line = Array.from({ length: step + 1 }, (_, i) => `${(i / 10) * 100},${58 - i * 5 + (i % 3) * 4}`).join(" ");
  return (
    <div className={`${frame} grid content-center gap-4 bg-line px-5`}>
      <div className="flex items-center gap-3">
        <Logo id={6} size={40} />
        <span className="flex-1">
          <span className="block font-head text-xl leading-none">XLM</span>
          <span className="text-xs font-semibold text-quiet">{copy.help.mock.share}</span>
        </span>
        <span className="text-right">
          <span className="num block text-xl font-bold">${price.toFixed(4)}</span>
          <span className="num text-sm font-semibold text-gain">+{(step / 10).toFixed(1)}%</span>
        </span>
      </div>
      <svg aria-hidden viewBox="0 0 100 64" preserveAspectRatio="none" className="h-24 w-full overflow-visible">
        <polyline points={line} fill="none" stroke="var(--gain)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {step === 10 && (
        <span key={live ? "on" : "off"} className="hd-pop num absolute bottom-4 right-5 rounded-full bg-gain px-3 py-1 text-sm font-extrabold text-ink">
          +1.0 pts
        </span>
      )}
    </div>
  );
}

/** 3. The clock runs down to Sunday 18:00 UTC and the Locked stamp lands. */
function Lock({ live }: { live: boolean }) {
  const step = useStep(live, 7, 600, 5);
  const left = Math.max(0, 5 - step);
  return (
    <div className={`${frame} pitch grid place-items-center text-chalk`}>
      <div className="text-center">
        <p className="text-sm font-semibold text-chalk/70">{copy.help.mock.deadline}</p>
        <p className="num mt-1 font-head text-5xl leading-none">00:00:0{left}</p>
      </div>
      {left === 0 && (
        <span key={live ? "on" : "off"} className="stamp num absolute bottom-6 left-1/2 inline-flex -translate-x-1/2 -rotate-[8deg] items-center gap-1.5 rounded-xl border-[3px] border-brand bg-ink/85 px-3 py-1.5 text-lg font-extrabold text-brand">
          {copy.squad.stamp}
        </span>
      )}
    </div>
  );
}

/** 4. Matchday plays the locked squad while Squad changes next week's. */
function TwoWeeks({ live }: { live: boolean }) {
  const step = useStep(live, 14, 300, 6);
  const phone = (title: string, sub: string, body: React.ReactNode) => (
    <div className="flex w-[42%] flex-col overflow-hidden rounded-[16px] border-[3px] border-ink bg-card shadow-lift">
      <div className="bg-ink px-2 py-1.5 text-chalk">
        <p className="text-[0.6875rem] font-bold leading-tight">{title}</p>
        <p className="text-[0.625rem] leading-tight text-chalk/70">{sub}</p>
      </div>
      <div className="pitch relative grid flex-1 place-items-center">{body}</div>
    </div>
  );
  return (
    <div className={`${frame} flex items-stretch justify-between bg-line p-3`}>
      {phone(copy.help.mock.now, copy.help.mock.playing, (
        <span className="grid justify-items-center gap-1">
          <Shirt id={7} size={50} />
          <span className="num rounded bg-ink px-1.5 text-xs font-bold text-chalk">+{(2 + step * 0.1).toFixed(1)} pts</span>
        </span>
      ))}
      <Arrow className="text-quiet" d="M 44 50 C 48 42, 52 42, 56 50" tip="M 52 46 L 56 50 L 52 54" />
      {phone(copy.help.mock.next, copy.help.mock.changing, (
        <span className="relative grid size-[50px] place-items-center">
          <span className="hd-out absolute"><Shirt id={6} size={50} /></span>
          <span className="hd-in absolute"><Shirt id={7} size={50} /></span>
          <Finger className="hd-tap left-1/2 top-1/2" />
        </span>
      ))}
    </div>
  );
}

/** 5. Your row climbs a league of 20 into the green places; the bottom six are red. */
function Table({ live }: { live: boolean }) {
  const step = useStep(live, 11, 280, 6);
  const at = 12 - step;
  const row = 9.4;
  return (
    <div className={`${frame} bg-line px-5 py-2.5`}>
      <div className="relative" style={{ height: row * 20 }}>
        {Array.from({ length: 20 }, (_, i) => (
          <span
            key={i}
            className={`absolute left-0 right-8 rounded-full ${i < 3 ? "bg-gain/45" : i >= 14 ? "bg-loss/35" : "bg-quiet/20"}`}
            style={{ top: i * row + 2, height: row - 4 }}
          />
        ))}
        <span className="absolute right-0 top-0 text-xs font-bold text-gain">↑ 3</span>
        <span className="absolute bottom-0 right-0 text-xs font-bold text-loss">↓ 6</span>
        <span
          className="num absolute -left-1 right-7 flex items-center rounded-full bg-ink px-2 text-[0.625rem] font-bold leading-none text-chalk shadow-lift transition-[top] duration-300 ease-out"
          style={{ top: at * row - 2, height: row + 4 }}
        >
          {at + 1} · {copy.help.mock.you}
        </span>
      </div>
    </div>
  );
}

/** 6. Behind my squad counts up while a finger presses Fund Squad. */
function Money({ live }: { live: boolean }) {
  const step = useStep(live, 16, 140, 10);
  const value = 1000 + (42.18 * step) / 15;
  const [whole, cents] = value.toFixed(2).split(".");
  return (
    <div className={`${frame} grid content-center gap-3 bg-line px-4`}>
      <div className="rounded-[20px] bg-ink px-4 py-3.5 text-chalk">
        <p className="text-xs text-chalk/70">{copy.me.own}</p>
        <p className="num mt-1 leading-none">
          <span className="align-top text-sm font-bold">$</span>
          <span className="text-3xl font-extrabold tracking-tight">{Number(whole).toLocaleString("en-US")}</span>
          <span className="text-lg font-bold">.{cents}</span>
        </p>
      </div>
      <div className="relative mx-auto flex flex-col items-center gap-1">
        <span className="hd-pulse grid size-12 place-items-center rounded-full bg-ink text-chalk">
          <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
        </span>
        <span className="text-xs font-semibold">{copy.me.put}</span>
        <Finger className="hd-tap" style={{ left: "78%", top: 40 }} />
      </div>
    </div>
  );
}

/** 7. A league code is shared and a friend's row arrives. */
function Friends({ live }: { live: boolean }) {
  const step = useStep(live, 6, 500, 5);
  const rows: [string, string][] = [[copy.help.mock.you, "+12.4"], ...(step >= 3 ? ([[copy.help.mock.friend, "+9.8"]] as [string, string][]) : [])];
  return (
    <div className={`${frame} grid content-center gap-3 bg-line px-5`}>
      <div className="relative flex items-center justify-between rounded-full bg-card px-4 py-2.5 shadow-lift">
        <span className="num font-head text-2xl tracking-[0.18em]">TKL4X9</span>
        <span className="relative rounded-full bg-gain px-3 py-1.5 text-xs font-bold text-ink">
          {copy.help.mock.shareCode}
          <Finger className="hd-tap" style={{ left: "85%", top: "95%" }} />
        </span>
      </div>
      <ul className="grid gap-1.5">
        {rows.map(([name, pts], i) => (
          <li key={name} className={`num flex items-center justify-between rounded-xl bg-card px-3 py-2 text-sm font-semibold ${i === 1 ? "hd-arrive" : ""}`}>
            <span>{i + 1}. {name}</span>
            <span className="text-gain">{pts}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The cards in order, with the part of Rules each one opens in full. */
export const CARDS: { id: string; rule: string; Mock: (p: { live: boolean }) => React.ReactNode }[] = [
  { id: "pick", rule: "squad", Mock: PickFive },
  { id: "points", rule: "scoring", Mock: Prices },
  { id: "lock", rule: "deadline", Mock: Lock },
  { id: "weeks", rule: "deadline", Mock: TwoWeeks },
  { id: "table", rule: "divisions", Mock: Table },
  { id: "money", rule: "money", Mock: Money },
  { id: "friends", rule: "leagues", Mock: Friends },
];
