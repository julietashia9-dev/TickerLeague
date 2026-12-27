"use client";
import { copy } from "@/copy";
import { ASSETS, POSITIONS } from "@/game/assets";
import { signed, type Squad } from "@/game/squad";
import { Shirt } from "./shirt";

export function Lines() {
  return (
    <svg className="pitch-lines" viewBox="0 0 100 130" preserveAspectRatio="none" fill="none" stroke="#f5f8f6" strokeOpacity=".22" strokeWidth=".5" aria-hidden>
      <path d="M4 0v126h92V0" vectorEffect="non-scaling-stroke" strokeWidth="1.600" />
      <path d="M24 126v-20h52v20M37 126v-8h26v8" vectorEffect="non-scaling-stroke" strokeWidth="1.600" />
      <path d="M38 106c4-5 20-5 24 0" vectorEffect="non-scaling-stroke" strokeWidth="1.600" />
      <path d="M34 0c2 15 30 15 32 0" vectorEffect="non-scaling-stroke" strokeWidth="1.600" />
    </svg>
  );
}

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
export function Pitch({ squad, under, onPick, picked, dim, flag, size = 78, className = "", children }: Props) {
  const rows = POSITIONS.map((p) => squad.starters.map((a, i) => [a, i] as const).filter(([a]) => ASSETS[a]?.position === p)).filter((r) => r.length);
  return (
    <div className={`pitch flex flex-col justify-evenly gap-2 px-3 pb-5 pt-6 ${className}`}>
      <Lines />
      {rows.map((row, r) => (
        <div key={row.map(([a]) => a).join()} className="flex justify-evenly">
          {row.map(([a, i], n) => {
            const band = squad.captain === a ? "C" : squad.vice === a ? "V" : null;
            const inside = (
              <>
                <span className="relative">
                  <Shirt id={a} size={size} band={band} />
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
                <span className="mt-1 block min-w-[5.250rem] rounded-lg bg-ink/75 px-2 py-1 text-center text-chalk backdrop-blur-[2px]">
                  <span className="num block text-[0.9375rem] font-bold leading-tight">{ASSETS[a].code}</span>
                  {under && <span className="block text-xs font-medium leading-tight text-chalk/85">{under(a, i)}</span>}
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
