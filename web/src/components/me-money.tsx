"use client";
import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { copy } from "@/copy";
import { ASSETS } from "@/game/assets";
import { dollars, percent } from "@/lib/words";
import { Logo } from "./shirt";
import { Sheet } from "./ui";

/** Phosphor fill paths, drawn on a 256 box. */
const GLYPHS = {
  add: "M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM184,136H136v48a8,8,0,0,1-16,0V136H72a8,8,0,0,1,0-16h48V72a8,8,0,0,1,16,0v48h48a8,8,0,0,1,0,16Z",
  fund: "M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72A8,8,0,0,1,56,136h64V40a8,8,0,0,1,16,0v96h64a8,8,0,0,1,5.66,13.66Z",
  withdraw: "M207.39,115.06A8,8,0,0,1,200,120H136v96a8,8,0,0,1-16,0V120H56a8,8,0,0,1-5.66-13.66l72-72a8,8,0,0,1,11.32,0l72,72A8,8,0,0,1,207.39,115.06Z",
  send: "M231.4,44.34s0,.1,0,.15l-58.2,191.94a15.88,15.88,0,0,1-14,11.51q-.69.06-1.38.06a15.86,15.86,0,0,1-14.42-9.15L107,164.15a4,4,0,0,1,.77-4.58l57.92-57.92a8,8,0,0,0-11.31-11.31L96.43,148.26a4,4,0,0,1-4.58.77L17.08,112.64a16,16,0,0,1,2.49-29.8l191.94-58.2.15,0A16,16,0,0,1,231.4,44.34Z",
  badges: "M216,96A88,88,0,1,0,72,163.83V240a8,8,0,0,0,11.58,7.16L128,225l44.43,22.21A8.07,8.07,0,0,0,176,248a8,8,0,0,0,8-8V163.83A87.85,87.85,0,0,0,216,96ZM56,96a72,72,0,1,1,72,72A72.08,72.08,0,0,1,56,96Zm16,0a56,56,0,1,1,56,56A56.06,56.06,0,0,1,72,96Z",
  history: "M224,128A96,96,0,0,1,62.11,197.82a8,8,0,1,1,11-11.64A80,80,0,1,0,71.43,71.43C67.9,75,64.58,78.51,61.35,82L77.66,98.34A8,8,0,0,1,72,112H32a8,8,0,0,1-8-8V64a8,8,0,0,1,13.66-5.66L50,70.7c3.22-3.49,6.54-7,10.06-10.55A96,96,0,0,1,224,128ZM128,72a8,8,0,0,0-8,8v48a8,8,0,0,0,3.88,6.86l40,24a8,8,0,1,0,8.24-13.72L136,123.47V80A8,8,0,0,0,128,72Z",
  trades: "M42.34,85.66a8,8,0,0,1,0-11.32l32-32A8,8,0,0,1,88,48V72H208a8,8,0,0,1,0,16H88v24a8,8,0,0,1-13.66,5.66Zm171.32,84.68-32-32A8,8,0,0,0,168,144v24H48a8,8,0,0,0,0,16H168v24a8,8,0,0,0,13.66,5.66l32-32A8,8,0,0,0,213.66,170.34Z",
} as const;
type Glyph = keyof typeof GLYPHS;

function Mark({ name, size = 20 }: { name: Glyph; size?: number }) {
  return <svg viewBox="0 0 256 256" width={size} height={size} fill="currentColor" aria-hidden><path d={GLYPHS[name]} /></svg>;
}

export const HIDDEN = "••••";
const KEY = "hide-balances";
const listeners = new Set<() => void>();

/** Privacy mode, kept on this device. */
export function useHidden(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => localStorage.getItem(KEY) === "1",
    () => false,
  );
  const set = (next: boolean) => {
    localStorage.setItem(KEY, next ? "1" : "0");
    listeners.forEach((fn) => fn());
  };
  return [on, set];
}

/** "$" up high, whole dollars bold, cents lighter, the finer digits grey. */
function Amount({ value }: { value: number }) {
  const [whole, rest] = Math.max(0, value).toFixed(5).split(".");
  return (
    <span className="num inline-flex items-start leading-none">
      <span className="mt-1 text-xl font-bold">$</span>
      <span className="text-[2.75rem] font-extrabold tracking-tight">{Number(whole).toLocaleString("en-US")}</span>
      <span className="self-end pb-1 text-2xl font-bold">.{rest.slice(0, 2)}</span>
      <span className="self-end pb-1.5 text-base font-semibold text-chalk/45">{rest.slice(2)}</span>
    </span>
  );
}

