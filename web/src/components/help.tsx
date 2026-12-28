"use client";
/** The “?” on every screen: the rules that screen needs, with a link to each in full. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { copy } from "@/copy";
import { Icon } from "./icons";
import { Sheet } from "./ui";

/** Which parts of Rules each screen needs, by the start of its address. */
const TOPICS: [string, string[]][] = [
  ["/matchday", ["scoring", "deadline"]],
  ["/squad", ["squad", "transfers", "chips"]],
  ["/result", ["scoring"]],
  ["/table", ["divisions"]],
  ["/divisions", ["divisions"]],
  ["/season-end", ["divisions"]],
  ["/replay", ["divisions", "scoring"]],
  ["/following", ["followers"]],
  ["/followers", ["followers"]],
  ["/manager", ["followers"]],
  ["/me", ["money"]],
  ["/add-money", ["money"]],
  ["/go-real", ["money"]],
  ["/proof", ["money"]],
  ["/leagues", ["leagues"]],
  ["/overall", ["leagues", "scoring"]],
  ["/status", ["scoring", "transfers"]],
  ["/stats", ["scoring"]],
  ["/asset", ["scoring", "squad"]],
  ["/history", ["transfers", "chips"]],
  ["/calendar", ["deadline", "divisions"]],
];

export function Help() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const ids = TOPICS.find(([p]) => path.startsWith(p))?.[1];
  if (!ids) return null;
  const parts = copy.rules.parts.filter(([id]) => ids.includes(id));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={copy.help.open} className="grid size-11 place-items-center rounded-full bg-card shadow-lift">
        <Icon name="help" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={copy.help.title}>
        <div className="grid gap-5">
          {parts.map(([id, title, lines]) => (
            <section key={id}>
              <h3 className="text-lg font-semibold">{title}</h3>
              <ul className="mt-2 grid gap-2 text-quiet">
                {lines.filter((l) => !l.startsWith("Example")).slice(0, 4).map((l) => <li key={l}>{l}</li>)}
              </ul>
              <Link href={`/rules#${id}`} onClick={() => setOpen(false)} className="mt-2 inline-flex min-h-11 items-center font-semibold text-gain">
                {copy.help.more(title)}
              </Link>
            </section>
          ))}
        </div>
      </Sheet>
    </>
  );
}
