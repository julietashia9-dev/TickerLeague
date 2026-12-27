"use client";
/** Editing a squad: the pitch, the bench and the sheets behind them. Used by the live game and the replay. */
import Link from "next/link";
import { useState } from "react";
import { copy, ERRORS } from "@/copy";
import { ASSETS, isKeeper, POSITIONS } from "@/game/assets";
import { CHIPS, chipOpen, type Squad } from "@/game/squad";
import { percent, tone } from "@/lib/words";
import { Icon } from "./icons";
import { Lines, Pitch } from "./pitch";
import { Logo } from "./shirt";
import { Choice, Part, Sheet } from "./ui";

const c = copy.squad;

/** Where a new player starts. They change whatever they like before locking it. */
export const START: Squad = { starters: [0, 3, 4, 6, 7], shares: [2, 2, 2, 2, 2], bench: [5, 1], captain: 7, vice: 6, chip: 0 };

function put(d: Squad, incoming: number, out: number): Squad {
  const swap = (list: number[]) => list.map((a) => (a === out ? incoming : a === incoming ? out : a));
  const starters = swap(d.starters);
  // The band stays with the place on the pitch, so a swap never leaves a squad without a captain.
  const follow = (a: number) => (starters.includes(a) ? a : starters[d.starters.indexOf(a)]);
  return { ...d, starters, bench: swap(d.bench), captain: follow(d.captain), vice: follow(d.vice) };
}

function Pick({ id, note, onClick }: { id: number; note: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card px-3 text-left shadow-lift active:scale-[0.99]">
        <Logo id={id} size={34} />
        <span className="flex-1">
          <span className="num block text-lg font-bold leading-tight">{ASSETS[id].code}</span>
          <span className="text-xs text-quiet">{note}</span>
        </span>
        <Icon name="go" size={18} className="text-quiet" />
      </button>
    </li>
  );
}

interface Props {
  draft: Squad;
  onChange: (s: Squad) => void;
  /** Chips already played this season, one bit each. */
  used: number;
  division: number;
  chipsOff?: boolean;
  free: React.ReactNode;
  note?: React.ReactNode;
  money?: number;
  stamp?: boolean;
  /** An asset to open with, from its own page. */
  start?: number | null;
  /** Today's price and this gameweek's move. The replay plays old weeks, so it leaves this out. */
  facts?: (id: number) => { price: string; move: number } | null;
  /** More about an asset for its sheet: form, who holds it, news. */
  about?: (id: number) => React.ReactNode;
  children?: React.ReactNode;
}

