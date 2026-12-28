import { brand } from "@/config/brand";

/** Our own lettering, 100 units tall: heavy, narrow and square, with an open A. */
const LETTERS: Record<string, [width: number, path: string]> = {
  T: [64, "M0 0H64V22H43V100H21V22H0Z"],
  I: [22, "M0 0H22V100H0Z"],
  C: [58, "M12 0H58V22H26Q22 22 22 26V74Q22 78 26 78H58V100H12Q0 100 0 88V12Q0 0 12 0Z"],
  K: [66, "M0 0H22V37L39 0H64L42 47L66 100H41L27 67L22 77V100H0Z"],
  E: [54, "M0 0H54V21H22V39H49V60H22V79H54V100H0Z"],
  R: [64, "M0 0H48Q62 0 62 14V46Q62 57 51 61L64 100H40L30 65H22V100H0ZM22 21V45H36Q40 45 40 41V25Q40 21 36 21Z"],
  L: [50, "M0 0H22V78H50V100H0Z"],
  A: [66, "M21 0H45L66 100H43L33 45L23 100H0Z"],
  G: [58, "M12 0H57V22H26Q22 22 22 26V74Q22 78 26 78H36V63H29V43H58V100H12Q0 100 0 88V12Q0 0 12 0Z"],
  U: [58, "M0 0H22V74Q22 78 26 78H32Q36 78 36 74V0H58V88Q58 100 46 100H12Q0 100 0 88Z"],
};
/** Each line is a word and the space after each letter. Both come out 363 wide. */
const LINES: [string, number[]][] = [
  ["TICKER", [7, 7, 7, 7, 7, 0]],
  ["LEAGUE", [7, 3, 3, 7, 7, 0]],
];
const WIDTH = 363;
const LEAD = 115;

const drawn = LINES.flatMap(([word, gaps], line) => {
  let x = 0;
  return [...word].map((letter, i) => {
    const [width, d] = LETTERS[letter];
    const at = x;
    x += width + gaps[i];
    return { key: `${line}${i}`, d, move: `translate(${at} ${line * LEAD})` };
  });
});

/** The two words alone. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${LEAD + 100}`} className={className} fill="currentColor" fillRule="evenodd" aria-hidden>
      {drawn.map((l) => <path key={l.key} d={l.d} transform={l.move} />)}
    </svg>
  );
}

/** The logo: the badge, then the name on two lines. It's one em tall, so its text size sets how big it is. */
export function Logotype({ className = "text-[clamp(2.375rem,1.9rem+1.900vw,3.250rem)]" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.2em] leading-none ${className}`}>
      <span className="sr-only">{brand.name}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small vector, nothing to optimise */}
      <img src="/logo.svg" alt="" className="size-[1em]" />
      <Wordmark className="h-[0.94em] w-auto" />
    </span>
  );
}
