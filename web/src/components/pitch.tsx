"use client";
import { copy } from "@/copy";
import { ASSETS, positionOf, POSITIONS, tagOf, type Position } from "@/game/assets";
import { signed, type Squad } from "@/game/squad";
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

/**
 * Five on three lines: forwards, everybody between, and the keeper. The rules allow at most two of
 * each position, so a squad always stands 2-2-1 or 1-3-1.
 */
export function formation(starters: number[]): number[][] {
  const of = (p: Position) => starters.filter((a) => ASSETS[a]?.position === p);
  const [front, middle, back, goal] = POSITIONS.map(of);
  if (!front.length) return [middle, back, goal].filter((r) => r.length);
  // With three in the middle, the one who plays alone stands in the centre.
  const between = middle.length === 2 && back.length === 1 ? [middle[0], back[0], middle[1]]
    : back.length === 2 && middle.length === 1 ? [back[0], middle[0], back[1]] : [...middle, ...back];
  return [front, between, goal].filter((r) => r.length);
}
/** Nearer rows look bigger, and stand wider apart. */
const DEPTH = [[0.88, "9%"], [0.96, "3%"], [1.04, "0%"]] as const;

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
  size?: number;
  className?: string;
  children?: React.ReactNode;
}

/** The starting five, in formation. */
export function Pitch({ squad, under, onPick, picked, dim, flag, size = 92, className = "", children }: Props) {
  const rows = formation(squad.starters);
  return (
    <div className={`pitch flex flex-col justify-evenly gap-1 px-2 pb-5 pt-7 ${className}`}>
      <Ground />
      <p className="absolute left-4 top-3.5 font-head text-xl leading-none text-chalk" aria-label={`${copy.squad.formation} ${rows.map((r) => r.length).join("-")}`}>
        {rows.map((r) => r.length).join("-")}
      </p>
      {rows.map((row, r) => (
        <div key={row.join()} className="flex justify-evenly" style={{ paddingInline: DEPTH[r]?.[1] }}>
          {row.map((a, n) => {
            const i = squad.starters.indexOf(a);
            const band = squad.captain === a ? "C" : squad.vice === a ? "V" : null;
            const inside = (
              <>
                <span className="standing relative">
                  <Shirt id={a} size={Math.round(size * (DEPTH[r]?.[0] ?? 1))} band={band} />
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
                <span className="relative -mt-[0.9rem] block min-w-[5.500rem] rounded-[5px] bg-ink px-2 pb-1.5 pt-1.5 text-center text-chalk shadow-[0_6px_10px_-4px_#02140ab3]">
                  <span className="block font-head text-[1.0625rem] leading-none">{ASSETS[a].code}</span>
                  <span className="mt-1 block text-[0.6875rem] font-medium leading-none text-chalk/85">
                    <abbr title={positionOf(a)} className="font-extrabold tracking-[0.05em] text-chalk no-underline">{tagOf(a)}</abbr>
                    {under && <> {under(a, i)}</>}
                  </span>
                </span>
              </>
            );
            const style = { animationDelay: `${(r * 2 + n) * 60}ms` };
            const cls = `drop flex flex-col items-center rounded-2xl p-1 transition-[background,transform,opacity] duration-200 ${picked === a ? "bg-chalk/20 ring-2 ring-brand" : ""} ${dim?.(a) ? "opacity-35" : ""}`;
            return onPick ? (
              <button key={a} type="button" onClick={() => onPick(a)} aria-pressed={picked === a} className={`${cls} active:scale-95`} style={style}>
                {inside}
              </button>
            ) : (
              <div key={a} className={cls} style={style}>
                {inside}
              </div>
            );
          })}
        </div>
      ))}
      {children}
    </div>
  );
}

export const Points = ({ n }: { n: number }) => (
  <span className={n > 0.049 ? "text-[#7be79b]" : n < -0.049 ? "text-[#ff9b84]" : ""}>{signed(n)} pts</span>
);
