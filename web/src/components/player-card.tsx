"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { copy } from "@/copy";
import { ASSETS, positionOf } from "@/game/assets";
import { useApp } from "@/lib/app";
import { percent, price } from "@/lib/words";
import { Icon } from "./icons";
import { KIT, Shirt } from "./shirt";

/** Each asset's own colour, dark enough for its shirt to stand out. */
const TINT = ["#1d5fae", "#262b33", "#173a63", "#4c5a12", "#2456b0", "#6a7410", "#3b4148", "#4f3cc0"];
/** The card stays white in both themes, so its colours do too. */
const up = (n: number) => (Math.abs(n) < 0.0005 ? "text-ink" : n > 0 ? "text-[#178040]" : "text-[#c9302f]");

export function useForm(id: number) {
  const { state } = useApp();
  const [live, open] = [state.data?.live?.prices[id], state.data?.open?.prices[id]];
  return { live, move: live && open ? live / open - 1 : 0 };
}

/** An asset as a player card. The shirt stands up out of its frame. */
export function PlayerCard({ id, value, tone, wide = false }: { id: number; value?: string; tone?: number; wide?: boolean }) {
  const a = ASSETS[id];
  const { live, move } = useForm(id);
  const [body, trim] = KIT[a.position];
  return (
    <span className={`group relative rounded-[14px] bg-white p-2 text-ink shadow-lift sm:p-2.5 ${wide ? "grid grid-cols-[1fr_1.05fr] items-center" : "block"}`}>
      <span className={`relative block rounded-[9px] ${wide ? "h-36 sm:h-48" : "h-[6.5rem] sm:h-40"}`} style={{ background: `linear-gradient(160deg, ${TINT[id]}, color-mix(in oklab, ${TINT[id]}, #000 38%))` }}>
        <span className={`absolute inset-x-0 bottom-0 overflow-hidden rounded-b-[9px] ${wide ? "-top-6 sm:-top-8" : "-top-5 sm:-top-7"}`}>
          <span className="absolute inset-x-0 top-1.5 flex justify-center transition-transform duration-300 ease-settle group-hover:-translate-y-1.5">
            <Shirt id={id} size={wide ? 176 : 128} className={wide ? "sm:scale-125 sm:origin-top" : "sm:scale-[1.45] sm:origin-top"} />
          </span>
        </span>
      </span>
      <span className={`block min-w-0 ${wide ? "pl-4 pr-1 sm:pl-6" : "px-1 pb-0.5 pt-2.5"}`}>
        <span className={`block font-head leading-none ${wide ? "text-2xl sm:text-4xl" : "text-lg sm:text-2xl"}`}>{a.code}</span>
        <span className="mt-0.5 block truncate text-[0.6875rem] font-semibold uppercase leading-tight text-[#4a6358] sm:text-xs">{wide ? positionOf(id) : live ? price(live) : "…"}</span>
        <span className="mt-1.5 flex items-end justify-between gap-1">
          <span className={`font-head leading-none ${wide ? "text-[2.25rem] sm:text-6xl" : "text-[1.75rem] sm:text-[2.5rem]"} ${up(tone ?? (value ? 0 : move))}`}>{value ?? (live ? percent(move, Math.abs(move) < 0.0995 ? 1 : 0) : "…")}</span>
          {!wide && (
            <span aria-hidden className="mb-0.5 hidden sm:flex">
              {[TINT[id], body, trim, body, TINT[id]].map((x, i) => <span key={i} className="h-2 w-2" style={{ background: x }} />)}
            </span>
          )}
        </span>
      </span>
    </span>
  );
}

/** All eight, best form first, with the title running up the side. */
export function PlayersForm({ compact = false }: { compact?: boolean }) {
  const { state } = useApp();
  const s = state.data;
  const move = (id: number) => (s?.live && s.open ? s.live.prices[id] / (s.open.prices[id] || Infinity) : 0);
  const order = ASSETS.map((a) => a.id).sort((a, b) => move(b) - move(a));
  const c = copy.playersForm;
  const row = useRef<HTMLUListElement>(null);
  // The first time the cards come into view they lean over and back, to show there are more to slide to.
  useEffect(() => {
    const el = row.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      if (el.scrollWidth <= el.clientWidth + 8 || el.scrollLeft > 0) return;
      const lean = [...el.children].map((card) => card.animate(
        [{ transform: "none" }, { transform: "translateX(-5.5rem)", offset: 0.42, easing: "cubic-bezier(0.5, 0, 0.3, 1)" }, { transform: "translateX(-5.5rem)", offset: 0.55, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }, { transform: "none" }],
        { duration: 1500, delay: 350, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
      ));
      el.addEventListener("pointerdown", () => lean.forEach((a) => a.cancel()), { once: true });
    }, { threshold: 0.6 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <section aria-label={c.title} className={`relative isolate flex overflow-hidden rounded-[28px] bg-[#0f1d17] text-chalk ${compact ? "" : "sm:rounded-[36px]"}`}>
      <svg className="absolute inset-0 -z-10 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100" fill="none" stroke="#44cf6c" strokeOpacity=".22" aria-hidden>
        <path d="M-5 62 38-4M22 104 92-4M66 104 104 46" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={`flex shrink-0 flex-col items-center py-5 pl-3.5 ${compact ? "justify-center" : "justify-between sm:py-9 sm:pl-9"}`}>
        {!compact && (
          <Link href="/stats" aria-label={c.more} className="grid size-11 place-items-center rounded-full bg-brand text-ink transition-transform hover:translate-x-1">
            <Icon name="go" size={20} />
          </Link>
        )}
        <h2 className={`rotate-180 whitespace-nowrap font-head leading-[0.95] tracking-normal [writing-mode:vertical-rl] text-[3.25rem] ${compact ? "" : "lg:text-[6.250rem]"}`}>{c.title}</h2>
      </div>
      <ul ref={row} className={`grid snap-x snap-mandatory scroll-pl-3 auto-cols-[8.750rem] grid-flow-col grid-rows-2 gap-x-3 gap-y-9 overflow-x-auto px-3 pb-5 pt-9 [scrollbar-width:none] sm:auto-cols-[12.500rem] ${compact ? "" : "sm:gap-x-4 sm:gap-y-12 sm:px-9 sm:pb-9 sm:pt-14 lg:flex-1 lg:grid-flow-row lg:grid-cols-4"}`}>
        {/* Keyed by place, not by asset: if the cards themselves moved, the row would scroll along with the first one. */}
        {order.map((id, i) => (
          <li key={i} className="snap-start">
            <Link href={`/asset/${ASSETS[id].code.toLowerCase()}`} className="block rounded-[14px]"><PlayerCard id={id} /></Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
