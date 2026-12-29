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
  badges: "M216,96A88,88,0,1,0,72,163.83V240a8,8,0,0,0,11.58,7.16L128,225l44.43,22.21A8.07,8.07,0,0,0,176,248a8,8,0,0,0,8-8V163.83A87.85,87.85,0,0,0,216,96ZM56,96a72,72,0,1,1,72,72A72.08,72.08,0,0,1,56,96Zm16,0a56,56,0,1,1,56,56A56.06,56.06,0,0,1,72,96Z",
  history: "M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm56,112H128a8,8,0,0,1-8-8V72a8,8,0,0,1,16,0v48h48a8,8,0,0,1,0,16Z",
  trades: "M224,48V152a16,16,0,0,1-16,16H112v16a8,8,0,0,1-13.66,5.66l-24-24a8,8,0,0,1,0-11.32l24-24A8,8,0,0,1,112,136v16h96V48H96v8a8,8,0,0,1-16,0V48A16,16,0,0,1,96,32H208A16,16,0,0,1,224,48ZM168,192a8,8,0,0,0-8,8v8H48V104h96v16a8,8,0,0,0,13.66,5.66l24-24a8,8,0,0,0,0-11.32l-24-24A8,8,0,0,0,144,72V88H48a16,16,0,0,0-16,16V208a16,16,0,0,0,16,16H160a16,16,0,0,0,16-16v-8A8,8,0,0,0,168,192Z",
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

export function Balance({ value, putIn, cash, selling = 0 }: { value: number | null; putIn: number; cash: number | null; selling?: number }) {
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
      {selling > 0 && (
        <div className="card mt-3 flex min-h-14 items-center justify-between px-5">
          <span className="text-sm text-quiet">{c.beingSold}</span>
          <span className="num text-lg font-bold">{hidden ? HIDDEN : dollars(selling)}</span>
        </div>
      )}
    </>
  );
}

/** Thin arrows on a 24 box, as on a bank card's action row. */
const ARROWS = { add: "M12 5v14M5 12h14", fund: "M12 19V5M6 11l6-6 6 6", withdraw: "M12 5v14M6 13l6 6 6-6", send: "M7 17 17 7M9 7h8v8" } as const;

function Round({ icon, label, onClick, href }: { icon: keyof typeof ARROWS; label: string; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      <span className="grid size-12 place-items-center rounded-full bg-chalk/10 transition-colors group-active:bg-chalk/20">
        <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ARROWS[icon]} /></svg>
      </span>
      <span className="text-xs font-medium leading-tight text-chalk/85">{label}</span>
    </>
  );
  const cls = "group flex min-h-11 flex-col items-center gap-2 text-center text-chalk";
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export function Actions({ onFund, onWithdraw, onSend }: { onFund: () => void; onWithdraw: () => void; onSend: () => void }) {
  const c = copy.me;
  return (
    <div className="mt-3 grid grid-cols-4 gap-2 rounded-[24px] bg-ink px-3 py-4 shadow-lift">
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
      // Every token in the vault, SolvBTC included, has 7 decimals.
      const qty = Number(h) / 1e7;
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
        {(["badges", "history", "trades"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setOpen(k)} className="flex min-h-11 flex-col items-center gap-1.5 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-gain/15 text-gain"><Mark name={k} /></span>
            <span className="text-xs font-semibold leading-tight">{c[k]}</span>
          </button>
        ))}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? c[open] : ""}>
        {open === "badges" && badges}
        {open === "history" && history}
        {open === "trades" && trades}
      </Sheet>
    </>
  );
}
