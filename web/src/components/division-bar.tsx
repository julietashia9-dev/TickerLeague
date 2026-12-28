import Link from "next/link";
import { copy, DIVISIONS, REAL } from "@/copy";
import { ordinal } from "@/lib/words";
import { Jersey } from "./shirt";

/** Places in each division. Division 4 grows to fit everybody. */
export const SEATS = [20, 40, 80, 160, 0];

interface Colours { ground: [from: string, to: string]; kit: [body: string, trim: string]; wedge: string; crest: [fill: string, mark: string] }
const COLOURS: Colours[] = [
  { ground: ["#5b3d08", "#8f6310"], kit: ["#e9b949", "#17342a"], wedge: "#f3cf6b", crest: ["#17342a", "#f3cf6b"] },
  { ground: ["#0c1b15", "#2c4d40"], kit: ["#f5f8f6", "#e9b949"], wedge: "#f5f8f6", crest: ["#17342a", "#e9b949"] },
  { ground: ["#0f5a2c", "#17803f"], kit: ["#44cf6c", "#0b2a17"], wedge: "#44cf6c", crest: ["#0b2a17", "#44cf6c"] },
  { ground: ["#10402a", "#1d6b45"], kit: ["#17342a", "#44cf6c"], wedge: "#f5f8f6", crest: ["#178040", "#f5f8f6"] },
  { ground: ["#34473f", "#5d766b"], kit: ["#dfe7e2", "#4a6358"], wedge: "#f5f8f6", crest: ["#4a6358", "#f5f8f6"] },
];
const STAR = Array.from({ length: 10 }, (_, i) => {
  const [r, turn] = [i % 2 ? 6 : 14, (i * Math.PI) / 5 - Math.PI / 2];
  return `${(30 + r * Math.cos(turn)).toFixed(1)} ${(31 + r * Math.sin(turn)).toFixed(1)}`;
}).join("L");

/** A crown, a star, then three, two and one chevrons. */
export function Crest({ division, className = "" }: { division: number; className?: string }) {
  const [fill, mark] = COLOURS[division].crest;
  const chevrons = Array.from({ length: Math.max(0, 5 - division) }, (_, i) => i);
  return (
    <svg viewBox="0 0 60 70" className={className} aria-hidden>
      <path d="M4 4H56V36C56 52 44 61 30 67 16 61 4 52 4 36Z" fill={fill} />
      <path d="M8.500 8.500H51.500V36C51.500 49 42 56.500 30 62 18 56.500 8.500 49 8.500 36Z" fill="none" stroke={mark} strokeWidth="2" />
      {division === 0 && <path d="M16 42 13 21 23 29 30 16 37 29 47 21 44 42Z" fill={mark} />}
      {division === 1 && <path d={`M${STAR}Z`} fill={mark} />}
      {division > 1 && chevrons.map((i) => (
        <path key={i} d="M17 0 30-10 43 0V8L30-2 17 8Z" transform={`translate(0 ${31 + (chevrons.length - 1) * 6 - i * 12})`} fill={mark} />
      ))}
    </svg>
  );
}

/** One division as a line on a league table graphic: its places, its shirt, its name and its crest. */
export function DivisionBar({ division, href, note, as: Name = "span" }: { division: number; href?: string; note?: string; as?: "span" | "h2" }) {
  const t = COLOURS[division];
  const c = copy.divisions;
  const seats = SEATS[division];
  const inside = (
    <>
      <span className="absolute inset-0 overflow-hidden">
        <Crest division={division} className="absolute -bottom-[45%] left-[38%] h-[190%] opacity-[0.09]" />
        <span className="absolute inset-y-0 right-0 w-[24%] transition-[width] duration-300 ease-settle [clip-path:polygon(32%_0,100%_0,100%_100%,0_100%)] group-hover:w-[27%] sm:w-[17%] sm:group-hover:w-[19%]" style={{ background: t.wedge }} />
        {division === 0 && <span className="absolute inset-y-0 left-0 w-1.5 bg-gold sm:w-2.5" />}
      </span>
      <span className="absolute inset-y-0 left-4 flex items-center gap-1.5 text-chalk sm:left-8 sm:gap-2.5">
        <span className="font-head text-[2.25rem] leading-none sm:text-[3.75rem]">{seats || c.all}</span>
        <span className="rotate-180 text-[0.625rem] font-bold uppercase tracking-[0.12em] [writing-mode:vertical-rl] sm:text-xs">{seats ? c.seats : c.welcome}</span>
      </span>
      <span className="absolute bottom-0 left-[23%] h-[122%] w-[4.75rem] overflow-hidden sm:left-[24%] sm:h-[128%] sm:w-[10rem]">
        <span className="block transition-transform duration-300 ease-settle translate-y-1.5 group-hover:translate-y-0">
          <Jersey body={t.kit[0]} trim={t.kit[1]} className="w-full"><Crest division={division} className="absolute left-1/2 top-[34%] w-[27%] -translate-x-1/2" /></Jersey>
        </span>
      </span>
      <span className="absolute inset-y-0 right-[24%] flex flex-col items-end justify-center text-right text-chalk sm:right-[18.500%]">
        <Name className="whitespace-nowrap font-head text-[clamp(0.9375rem,4.300vw,1.5rem)] leading-none tracking-normal sm:text-[2.5rem]">{DIVISIONS[division]}</Name>
        <span className="mt-1 text-[0.6875rem] font-semibold leading-tight sm:mt-1.5 sm:text-sm">{note ?? (division < 2 ? REAL : seats ? c.leagues(seats / 20) : c.open)}</span>
      </span>
      <Crest division={division} className="absolute right-[7%] top-1/2 h-[58%] -translate-y-1/2 sm:right-[5%] sm:h-[68%]" />
      <span className="absolute bottom-1.5 right-1.5 font-head text-xs text-ink sm:bottom-2.5 sm:right-3 sm:text-lg" style={{ background: t.wedge }}>{ordinal(division + 1)}</span>
    </>
  );
  const shape = "group relative block h-20 sm:h-[6.500rem]";
  const style = { background: `linear-gradient(100deg, ${t.ground[0]}, ${t.ground[1]}) ${t.ground[1]}` };
  return href ? <Link href={href} className={shape} style={style}>{inside}</Link> : <div className={shape} style={style}>{inside}</div>;
}
