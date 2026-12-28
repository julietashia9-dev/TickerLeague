"use client";
import { copy } from "@/copy";
import { ASSETS, playsAs, positionOf, POSITIONS, tagOf, type Position } from "@/game/assets";
import { signed, type Squad } from "@/game/squad";
import { useState } from "react";
import { AssetSheet } from "./asset-sheet";
import { Icon } from "./icons";
import { Shirt } from "./shirt";

/** A pitch seen from behind the near goal. The far end is this much narrower. */
const FAR = 0.72;
const [TOP, FLOOR, WIDE] = [9, 97.5, 99];
const K = 1 / FAR - 1;
/** Where a spot on the ground lands: `u` runs across and `v` runs away from us, both 0 to 1. */
const spot = (u: number, v: number): string => {
  const x = 50 + ((u - 0.5) * WIDE) / (1 + K * v);
  const y = FLOOR - ((FLOOR - TOP) * v * (1 + K)) / (1 + K * v);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
};
const shape = (...at: [number, number][]) => `M${at.map(([u, v]) => spot(u, v)).join("L")}`;
const arc = (v: number, from: number, to: number) =>
  shape(...Array.from({ length: 25 }, (_, i): [number, number] => {
    const turn = ((from + ((to - from) * i) / 24) * Math.PI) / 180;
    return [0.5 + 0.15 * Math.cos(turn), v + 0.105 * Math.sin(turn)];
  }));
/** A penalty or goal area at the near end, or the far one. */
const box = (half: number, deep: number, far: boolean) => {
  const [line, edge] = far ? [1, 1 - deep] : [0, deep];
  return shape([0.5 - half, line], [0.5 - half, edge], [0.5 + half, edge], [0.5 + half, line]);
};
const STRIPES = Array.from({ length: 10 }, (_, i) => `${shape([0, i / 10], [1, i / 10], [1, (i + 1) / 10], [0, (i + 1) / 10])}Z`);
const MARKS = [
  `${shape([0.025, 0.015], [0.975, 0.015], [0.975, 0.985], [0.025, 0.985])}Z`,
  shape([0.025, 0.5], [0.975, 0.5]), arc(0.5, 0, 360),
  box(0.29, 0.16, false), box(0.13, 0.065, false), arc(0.11, 32, 148),
  box(0.29, 0.16, true), box(0.13, 0.065, true), arc(0.89, 212, 328),
].join("");

