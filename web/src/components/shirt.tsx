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
        <path d="M33 5c4-3.500 30-3.500 34 0l-3 9H36l-3-9Z" fill="#050a08" />
        <path d="M35 4 8 17 1 45l18 5 4-9c1 17 1 33-1 49 18 3 38 3 56 0-2-16-2-32-1-49l4 9 18-5-7-28L65 4c-3 9-27 9-30 0Z" fill={body} />
        <path d="M35 4c3 8 27 8 30 0l5 2.500C66 18 34 18 30 6.500L35 4Z" fill={trim} />
        <path d="m1 45 18 5 1.700-4L2.200 40.500 1 45Zm98 0-18 5-1.700-4 18.500-5.500L99 45Z" fill={trim} />
        {/* Cloth: the sleeves turn away from the light, and it falls in folds from the arms. */}
        <path d="M8 17 1 45l18 5 4-9c1-9 2-17 5-25L8 17Zm84 0 7 28-18 5-4-9c-1-9-2-17-5-25l20 1Z" fill="#000" opacity=".12" />
        <path d="M23 41c1 17 1 33-1 49l10 1.300C30 70 28 54 28 18c-3 6-4 14-5 23Zm54 0c-1 17-1 33 1 49l-10 1.300C70 70 72 54 72 18c3 6 4 14 5 23Z" fill="#000" opacity=".13" />
        <path d="M29 38c5 9 6 26 4 50M71 38c-5 9-6 26-4 50M41 70c2 7 2 13 1 20M59 72c-2 6-2 12-1 18" stroke="#000" strokeOpacity=".12" strokeWidth="1.600" strokeLinecap="round" fill="none" />
        <path d="M36 17c-2 22-1 44 2 72h9c-3-26-3-48-2-69-3 0-6-1-9-3Z" fill="#fff" opacity=".1" />
      </svg>
      {children}
    </span>
  );
}

/** A shirt with the asset's real logo on the chest. The captain wears a band. */
export function Shirt({ id, size = 78, band, className }: { id: number; size?: number | string; band?: "C" | "V" | null; className?: string }) {
  const [body, trim] = KIT[ASSETS[id].position];
  const width = typeof size === "number" ? `${size}px` : size;
  const part = (share: number) => `calc(${width} * ${share})`;
  return (
    <Jersey body={body} trim={trim} className={className} style={{ width }}>
      <Logo id={id} size={64} className="!h-auto !w-[42%] aspect-square [&>img]:size-full absolute left-1/2 top-[33%] -translate-x-1/2" />
      {band && (
        <span
          className={`num absolute right-[1%] top-[17%] grid rotate-[17deg] place-items-center rounded-[5px] font-extrabold leading-none shadow-[0_1px_3px_#0006] ${band === "C" ? "bg-chalk text-ink" : "bg-ink text-chalk"}`}
          style={{ width: part(0.25), height: part(0.2), fontSize: part(0.17) }}
          aria-label={band === "C" ? "Captain" : "Vice-captain"}
        >
          {band}
        </span>
      )}
    </Jersey>
  );
}