export function Editor({ draft, onChange, used, division, chipsOff, free, note, money, stamp, start = null, facts, about, children }: Props) {
  const [open, setOpen] = useState<number | null>(start);
  const [chips, setChips] = useState(false);
  const total = draft.shares.reduce((a, b) => a + b, 0);
  const role = open === null ? null : draft.starters.includes(open) ? "on" : draft.bench.includes(open) ? "bench" : "out";
  // Swapping has to leave exactly one keeper on the pitch, so a starter only swaps with its own kind.
  const kind = (a: number) => a !== open && isKeeper(a) === isKeeper(open!);
  const ids = ASSETS.map((a) => a.id);
  const options =
    role === "on" ? [...draft.bench, ...ids.filter((a) => !draft.starters.includes(a) && !draft.bench.includes(a))].filter(kind)
    : role === "bench" ? [...draft.starters.filter(kind), ...ids.filter((a) => !draft.starters.includes(a) && !draft.bench.includes(a))]
    : [...draft.starters.filter(kind), ...draft.bench];
  const where = (a: number) => (draft.bench.includes(a) ? c.bench : draft.starters.includes(a) ? `${draft.shares[draft.starters.indexOf(a)] * 10}%, ${ASSETS[a].position}` : ASSETS[a].position);
  const now = open === null ? null : facts?.(open);
  const lead = (as: "captain" | "vice") => {
    const other = as === "captain" ? "vice" : "captain";
    onChange({ ...draft, [as]: open!, [other]: draft[other] === open ? draft[as] : draft[other] });
  };
  return (
    <>
      <div className="relative overflow-hidden rounded-[30px] shadow-lift">
        <Pitch
          squad={draft}
          picked={open}
          onPick={setOpen}
          className="min-h-[29rem]"
          under={(_, i) => `${draft.shares[i] * 10}%${money ? ` · $${Math.round((money * draft.shares[i]) / 10)}` : ""}`}
        />
        {stamp && (
          <span className="stamp num pointer-events-none absolute bottom-9 left-4 inline-flex -rotate-[8deg] items-center gap-1.5 rounded-xl border-[3px] border-brand bg-ink/85 px-3 py-1.5 text-lg font-extrabold text-brand">
            <Icon name="lock" size={18} />
            {c.stamp}
          </span>
        )}
      </div>

      <div className="card relative z-10 -mt-5 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-[0.8125rem] font-semibold text-quiet">{c.bench}</h2>
          <button type="button" className="min-h-11 px-2 text-xs font-semibold text-gain" onClick={() => onChange({ ...draft, bench: [draft.bench[1], draft.bench[0]] })}>
            {c.order}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {draft.bench.map((a, i) => (
            <button key={a} type="button" onClick={() => setOpen(a)} className="flex min-h-14 items-center gap-3 rounded-2xl bg-line px-3 text-left active:scale-[0.98]">
              <span className="num w-3 text-quiet">{i + 1}</span>
              <Logo id={a} size={34} />
              <span className="num text-lg font-bold">{ASSETS[a].code}</span>
            </button>
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-line px-2 py-3">
            <dt className="label">{c.shared}</dt>
            <dd className={`num text-2xl font-bold ${total === 10 ? "" : "text-loss"}`}>{total * 10}%</dd>
          </div>
          <div className="rounded-2xl bg-line px-2 py-3">
            <dt className="label">{c.free}</dt>
            <dd className="num text-2xl font-bold">{free}</dd>
          </div>
          <button type="button" disabled={chipsOff} onClick={() => setChips(true)} className="rounded-2xl bg-line px-2 py-3 disabled:opacity-50">
            <span className="label block">{c.chips}</span>
            <span className="num block truncate text-lg font-bold leading-8">{draft.chip ? CHIPS[draft.chip] : c.chipNone}</span>
          </button>
        </dl>
        {note}
      </div>

      {children}

      <Part title={c.drawer}>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[...ASSETS].sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position)).map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => setOpen(a.id)} className={`card flex w-full items-center gap-2.5 p-3 text-left ${draft.starters.includes(a.id) ? "ring-2 ring-brand" : ""}`}>
                <Logo id={a.id} size={34} />
                <span className="min-w-0">
                  <span className="num block text-[1.0625rem] font-bold leading-tight">{a.code}</span>
                  <span className="block text-xs text-quiet">{a.position}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Part>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open === null ? "" : ASSETS[open].name}>
        {open !== null && (
          <div className="grid gap-5">
            <div className="pitch flex items-center gap-4 rounded-2xl p-4 text-chalk">
              <Lines />
              <Logo id={open} size={52} />
              <p>
                <span className="num block text-xl font-bold">{ASSETS[open].position}</span>
                <span className="text-sm text-chalk/85">{ASSETS[open].what}</span>
              </p>
            </div>
            {now && (
              <div className="-mt-2 flex items-center justify-between gap-3">
                <p className="num text-xl font-bold">
                  {now.price}
                  <span className={`ml-2 text-base ${tone(now.move)}`}>{percent(now.move)}</span>
                </p>
                <Link href={`/asset/${ASSETS[open].code.toLowerCase()}`} className="inline-flex min-h-11 items-center gap-1 font-semibold text-gain">
                  {c.profile}
                  <Icon name="go" size={16} />
                </Link>
              </div>
            )}
            {about?.(open)}
            {role === "on" && (
              <>
                <div>
                  <p className="mb-2 font-semibold">{c.split}</p>
                  <Choice
                    label={c.split}
                    value={draft.shares[draft.starters.indexOf(open)]}
                    options={[[1, "10%"], [2, "20%"], [3, "30%"], [4, "40%"]]}
                    onChange={(n) => onChange({ ...draft, shares: draft.shares.map((x, i) => (draft.starters[i] === open ? n : x)) })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(["captain", "vice"] as const).map((as) => (
                    <button key={as} type="button" aria-pressed={draft[as] === open} onClick={() => lead(as)} className={`btn ${draft[as] === open ? "btn-main" : ""}`}>
                      {c[as]}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div>
              <p className="mb-2 font-semibold">{c.swap}</p>
              <ul className="grid gap-2">
                {options.map((a) => (
                  <Pick
                    key={a}
                    id={a}
                    note={where(a)}
                    onClick={() => {
                      onChange(role === "out" ? put(draft, open, a) : put(draft, a, open));
                      setOpen(null);
                    }}
                  />
                ))}
              </ul>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={chips} onClose={() => setChips(false)} title={c.chips}>
        <ul className="grid gap-2.5">
          {[0, 1, 2, 3, 4].map((id) => {
            const gone = id > 0 && !!(used & (1 << id));
            const shut = !chipOpen(id, division);
            return (
              <li key={id}>
                <button
                  type="button"
                  disabled={gone || shut}
                  aria-pressed={draft.chip === id}
                  onClick={() => {
                    onChange({ ...draft, chip: id });
                    setChips(false);
                  }}
                  className={`card w-full p-4 text-left disabled:opacity-55 ${draft.chip === id ? "ring-2 ring-brand" : ""}`}
                >
                  <span className="num block text-xl font-bold">{id ? CHIPS[id] : c.chipNone}</span>
                  {id > 0 && <span className="text-sm text-quiet">{shut ? c.unlockChip : gone ? ERRORS[4] : copy.chips[id]}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}
