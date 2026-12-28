"use client";
/** Editing a squad: the pitch, the bench and the sheets behind them. Used by the live game and the replay. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { copy, ERRORS } from "@/copy";
import { ASSETS, canPlay, EURO, isDefender, isKeeper, playsAs, positionOf, POSITIONS } from "@/game/assets";
import { CHIPS, chipOpen, signed, type Squad } from "@/game/squad";
import { percent, tone } from "@/lib/words";
import { Icon } from "./icons";
import { Ground, Pitch, shapeOf } from "./pitch";
import { Shirt } from "./shirt";
import { setEuroUp, useEuroUp } from "@/lib/euro-up";
import { Logo } from "./shirt";
import { Choice, Part, Sheet } from "./ui";
import { SelectMenu } from "./select-menu";
import { lineFor, useStats } from "@/lib/stats";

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

const roleOf = (d: Squad, a: number) => (d.starters.includes(a) ? "on" : d.bench.includes(a) ? "bench" : "out");

/** What an asset can swap with. A swap has to leave exactly one keeper and at least one defender on the pitch. */
function targets(d: Squad, open: number): number[] {
  const kind = (a: number) => a !== open && isKeeper(a) === isKeeper(open);
  const spare = ASSETS.map((a) => a.id).filter((a) => !d.starters.includes(a) && !d.bench.includes(a));
  const role = roleOf(d, open);
  const found = role === "on" ? [...d.bench, ...spare].filter(kind)
    : role === "bench" ? [...d.starters.filter(kind), ...spare]
    : [...d.starters.filter(kind), ...d.bench];
  return found.filter((a) => exchange(d, open, a).starters.some(isDefender));
}

/** Swaps two assets, whichever of them is on the pitch. */
const exchange = (d: Squad, a: number, b: number) => (roleOf(d, a) === "out" ? put(d, a, b) : put(d, b, a));

/** Every formation five can stand in: one keeper, at least one defender. Defenders-midfielders-forwards. */
export const FORMATIONS: [number, number, number][] = [[1, 0, 3], [1, 1, 2], [1, 2, 1], [2, 0, 2], [2, 1, 1], [2, 2, 0]];

/** The squad that stands in a formation, from all eight assets, changing as little as it can: starters first, then the bench. */
function arrange(d: Squad, [def, mid, fwd]: [number, number, number], up: boolean): { squad: Squad; up: boolean } | null {
  const all = ASSETS.map((a) => a.id);
  const seven = [...d.starters, ...d.bench];
  let best: { five: number[]; bench: number[]; up: boolean; kept: number } | null = null;
  for (let mask = 0; mask < 256; mask++) {
    const five = all.filter((a) => mask & (1 << a));
    if (five.length !== 5 || five.filter(isKeeper).length !== 1) continue;
    const rest = all.filter((a) => !five.includes(a));
    // The bench keeps who it had, then whoever was already in the squad.
    const bench = [...rest].sort((a, b) => Number(!d.bench.includes(a)) - Number(!d.bench.includes(b)) || Number(!seven.includes(a)) - Number(!seven.includes(b))).slice(0, 2);
    for (const u of five.includes(EURO) ? [up, !up] : [up]) {
      const n = (pos: string) => five.filter((a) => playsAs(a, u) === pos).length;
      if (n("Defender") !== def || n("Midfielder") !== mid || n("Forward") !== fwd) continue;
      const kept = five.filter((a) => d.starters.includes(a)).length * 8 + [...five, ...bench].filter((a) => seven.includes(a)).length * 2 + (u === up ? 1 : 0);
      if (!best || kept > best.kept) best = { five, bench, up: u, kept };
    }
  }
  if (!best) return null;
  const { five, bench } = best;
  let squad = d;
  for (const a of five.filter((a) => !squad.starters.includes(a))) squad = put(squad, a, squad.starters.find((s) => !five.includes(s))!);
  for (const a of bench.filter((a) => !squad.bench.includes(a))) squad = put(squad, a, squad.bench.find((b) => !bench.includes(b))!);
  return { squad, up: best.up };
}