export function Balance({ value, putIn, cash }: { value: number | null; putIn: number; cash: number | null }) {
  const [hidden, setHidden] = useHidden();
  const c = copy.me;
  return (
    <>
      <div className="rounded-[28px] bg-ink p-5 text-chalk shadow-lift">
        <p className="text-sm text-chalk/70">{c.own}</p>
        <button type="button" className="mt-2 block min-h-14 text-left" aria-pressed={hidden} aria-label={hidden ? c.show : c.hideAll} onClick={() => setHidden(!hidden)}>
          {value === null ? <span className="num text-[2.75rem] font-extrabold leading-none">…</span>
            : hidden ? <span className="num text-[2.75rem] font-extrabold leading-none tracking-widest">{HIDDEN}</span>
            : <Amount value={value} />}
        </button>
        {value !== null && putIn > 0 && (
          <p className={`num mt-1 font-semibold ${value < putIn - 0.01 ? "text-[#ff9b84]" : "text-brand"}`}>{percent(value / putIn - 1)}</p>
        )}
        <label className="mt-5 flex min-h-12 cursor-pointer items-center justify-between gap-4 border-t border-chalk/10 pt-4">
          <span>
            <span className="block font-semibold leading-tight">{c.privacy}</span>
            <span className="text-sm text-chalk/60">{c.hideAll}</span>
          </span>
          <input type="checkbox" role="switch" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="peer sr-only" />
          <span className="relative h-7 w-12 shrink-0 rounded-full bg-chalk/20 transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand" />
        </label>
      </div>
      <div className="card mt-3 flex min-h-14 items-center justify-between px-5">
        <span className="text-sm text-quiet">{c.cash}</span>
        <span className="num text-lg font-bold">{cash === null ? "…" : hidden ? HIDDEN : dollars(cash)}</span>
      </div>
    </>
  );
}

function Round({ icon, label, onClick, href }: { icon: Glyph; label: string; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      <span className="grid size-11 place-items-center rounded-full bg-card text-gain shadow-lift"><Mark name={icon} /></span>
      <span className="text-xs font-semibold leading-tight">{label}</span>
    </>
  );
  const cls = "flex min-h-11 flex-col items-center gap-1.5 text-center";
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export function Actions({ onFund, onWithdraw, onSend }: { onFund: () => void; onWithdraw: () => void; onSend: () => void }) {
  const c = copy.me;
  return (
    <div className="mt-5 grid grid-cols-4 gap-2">
      <Round icon="add" label={c.add} href="/add-money" />
      <Round icon="fund" label={c.put} onClick={onFund} />
      <Round icon="withdraw" label={c.withdraw} onClick={onWithdraw} />
      <Round icon="send" label={c.take} onClick={onSend} />
    </div>
  );
}

/** Each asset by what it is worth in USDC, largest first, with the real quantity small beneath. */
export function Holdings({ holdings, prices }: { holdings: bigint[]; prices: number[] | undefined }) {
  const [hidden] = useHidden();
  const rows = holdings
    .map((h, i) => {
      const qty = Number(h) / (i === 7 ? 1e8 : 1e7);
      const p = prices?.[i];
      return { i, qty, worth: p && p > 0 ? qty * p : null };
    })
    .filter((r) => r.qty > 0)
    .sort((a, b) => (b.worth ?? -1) - (a.worth ?? -1));
  if (!rows.length) return null;
  return (
    <ul className="card mt-4 divide-y divide-line px-4">
      {rows.map((r) => (
        <li key={r.i} className="flex min-h-14 items-center gap-3">
          <Logo id={r.i} size={28} />
          <span className="flex-1 font-medium">{ASSETS[r.i].code}</span>
          <span className="text-right">
            <span className="num block font-bold leading-tight">{hidden ? HIDDEN : r.worth === null ? "…" : dollars(r.worth)}</span>
            <span className="num text-xs text-quiet">{hidden ? HIDDEN : `${r.qty.toLocaleString("en-US", { maximumFractionDigits: r.i === 7 ? 6 : 2 })} ${ASSETS[r.i].code}`}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

type Shelf = "badges" | "history" | "trades";

/** Badges, history and trades behind three buttons, each opening its own sheet. */
export function Shelves({ badges, history, trades }: Record<Shelf, ReactNode>) {
  const [open, setOpen] = useState<Shelf | null>(null);
  const c = copy.me;
  return (
    <>
      <div className="mt-6 flex justify-center gap-8">
        {(["badges", "history", "trades"] as const).map((k) => <Round key={k} icon={k} label={c[k]} onClick={() => setOpen(k)} />)}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? c[open] : ""}>
        {open === "badges" && badges}
        {open === "history" && history}
        {open === "trades" && trades}
      </Sheet>
    </>
  );
}
