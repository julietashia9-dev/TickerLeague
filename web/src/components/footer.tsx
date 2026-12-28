import Image from "next/image";
import Link from "next/link";
import { brand } from "@/config/brand";
import { copy, DEMO_LINE } from "@/copy";
import { Crest } from "./division-bar";
import { Icon } from "./icons";
import { Logotype, Wordmark } from "./logotype";
import { Jersey } from "./shirt";
import { Working } from "./ui";

const LINKS: [string, string][] = [
  ["/squad", copy.squad.title], ["/table", copy.tabs.table], ["/divisions", copy.more.divisions], ["/leagues", copy.more.leagues],
  ["/stats", copy.more.stats], ["/replay", copy.more.replay], ["/rules", copy.more.rules], ["/proof", copy.more.proof],
];
const CUT = "[clip-path:polygon(12px_0,100%_0,100%_calc(100%-12px),calc(100%-12px)_100%,0_100%,0_12px)]";

/** The end of the front page: the name far too big for it, cut by green slashes, with the prize in front. */
export function Footer({ onPlay, busy }: { onPlay: () => void; busy: boolean }) {
  const c = copy.footer;
  return (
    <footer className="relative isolate mt-24 overflow-hidden bg-[#123026] text-chalk sm:mt-32">
      <div className="lg:grid lg:min-h-[46rem] lg:grid-cols-[1.12fr_1fr]">
        <div className="relative h-[24rem] sm:h-[36rem] lg:h-auto">
          <Wordmark className="absolute -left-[7%] -top-[5%] -z-20 w-[112%] max-w-none text-[#2f7a52] lg:w-[108%]" />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 -z-10 h-full w-full max-lg:[mask-image:linear-gradient(#000_72%,transparent)] lg:h-[145%]" fill="#44cf6c" aria-hidden>
            <path d="M-2 26C4 17 7 12 14 7L36-2 27 8C17 12 9 20-2 36Z" />
            <path d="M-2 66C8 52 15 40 24 33 38 28 52 20 74 3 60 24 46 38 33 42 20 50 9 66-2 82Z" />
            <path d="M-2 102C10 90 16 82 22 75 27 73 30 73 33 72 42 58 52 48 70 36 58 56 52 64 47 78 44 82 42 84 40 88 30 100 14 106-2 118Z" />
          </svg>
          <span className="absolute left-[3%] top-[22%] w-[54%] -rotate-6 lg:top-[26%]">
            <Jersey body="#f5f8f6" trim="#e9b949" className="w-full"><Crest division={0} className="absolute left-1/2 top-[30%] w-[30%] -translate-x-1/2" /></Jersey>
          </span>
          <Image src="/art/trophy-cut.webp" alt="" width={760} height={541} sizes="(min-width: 1024px) 28rem, 60vw" className="absolute left-[41%] top-[36%] w-[56%] drop-shadow-[0_18px_18px_#02140a80] lg:top-[38%]" />
        </div>
        <div className="flex flex-col items-start justify-center px-5 pb-4 pt-2 sm:px-10 lg:py-20 lg:pl-14">
          <Logotype className="text-[clamp(3.5rem,3rem+2.5vw,5.250rem)]" />
          <p className="mt-8 font-head text-[clamp(2.375rem,1.4rem+4.200vw,4.250rem)] leading-[0.95]">{c.call}</p>
          <p className="mt-4 max-w-[34ch] text-lg text-chalk/85">{c.lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={onPlay} className={`${CUT} min-h-14 bg-brand px-7 text-[1.0625rem] font-bold text-ink transition-transform hover:-translate-y-1`}>
              <Working on={busy}>{copy.welcome.play}</Working>
            </button>
            <Link href="/replay?watch=1" className={`${CUT} inline-flex min-h-14 items-center gap-2 bg-[#07150f] px-6 text-[1.0625rem] font-semibold transition-transform hover:-translate-y-1`}>
              <Icon name="replay" size={19} />
              {copy.welcome.watch}
            </Link>
          </div>
        </div>
      </div>
      <div className="relative mx-auto max-w-[76rem] px-5 pb-8 pt-10 sm:px-6">
        <nav aria-label={c.label}>
          <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-center">
            {LINKS.map(([href, text]) => (
              <li key={href}>
                <Link href={href} className={`${CUT} flex min-h-11 items-center justify-center bg-chalk px-5 text-sm font-bold text-ink transition-[transform,background] hover:-translate-y-1 hover:bg-brand`}>{text}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-8 flex flex-col items-center gap-1 border-t border-chalk/15 pt-6 text-center text-sm text-chalk/75">
          <p>{DEMO_LINE}</p>
          <p>© 2026 {brand.name}. {c.built}.</p>
        </div>
      </div>
    </footer>
  );
}
