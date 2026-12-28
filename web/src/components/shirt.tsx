import Image from "next/image";
import { ASSETS, type Position } from "@/game/assets";

/** One plain kit per position. */
export const KIT: Record<Position, [body: string, trim: string]> = {
  Forward: ["#44cf6c", "#0e1116"],
  Midfielder: ["#f5f8f6", "#1c7a41"],
  Defender: ["#1b222c", "#f5f8f6"],
  Keeper: ["#a9b7c4", "#0e1116"],
};

export function Logo({ id, size = 36, className = "" }: { id: number; size?: number; className?: string }) {
  const a = ASSETS[id];
  return (
    <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ${className}`} style={{ width: size, height: size }}>
      <Image src={a.logo} alt="" width={size} height={size} unoptimized className={a.code === "XLM" ? "p-[18%]" : ""} />
    </span>
  );
}

/** A plain shirt in two colours. It fills its width. */
export function Jersey({ body, trim, className = "", style, children }: { body: string; trim: string; className?: string; style?: React.CSSProperties; children?: React.ReactNode }) {
  return (
    <span className={`relative inline-block aspect-[100/94] ${className}`} style={style}>
      <svg viewBox="0 0 100 94" className="absolute inset-0 h-full w-full drop-shadow-[0_7px_7px_#02140a80]" aria-hidden>
        <path d="M35 4 8 17 1 45l18 5 4-9v50h54V41l4 9 18-5-7-28L65 4c-3 8-27 8-30 0Z" fill={body} />
        <path d="M35 4c3 8 27 8 30 0l5 2.500C66 18 34 18 30 6.500L35 4Z" fill={trim} />
        <path d="m1 45 18 5 1.700-4L2.200 40.500 1 45Zm98 0-18 5-1.700-4 18.500-5.500L99 45Z" fill={trim} />
        <path d="M23 41v50h7V22c-3 5-5 12-7 19Z" fill="#000" opacity=".1" />
      </svg>
      {children}
    </span>
  );
}

/** A shirt with the asset's real logo on the chest. The captain wears a band. */
export function Shirt({ id, size = 78, band, className }: { id: number; size?: number; band?: "C" | "V" | null; className?: string }) {
  const [body, trim] = KIT[ASSETS[id].position];
  return (
    <Jersey body={body} trim={trim} className={className} style={{ width: size }}>
      <Logo id={id} size={Math.round(size * 0.42)} className="absolute left-1/2 top-[33%] -translate-x-1/2" />
      {band && (
        <span
          className={`num absolute right-[1%] top-[17%] grid rotate-[17deg] place-items-center rounded-[5px] font-extrabold leading-none shadow-[0_1px_3px_#0006] ${band === "C" ? "bg-chalk text-ink" : "bg-ink text-chalk"}`}
          style={{ width: size * 0.25, height: size * 0.2, fontSize: size * 0.17 }}
          aria-label={band === "C" ? "Captain" : "Vice-captain"}
        >
          {band}
        </span>
      )}
    </Jersey>
  );
}