/** What happens when one shirt is dropped on another: the new squad, or null if it can't play there. */
function drop(d: Squad, a: number, b: number, up: boolean): { squad: Squad; up: boolean } | null {
  if (a === b) return null;
  const [ra, rb] = [roleOf(d, a), roleOf(d, b)];
  if (ra === "out" || rb === "out") return null;
  if (ra === "bench" && rb === "bench") return { squad: { ...d, bench: [d.bench[1], d.bench[0]] }, up };
  if (ra === "on" && rb === "on") return playsAs(a, up) === playsAs(b, up) ? { squad: put(d, a, b), up } : null;
  // On and off the bench, the formation can change, so long as a keeper only swaps with a keeper and a defender stays on.
  const [on, off] = ra === "on" ? [a, b] : [b, a];
  if (!targets(d, on).includes(off)) return null;
  const slot = playsAs(on, up);
  return { squad: put(d, off, on), up: off === EURO && canPlay(off, slot) ? slot === "Forward" : up };
}

const WIGGLE: Keyframe[] = [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px) rotate(${x / 3}deg)` }));
const HOLD = 260;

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
  flag?: (id: number) => "out" | "doubt" | null;
  children?: React.ReactNode;
}

type Label = "share" | "price" | "move" | "form" | "started";

export function Editor({ draft, onChange, used, division, chipsOff, free, note, money, stamp, start = null, facts, about, flag, children }: Props) {
  const [open, setOpen] = useState<number | null>(start);
  const [chips, setChips] = useState(false);
  const [view, setView] = useState<"pitch" | "list">("pitch");
  const [label, setLabel] = useState<Label>("share");
  const stats = useStats();
  const v = copy.view;
  const shareOf = (a: number) => draft.shares[draft.starters.indexOf(a)];
  /** What a shirt's label says, by the player's choice. Only the live game has prices and stats to show. */
  const show = (a: number): string => {
    const f = facts?.(a);
    const l = lineFor(stats.data, a);
    switch (label) {
      case "price": return f?.price ?? "–";
      case "move": return f ? percent(f.move) : "–";
      case "form": return l.form === null ? "–" : signed(l.form);
      case "started": return l.started === null ? "–" : `${Math.round(l.started * 100)}%`;
      default: return draft.starters.includes(a) ? `${shareOf(a) * 10}%${money ? ` · $${Math.round((money * shareOf(a)) / 10)}` : ""}` : c.bench;
    }
  };
  /** An asset waiting for its swap partner, chosen on the pitch like FPL's Substitute. */
  const [swapping, setSwapping] = useState<number | null>(null);
  const valid = swapping === null ? [] : targets(draft, swapping);
  const dim = (a: number) => swapping !== null && a !== swapping && !valid.includes(a);
  const tap = (a: number) => {
    if (swapping === null) return setOpen(a);
    if (a !== swapping && valid.includes(a)) onChange(exchange(draft, swapping, a));
    setSwapping(null);
  };
  // Hold a shirt, then drag it onto another: it snaps in if it can play there, and shakes if it can't.
  const up = useEuroUp();
  const [shapes, setShapes] = useState(false);
  const [held, setHeld] = useState<{ a: number; x: number; y: number } | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const press = useRef<{ a: number; x: number; y: number; timer: number } | null>(null);
  const dragged = useRef(false);
  const assetAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-asset]");
    return el && area.current?.contains(el) ? Number(el.dataset.asset) : null;
  };
  const shake = (a: number) => {
    area.current?.querySelector(`[data-asset="${a}"]`)?.animate(WIGGLE, { duration: 420, easing: "ease-out" });
    navigator.vibrate?.([35, 45, 35]);
  };
  function down(e: React.PointerEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-asset]");
    if (!el || e.button !== 0 || swapping !== null) return;
    const a = Number(el.dataset.asset);
    const [x, y, id] = [e.clientX, e.clientY, e.pointerId];
    press.current = {
      a, x, y,
      timer: window.setTimeout(() => {
        // From here every move and the release come to the pitch, even off the edge of the screen.
        area.current?.setPointerCapture(id);
        dragged.current = true;
        setHeld({ a, x, y });
        navigator.vibrate?.(12);
      }, HOLD),
    };
  }
  function move(e: React.PointerEvent) {
    const p = press.current;
    if (!p) return;
    if (!held) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) {
        clearTimeout(p.timer);
        press.current = null;
      }
      return;
    }
    setHeld({ a: held.a, x: e.clientX, y: e.clientY });
    const at = assetAt(e.clientX, e.clientY);
    setOver(at === held.a ? null : at);
  }
  function up_(e: React.PointerEvent) {
    const p = press.current;
    press.current = null;
    if (p) clearTimeout(p.timer);
    if (!held) return;
    const at = assetAt(e.clientX, e.clientY);
    const a = held.a;
    setHeld(null);
    setOver(null);
    if (at === null || at === a) return;
    const done = drop(draft, a, at, up);
    if (!done) return shake(a);
    onChange(done.squad);
    if (done.up !== up) setEuroUp(done.up);
    navigator.vibrate?.(10);
  }
  function cancel() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
    setHeld(null);
    setOver(null);
  }
  // While a shirt is held, a finger moving must drag it, not scroll the page.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const stop = (e: TouchEvent) => dragged.current && held && e.preventDefault();
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, [held]);
  const tapped = (a: number) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    tap(a);
  };
  const shape = shapeOf(draft.starters, up);
  const total = draft.shares.reduce((a, b) => a + b, 0);
  const role = open === null ? null : roleOf(draft, open);
  const options = open === null ? [] : targets(draft, open);
  const where = (a: number) => (draft.bench.includes(a) ? c.bench : draft.starters.includes(a) ? `${draft.shares[draft.starters.indexOf(a)] * 10}%, ${positionOf(a)}` : positionOf(a));
  const now = open === null ? null : facts?.(open);
  const lead = (as: "captain" | "vice") => {
    const other = as === "captain" ? "vice" : "captain";
    onChange({ ...draft, [as]: open!, [other]: draft[other] === open ? draft[as] : draft[other] });
  };
  return (
    <>
      {swapping !== null && (
        <div role="status" className="sticky top-2 z-30 mb-3 flex items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-2 text-chalk shadow-lift">
          <span className="text-sm font-medium">{c.swapWith(ASSETS[swapping].code)}</span>
          <button type="button" className="min-h-11 px-2 text-sm font-semibold text-brand" onClick={() => setSwapping(null)}>
            {copy.states.cancel}
          </button>
        </div>
      )}
      {facts && (
        <div className="mb-3 flex items-center gap-2">
          <div className="w-36 shrink-0">
            <Choice label={v.title} value={view} options={[["pitch", v.pitch], ["list", v.list]]} onChange={setView} />
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-2 text-sm font-semibold text-quiet">
            {v.show}
            <SelectMenu compact label={v.show} value={label} options={(Object.keys(v.labels) as Label[]).map((k) => ({ value: k, label: v.labels[k] }))} onChange={(k) => setLabel(k as Label)} />
          </div>
        </div>
      )}
      <div
        ref={area}
        className="select-none [-webkit-touch-callout:none]"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up_}
        onPointerCancel={cancel}
        onContextMenu={(e) => held && e.preventDefault()}
      >
      {view === "list" ? (
        <ul className="card divide-y divide-line px-2">
          {[...draft.starters, ...draft.bench].map((a, i) => (
            <li key={a}>
              <button type="button" onClick={() => tap(a)} className={`flex min-h-14 w-full items-center gap-3 px-2 text-left transition-opacity ${dim(a) ? "opacity-35" : ""} ${swapping === a ? "rounded-2xl ring-2 ring-flare" : ""}`}>
                <Logo id={a} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="num flex items-center gap-2 text-lg font-bold leading-tight">
                    {ASSETS[a].code}
                    {draft.captain === a && <span className="rounded bg-ink px-1.5 text-xs text-chalk">C</span>}
                    {draft.vice === a && <span className="rounded border border-current px-1.5 text-xs">V</span>}
                  </span>
                  <span className="text-xs text-quiet">{i < 5 ? positionOf(a, up) : `${c.bench} ${i - 4}`}</span>
                </span>
                <span className="num text-lg font-bold">{show(a)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
      <div className="relative overflow-hidden rounded-[30px] shadow-lift">
        <Pitch
          squad={draft}
          picked={swapping ?? open}
          onPick={tapped}
          dim={dim}
          flag={flag}
          up={up}
          onFormation={() => setShapes(true)}
          dragging={held?.a ?? null}
          over={over}
          className="min-h-[25rem]"
          under={(a) => show(a)}
        />
        {stamp && (
          <span className="stamp num pointer-events-none absolute bottom-9 left-4 inline-flex -rotate-[8deg] items-center gap-1.5 rounded-xl border-[3px] border-brand bg-ink/85 px-3 py-1.5 text-lg font-extrabold text-brand">
            <Icon name="lock" size={18} />
            {c.stamp}
          </span>
        )}
      </div>
      )}

      <div className="card relative z-10 -mt-5 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-[0.8125rem] font-semibold text-quiet">{c.bench}</h2>
          <button type="button" className="min-h-11 px-2 text-xs font-semibold text-gain" onClick={() => onChange({ ...draft, bench: [draft.bench[1], draft.bench[0]] })}>
            {c.order}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {draft.bench.map((a, i) => (
            <button key={a} type="button" data-asset={a} onClick={() => tapped(a)} aria-pressed={swapping === a} className={`relative flex flex-col items-center gap-1 rounded-2xl bg-line px-3 pb-2.5 pt-3 transition-[opacity,box-shadow] active:scale-[0.98] ${swapping === a ? "ring-2 ring-flare" : ""} ${dim(a) ? "opacity-35" : ""} ${held?.a === a ? "opacity-30" : ""} ${over === a ? "ring-2 ring-brand" : ""}`}>
              <span className="num absolute left-3 top-2 text-sm text-quiet">{i + 1}</span>
              <Shirt id={a} size={64} />
              <span className="num font-head text-lg leading-none">{ASSETS[a].code}</span>
              <span className="text-xs font-semibold text-quiet">{positionOf(a, up)}</span>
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
      </div>
      {held && (
        <span aria-hidden className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-[60%] scale-110 drop-shadow-[0_14px_18px_#02140a80]" style={{ left: held.x, top: held.y }}>
          <Shirt id={held.a} size={84} />
        </span>
      )}
      <Sheet open={shapes} onClose={() => setShapes(false)} title={c.formation}>
        <div className="grid grid-cols-3 gap-2">
          {FORMATIONS.map((f) => {
            const name = f.join("-");
            const can = arrange(draft, f, up);
            return (
              <button
                key={name}
                type="button"
                disabled={!can}
                aria-pressed={name === shape}
                onClick={() => {
                  if (!can) return;
                  onChange(can.squad);
                  if (can.up !== up) setEuroUp(can.up);
                  setShapes(false);
                }}
                className={`num min-h-16 rounded-2xl bg-card text-xl font-extrabold shadow-lift transition-transform active:scale-95 disabled:opacity-35 disabled:shadow-none ${name === shape ? "ring-2 ring-brand" : ""}`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </Sheet>

      {children}

      <Part title={c.drawer}>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[...ASSETS].sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position)).map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => tap(a.id)} className={`card flex w-full items-center gap-2.5 p-3 text-left transition-opacity ${swapping === a.id ? "ring-2 ring-flare" : draft.starters.includes(a.id) ? "ring-2 ring-brand" : ""} ${dim(a.id) ? "opacity-35" : ""}`}>
                <Logo id={a.id} size={34} />
                <span className="min-w-0">
                  <span className="num block text-[1.0625rem] font-bold leading-tight">{a.code}</span>
                  <span className="block text-xs text-quiet">{positionOf(a.id)}</span>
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
              <Ground faint />
              <Logo id={open} size={52} />
              <p>
                <span className="num block text-xl font-bold">{positionOf(open)}</span>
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
              <div className="mb-2 flex items-center justify-between">
                <p className="font-semibold">{c.swap}</p>
                <button type="button" className="min-h-11 px-2 text-sm font-semibold text-gain" onClick={() => { setSwapping(open); setOpen(null); }}>
                  {c.onPitch}
                </button>
              </div>
              <ul className="grid gap-2">
                {options.map((a) => (
                  <Pick
                    key={a}
                    id={a}
                    note={where(a)}
                    onClick={() => {
                      onChange(exchange(draft, open, a));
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
