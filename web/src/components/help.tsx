"use client";
/** The “?” on every screen: how the game works, as a deck of cards, starting at the card for this screen. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { copy } from "@/copy";
import { CARDS } from "./help-cards";
import { Icon } from "./icons";
import { Sheet } from "./ui";

/** Which card each screen opens at, by the start of its address. */
const START: [string, number][] = [
  ["/squad", 0],
  ["/matchday", 1],
  ["/result", 1],
  ["/status", 1],
  ["/stats", 1],
  ["/asset", 1],
  ["/calendar", 2],
  ["/history", 3],
  ["/table", 4],
  ["/divisions", 4],
  ["/season-end", 4],
  ["/replay", 4],
  ["/me", 5],
  ["/add-money", 5],
  ["/go-real", 5],
  ["/proof", 5],
  ["/leagues", 6],
  ["/overall", 6],
  ["/following", 6],
  ["/followers", 6],
  ["/manager", 6],
];

const SWIPE = 80;
const h = copy.help;

function Deck({ start, onClose }: { start: number; onClose: () => void }) {
  const [at, setAt] = useState(start);
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState<"next" | "back" | null>(null);
  const [dx, setDx] = useState(0);
  const [still, setStill] = useState(false);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const t = setTimeout(() => setStill(m.matches), 0);
    return () => clearTimeout(t);
  }, []);
  const n = CARDS.length;
  const card = CARDS[at];
  const text = h.cards[at];

  function go(kind: "next" | "back") {
    if (leaving) return;
    setLeaving(kind);
    setTimeout(() => {
      setAt((i) => (i + (kind === "next" ? 1 : n - 1)) % n);
      setLeaving(null);
      setFlipped(false);
      setDx(0);
    }, still ? 0 : 260);
  }
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("a,button")) return;
    drag.current = { x: e.clientX, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const x = e.clientX - d.x;
    if (Math.abs(x) > 6) d.moved = true;
    setDx(x);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      setFlipped((f) => !f);
      setDx(0);
      return;
    }
    if (dx < -SWIPE) go("next");
    else if (dx > SWIPE) go("back");
    else setDx(0);
  };

  return (
    <div className="grid gap-4">
      <div className="hd-stack">
        {[2, 1].map((d) => (
          <div key={d} aria-hidden className="hd-card hd-under" style={{ "--d": d } as React.CSSProperties} />
        ))}
        <div
          key={at}
          role="group"
          aria-roledescription={h.card}
          aria-label={`${at + 1} ${h.of} ${n}: ${text[0]}`}
          tabIndex={0}
          className={`hd-card hd-top ${leaving ? `is-${leaving}` : ""} ${dx ? "is-dragging" : ""}`}
          style={dx && !leaving ? { transform: `translateX(${dx}px) rotate(${dx / 20}deg)` } : undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            drag.current = null;
            setDx(0);
          }}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setFlipped((f) => !f);
            }
            if (e.key === "ArrowRight") go("next");
            if (e.key === "ArrowLeft") go("back");
          }}
        >
          <div className={`hd-flip ${flipped ? "is-flipped" : ""}`}>
            <div className={`hd-face ${!flipped && !still && !leaving ? "hd-live" : ""}`} aria-hidden={flipped}>
              <card.Mock live={!flipped && !still && !leaving} />
              <div className="flex items-end justify-between gap-3 px-1 pt-3.5">
                <span>
                  <span className="block font-head text-2xl leading-none">{text[0]}</span>
                  <span className="mt-1 block text-quiet">{text[1]}</span>
                </span>
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-line text-quiet">
                  <Icon name="replay" size={17} />
                </span>
              </div>
            </div>
            <div className="hd-face hd-back" aria-hidden={!flipped}>
              <p className="font-head text-2xl leading-none">{text[0]}</p>
              <ul className="mt-4 grid gap-3 text-[1.0625rem] leading-snug">
                {text[2].map((l) => <li key={l}>{l}</li>)}
              </ul>
              <Link href={`/rules#${card.rule}`} onClick={onClose} className="mt-auto inline-flex min-h-11 items-center gap-1 font-semibold text-gain">
                {h.rules}
                <Icon name="go" size={16} />
              </Link>
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => go("back")} aria-label={h.back} className="grid size-14 shrink-0 place-items-center rounded-full bg-card shadow-lift active:scale-95">
          <Icon name="back" />
        </button>
        <p className="num flex-1 text-center font-semibold text-quiet" aria-live="polite">{at + 1} {h.of} {n}</p>
        <button type="button" onClick={() => go("next")} aria-label={h.next} className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-chalk shadow-lift active:scale-95 dark:bg-gain dark:text-ink">
          <Icon name="go" />
        </button>
      </div>
    </div>
  );
}

export function Help() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const start = START.find(([p]) => path.startsWith(p))?.[1];
  if (start === undefined) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={h.open} className="grid size-11 place-items-center rounded-full bg-card shadow-lift">
        <Icon name="help" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={h.title}>
        {open && <Deck start={start} onClose={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}
