import Link from "next/link";
import { copy, DEMO_LINE } from "@/copy";
import { Logotype } from "./logotype";

const LINKS: [string, string][][] = [
  [["/squad", copy.squad.title], ["/table", copy.tabs.table], ["/leagues", copy.more.leagues], ["/replay", copy.more.replay]],
  [["/divisions", copy.more.divisions], ["/stats", copy.more.stats], ["/rules", copy.more.rules], ["/proof", copy.more.proof]],
];

export function Footer() {
  return (
    <footer className="mt-16 rounded-[36px] bg-ink px-6 pb-8 pt-10 text-chalk sm:px-10 sm:pt-12">
      <div className="flex flex-col justify-between gap-10 md:flex-row">
        <Link href="/" className="self-start">
          <Logotype size={72} />
        </Link>
        <nav aria-label={copy.footer.label} className="grid grid-cols-2 gap-x-10 sm:gap-x-16">
          {LINKS.map((column) => (
            <ul key={column[0][0]}>
              {column.map(([href, text]) => (
                <li key={href}>
                  <Link href={href} className="flex min-h-11 items-center font-medium text-chalk/80 transition-colors hover:text-brand">{text}</Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>
      </div>
      <div className="mt-8 flex flex-col justify-between gap-2 border-t border-chalk/15 pt-6 text-sm text-chalk/75 md:flex-row">
        <p>{DEMO_LINE}</p>
        <p className="shrink-0">{copy.footer.built}</p>
      </div>
    </footer>
  );
}
