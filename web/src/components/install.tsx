"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copy } from "@/copy";
import { install, installWay } from "@/lib/install";
import { Icon } from "./icons";
import { Frame } from "./sign-in";
import { Sheet } from "./ui";

const c = copy.install;

/** Safari has no install button, so this shows where its own one is. */
function Steps() {
  return (
    <ol className="grid gap-4">
      {([["share", c.share], ["plus", c.add], ["check", c.done]] as const).map(([icon, text], i) => (
        <li key={icon} className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-line"><Icon name={icon} /></span>
          <span className="font-medium"><span className="sr-only">{i + 1}. </span>{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** One step of joining, between the name and the first squad. */
export function InstallStep() {
  const router = useRouter();
  const [way, setWay] = useState<ReturnType<typeof installWay>>(null);
  const on = () => router.replace("/squad");
  useEffect(() => {
    const t = setTimeout(() => {
      const found = installWay();
      if (found) setWay(found);
      else router.replace("/squad");
    }, 0);
    return () => clearTimeout(t);
  }, [router]);
  if (!way) return null;
  return (
    <Frame title={c.title} lead={c.lead}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the icon exactly as the phone will show it */}
      <img src="/icon-192.png" alt="" width={104} height={104} className="mx-auto mb-7 rounded-[24px] shadow-lift" />
      {way === "share" && <div className="mb-7"><Steps /></div>}
      <button type="button" onClick={() => (way === "share" ? on() : install().then(on))} className="btn btn-main min-h-14 w-full">
        {way === "share" ? c.next : c.go}
      </button>
      {way === "prompt" && <button type="button" onClick={on} className="mx-auto mt-2 block min-h-11 px-4 font-semibold text-quiet">{c.later}</button>}
    </Frame>
  );
}

/** The same offer in Settings, for anyone who said not now. Nothing where it can't be installed. */
export function InstallRow() {
  const [way, setWay] = useState<ReturnType<typeof installWay>>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWay(installWay()), 400);
    return () => clearTimeout(t);
  }, []);
  if (!way) return null;
  return (
    <>
      <button type="button" className="btn w-full" onClick={() => (way === "share" ? setOpen(true) : install().then(() => setWay(installWay())))}>
        <Icon name="plus" size={19} />
        {c.settings}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={c.title}><Steps /></Sheet>
    </>
  );
}
