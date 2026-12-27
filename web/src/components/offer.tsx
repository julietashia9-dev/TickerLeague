"use client";
/** The Championship offer, for real and in the replay. */
import { useState } from "react";
import { copy } from "@/copy";
import { dollars, ordinal } from "@/lib/words";
import { Icon } from "./icons";

/** How a season ended for random legal squads over ten past four-week stretches. See the PRD's section 3. */
const ENDED = { best: 1.033, middle: 0.985, worst: 0.935 };

function Slider({ label, value, onChange, min, max, step }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step: number }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm">{label}</span>
        <span className="num text-xl font-bold">{dollars(value, 0)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-2 h-11 w-full accent-gold" />
    </label>
  );
}

export function Offer({ place, replay, busy, onGo, onStay }: { place: number; replay?: boolean; busy?: boolean; onGo: () => void; onStay: () => void }) {
  const [own, setOwn] = useState(100);
  const [behind, setBehind] = useState(1000);
  const c = copy.offer;
  const tag = replay && <span className="rounded-full bg-ink/15 px-2 py-0.5 text-xs">{c.replay}</span>;
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-4 rounded-2xl border-2 border-gold bg-gold/15 p-4">
        <Icon name="trophy" size={38} className="text-goldtext" />
        <p className="num text-2xl font-bold leading-tight">{c.finished(ordinal(place))}</p>
      </div>
      <ul className="grid gap-2 text-[0.9375rem]">
        {[c.c1, c.c2].map((x) => (
          <li key={x} className="flex gap-2.5">
            <Icon name="check" size={18} className="mt-0.5 text-goldtext" />
            {x}
          </li>
        ))}
      </ul>
      <div className="card p-4">
        <Slider label={c.slider} value={own} onChange={setOwn} min={10} max={500} step={10} />
        <dl className="grid grid-cols-3 gap-2 text-center">
          {(["best", "middle", "worst"] as const).map((k) => (
            <div key={k} className="rounded-xl bg-line px-1 py-2.5">
              <dt className="label">{c[k]}</dt>
              <dd className={`num text-xl font-bold ${ENDED[k] < 1 ? "text-loss" : "text-gain"}`}>{dollars(own * ENDED[k])}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 border-t border-line pt-4">
          <Slider label={c.behind} value={behind} onChange={setBehind} min={100} max={5000} step={100} />
          <p className="num text-right text-xl font-bold text-gain">{dollars(behind * 0.025 * 0.1)}</p>
        </div>
      </div>
      <p className="text-center text-sm font-semibold">{c.past}</p>
      <div className="grid gap-2.5">
        <button type="button" disabled={busy} onClick={onGo} className="btn btn-gold min-h-14">
          {c.go} {tag}
        </button>
        <button type="button" disabled={busy} onClick={onStay} className="btn min-h-13">
          {c.stay} {tag}
        </button>
      </div>
    </div>
  );
}