/** `faint` keeps the markings out of the way of words written over them. */
export function Ground({ faint = false }: { faint?: boolean }) {
  return (
    <svg className="pitch-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d={`M${spot(0, 0)}L${spot(1, 0)}V100H${50 - WIDE / 2}Z`} fill="#123f26" />
      {STRIPES.map((d, i) => <path key={d} d={d} fill={i % 2 ? "#2b9350" : "#32a65a"} />)}
      <path d={MARKS} fill="none" stroke="#f5f8f6" strokeOpacity={faint ? 0.14 : 0.5} strokeWidth="1.500" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The starting five by line, front to back: forwards, midfield, defence, keeper. Empty lines are left out. */
export function formation(starters: number[], up = false): number[][] {
  return POSITIONS.map((p) => starters.filter((a) => playsAs(a, up) === p)).filter((r) => r.length);
}
/** A formation as players say it: defenders, midfielders, forwards. */
export function shapeOf(starters: number[], up = false): string {
  const n = (p: Position) => starters.filter((a) => playsAs(a, up) === p).length;
  return `${n("Defender")}-${n("Midfielder")}-${n("Forward")}`;
}
/** Nearer rows look bigger, and stand wider apart. Four rows need smaller shirts to fit. */
const DEPTH: Record<number, (readonly [number, string])[]> = {
  2: [[0.96, "6%"], [1.04, "0%"]],
  3: [[0.92, "8%"], [0.96, "1%"], [1.04, "0%"]],
  4: [[0.7, "10%"], [0.74, "5%"], [0.78, "1%"], [0.84, "0%"]],
};

interface Props {
  squad: Squad;
  /** A line under each starter: its share, its move, or its points. */
  under?: (asset: number, place: number) => React.ReactNode;
  onPick?: (asset: number) => void;
  picked?: number | null;
  /** Shirts that can't be chosen right now, shown faded. */
  dim?: (asset: number) => boolean;
  /** News that might stop an asset playing, shown as a mark on its shirt. */
  flag?: (asset: number) => "out" | "doubt" | null;
  /** The euro plays up front. */
  up?: boolean;
  /** Makes the formation a button. */
  onFormation?: () => void;
  /** The shirt being dragged, and the one it would land on. */
  dragging?: number | null;
  over?: number | null;
  className?: string;
  children?: React.ReactNode;
}

/** The starting five, in formation. */
export function Pitch({ squad, under, onPick, picked, dim, flag, up = false, onFormation, dragging, over, className = "", children }: Props) {
  // With nothing else to do on a tap, a shirt opens its asset's stats card.
  const [card, setCard] = useState<number | null>(null);
  const pick = onPick ?? setCard;
  const rows = formation(squad.starters, up);
  const depth = DEPTH[rows.length] ?? DEPTH[3];
  const shape = shapeOf(squad.starters, up);
  const label = "absolute left-3 top-2.5 z-20 font-head text-xl leading-none text-chalk";
  return (
    <div className={`pitch [container-type:inline-size] flex flex-col justify-evenly gap-1 px-2 pb-5 pt-9 ${className}`}>
      <Ground />
      {onFormation ? (
        <button type="button" onClick={onFormation} aria-label={`${copy.squad.formation} ${shape}`} className={`${label} inline-flex min-h-11 items-center gap-1 rounded-full bg-ink/55 px-3 backdrop-blur-sm`}>
          {shape}
          <Icon name="down" size={16} />
        </button>
      ) : (
        <p className={`${label} left-4 top-3.5`} aria-label={`${copy.squad.formation} ${shape}`}>{shape}</p>
      )}
      {rows.map((row, r) => (
        <div key={row.join()} className="flex justify-evenly" style={{ paddingInline: depth[r]?.[1] }}>
          {row.map((a, n) => {
            const i = squad.starters.indexOf(a);
            const band = squad.captain === a ? "C" : squad.vice === a ? "V" : null;
            const inside = (
              <>
                <span className="standing" style={{ "--deep": depth[r]?.[0] ?? 1 } as React.CSSProperties}>
                  <Shirt id={a} size="var(--shirt)" band={band} />
                  {flag?.(a) && (
                    <span
                      role="img"
                      aria-label={copy.statsTable.flag}
                      className={`num absolute left-[4%] top-[14%] grid size-5 place-items-center rounded-full text-xs font-extrabold text-ink shadow ${flag(a) === "out" ? "bg-flare" : "bg-gold"}`}
                    >
                      !
                    </span>
                  )}
                </span>
                <span className="plate" style={rows.length > 3 ? { fontSize: "clamp(0.5625rem, 2.9cqw, 0.75rem)" } : undefined}>
                  <span className="block font-head text-[1.55em] leading-none">{ASSETS[a].code}</span>
                  <span className="mt-[0.36em] block whitespace-nowrap font-medium leading-none text-chalk/85">
                    <abbr title={positionOf(a, up)} className="font-extrabold tracking-[0.05em] text-chalk no-underline">{tagOf(a, up)}</abbr>
                    {under && <> {under(a, i)}</>}
                  </span>
                </span>
              </>
            );
            const style = { animationDelay: `${(r * 2 + n) * 60}ms` };
            const cls = `drop flex flex-col items-center rounded-2xl p-[1.200cqw] transition-[background,transform,opacity,box-shadow] duration-200 ${picked === a ? "bg-chalk/20 ring-2 ring-brand" : ""} ${dim?.(a) ? "opacity-35" : ""} ${dragging === a ? "opacity-30" : ""} ${over === a ? "bg-chalk/25 ring-2 ring-chalk" : ""}`;
            return (
              <button key={a} type="button" data-asset={a} onClick={() => pick(a)} aria-pressed={onPick ? picked === a : undefined} className={`${cls} active:scale-95`} style={style}>
                {inside}
              </button>
            );
          })}
        </div>
      ))}
      {children}
      {!onPick && <AssetSheet id={card} up={up} onClose={() => setCard(null)} />}
    </div>
  );
}

export const Points = ({ n }: { n: number }) => (
  <span className={n > 0.049 ? "text-[#7be79b]" : n < -0.049 ? "text-[#ff9b84]" : ""}>{signed(n)} pts</span>
);
