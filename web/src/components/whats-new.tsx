"use client";
/** Like FPL's What's New: shown once to a signed-in player after an update, then never again. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { copy } from "@/copy";
import { useApp } from "@/lib/app";
import { Sheet } from "./ui";

/** Raise this when the list changes, so everybody sees it once more. */
const EDITION = 1;
const KEY = "whats-new";

export function WhatsNew() {
  const { session, me } = useApp();
  // A brand-new player has nothing to compare with, and gets the first-squad guide instead.
  const playing = !!me.data?.squads.length;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!session || !playing || Number(localStorage.getItem(KEY)) >= EDITION) return;
    const t = setTimeout(() => setOpen(true), 1_200);
    return () => clearTimeout(t);
  }, [session, playing]);
  const close = () => {
    localStorage.setItem(KEY, String(EDITION));
    setOpen(false);
  };
  const c = copy.whatsNew;
  return (
    <Sheet open={open} onClose={close} title={c.title}>
      <ul className="grid gap-2.5">
        {c.items.map(([href, title, line]) => (
          <li key={href}>
            <Link href={href} onClick={close} className="card block p-4">
              <span className="block font-semibold">{title}</span>
              <span className="text-sm text-quiet">{line}</span>
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-main mt-4 w-full" onClick={close}>{c.done}</button>
    </Sheet>
  );
}
