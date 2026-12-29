"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { copy } from "@/copy";
import { useApp } from "@/lib/app";
import { day, left } from "@/lib/words";
import { Icon, type IconName } from "./icons";

/** A small caps line with a rule through it, to start a new part of a screen. */
export function Part({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center gap-3">
        <h2 className="label tracking-[0.06em]">{title}</h2>
        <span className="h-px flex-1 bg-line" />
        {action}
      </div>
      {children}
    </section>
  );
}
export function Title({ children, back, aside }: { children: React.ReactNode; back?: string; aside?: React.ReactNode }) {
  return (
    <header className="mb-5 flex min-h-11 items-center gap-2">
      {back && (
        <Link href={back} aria-label="Back" className="-ml-2 grid size-11 place-items-center rounded-full">
          <Icon name="back" />
        </Link>
      )}
      <h1 className="flex-1 text-[1.75rem] font-semibold leading-[1.1] sm:text-[2.25rem]">{children}</h1>
      {aside}
    </header>
  );
}
export function Bones({ rows = 5, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-2.5">
      {tall && <div className="bone h-[26rem] rounded-[26px]" />}
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="bone h-14" />
      ))}
    </div>
  );
}
export function Empty({ text, go, href, icon = "squad" }: { text: string; go?: string; href?: string; icon?: IconName }) {
  return (
    <div className="card flex flex-col items-center gap-4 px-6 py-10 text-center">
      <span className="grid size-14 rotate-[-6deg] place-items-center rounded-2xl bg-brand text-ink">
        <Icon name={icon} size={28} />
      </span>
      <p className="max-w-[30ch] text-quiet">{text}</p>
      {go && href && (
        <Link href={href} className="btn btn-main">
          {go}
        </Link>
      )}
    </div>
  );
}
/** Shows nothing useful until data arrives, then says so if it can't. */
export function Wait({ on, rows, tall }: { on: { data: unknown; staleSince: number | null; reload: () => void }; rows?: number; tall?: boolean }) {
  if (on.data === undefined && on.staleSince) {
    return (
      <div className="card p-6 text-center">
        <p className="text-quiet">{copy.states.wrong}</p>
        <button type="button" className="btn mt-4" onClick={on.reload}>
          {copy.states.retry}
        </button>
      </div>
    );
  }
  return <Bones rows={rows} tall={tall} />;
}

export function Countdown({ to, className = "", tiles }: { to: number; className?: string; tiles?: boolean }) {
  const { now } = useApp();
  if (!now || !to) return <span className="bone inline-block h-8 w-32" />;
  const s = to - now;
  return (
    <time dateTime={new Date(to * 1000).toISOString()} title={day(to)} className={`num inline-flex gap-2 font-bold ${s < 3_600 ? "text-loss" : ""} ${className}`}>
      {left(s).map(([n, unit]) => (
        <span key={unit}>
          {tiles
            ? [...String(n).padStart(2, "0")].map((d, i) => (
                <span key={i} className="mr-1 inline-grid h-[1.4em] w-[1.15em] place-items-center rounded-lg bg-card shadow-lift">
                  {d}
                </span>
              ))
            : String(n).padStart(2, "0")}
          <span className="ml-0.5 text-[0.62em] font-semibold opacity-70">{unit}</span>
        </span>
      ))}
    </time>
  );
}

/** A panel that slides over the screen. Closes on Escape, on the backdrop and with the button. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[32px] bg-sheet p-0 text-text shadow-2xl backdrop:bg-ink/60 open:animate-[rise_.35s_cubic-bezier(.22,1,.36,1)] sm:m-auto sm:max-w-[30rem] sm:rounded-[24px]"
    >
      {open && (
        <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[1.375rem] font-semibold">{title}</h2>
            <button type="button" onClick={onClose} aria-label={copy.states.close} className="-mr-2 grid size-11 place-items-center rounded-full text-quiet">
              <Icon name="close" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-13 cursor-pointer items-center justify-between gap-4 py-2">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand" />
    </label>
  );
}

/** A row of choices where exactly one is on. */
/** Options with an icon show only the icon; their words become its label. */
export function Choice<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string, IconName?][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-[minmax(max-content,1fr)] grid-flow-col gap-1 rounded-full bg-line p-1">
      {options.map(([v, text, icon]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value} aria-label={icon ? text : undefined} title={icon ? text : undefined} onClick={() => onChange(v)} className={`grid min-h-11 place-items-center whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-[background,box-shadow] ${v === value ? "bg-card shadow-lift" : "text-quiet"}`}>
          {icon ? <Icon name={icon} /> : text}
        </button>
      ))}
    </div>
  );
}

/** A money button's words: arrows stream across while it works, then it says what was done. */
export const Moving = ({ on, done, words, children }: { on: boolean; done: boolean; words: [string, string]; children: React.ReactNode }) =>
  done ? (
    <span data-moved className="inline-flex items-center gap-2" role="status">
      <Icon name="check" size={20} />
      {words[1]}
    </span>
  ) : on ? (
    <span data-moving className="contents" role="status">{words[0]}</span>
  ) : (
    children
  );

/** A button's words. They stay put while it works, so nothing jumps. */
export const Working = ({ on, children, text }: { on: boolean; children: React.ReactNode; text?: string }) =>
  on ? (
    <span data-working className="contents">
      {text ?? children}
      <span className="sr-only">{copy.states.working}</span>
    </span>
  ) : (
    children
  );
