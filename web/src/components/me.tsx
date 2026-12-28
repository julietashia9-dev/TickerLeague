"use client";
import Link from "next/link";
import { useVersion } from "@/lib/version";
import { useCallback, useEffect, useState } from "react";
import { copy, DIVISIONS, REAL } from "@/copy";
import { ASSETS } from "@/game/assets";
import { clubName } from "@/config/clubs";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { explorer, read, v, type Val } from "@/lib/chain";
import type { Entry } from "@/lib/service";
import { day, dollars, ordinal, percent, short, toUnits, tone, units } from "@/lib/words";
import { Crest } from "./club-picker";
import { Icon } from "./icons";
import { Logo } from "./shirt";
import { Empty, Part, Sheet, Title, Wait, Working } from "./ui";

export interface OnChainPot {
  manager: string; holdings: bigint[]; put_in: bigint; best: bigint; mode: number; floor: bigint; rate: bigint; approved: number | null; leaving: boolean;
}
export interface PotNow extends OnChainPot { id: number; value: number }
export interface VaultNow { cash: number; pots: PotNow[] }

/** Cash and every pot, read straight from the player's own vault. */
export function useVault(vault: string | null | undefined): { data: VaultNow | null; reload: () => Promise<void> } {
  const [data, setData] = useState<VaultNow | null>(null);
  const reload = useCallback(async () => {
    if (!vault) return;
    const [cash, ids] = await Promise.all([read<bigint>(vault, "cash"), read<number[]>(vault, "pots")]);
    const pots = await Promise.all(
      ids.map(async (id) => {
        const [pot, value] = await Promise.all([read<OnChainPot>(vault, "pot", v.u32(id)), read<bigint>(vault, "value", v.u32(id))]);
        return { ...pot, id, value: units(value) };
      }),
    );
    setData({ cash: units(cash), pots });
  }, [vault]);
  useEffect(() => {
    const go = () => reload().catch(() => null);
    const first = setTimeout(go, 0);
    const timer = setInterval(go, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [reload]);
  return { data, reload };
}

/** Won, never bought: each badge is worked out from the season's own record. */
export function badges(entries: Entry[], played: (e: Entry) => boolean): string[] {
  const done = entries.filter((e) => e.season > 0 && played(e));
  return done.flatMap((e) => {
    const out = [copy.badges.season(e.season)];
    if (e.place === 1) out.push(copy.badges.first(DIVISIONS[e.division], e.season));
    else if (e.place <= 3) out.push(copy.badges.podium(DIVISIONS[e.division], e.season));
    if (e.ret > 0.03) out.push(copy.badges.gain(e.season));
    return out;
  });
}

export function AmountField({ value, onChange, max, label }: { value: string; onChange: (v: string) => void; max?: number; label: string }) {
  return (
    <label className="block">
      <span className="mb-2 flex justify-between font-semibold">
        {label}
        {max !== undefined && (
          <button type="button" className="min-h-6 text-sm text-gain" onClick={() => onChange(String(Math.floor(max * 100) / 100))}>
            {dollars(max)}
          </button>
        )}
      </span>
      <span className="relative block">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-quiet">$</span>
        <input className="field num !pl-8 !text-xl font-bold" inputMode="decimal" value={value} onChange={(e) => /^\d*\.?\d{0,2}$/.test(e.target.value) && onChange(e.target.value)} />
      </span>
    </label>
  );
}

export function Me() {
  const { me, session, state, act, busy, say } = useApp();
  const vault = useVault(me.data?.vault);
  const version = useVersion(me.data?.vault);
  const [sheet, setSheet] = useState<"put" | "withdraw" | "take" | null>(null);
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const c = copy.me;
  if (session === null) return <><Title>{c.title}</Title><Empty text={c.signedOut} go={c.signIn} href="/signin" icon="me" /></>;
  if (me.data === null) return <><Title>{c.title}</Title><Empty text={copy.matchday.empty} go={copy.name.go} href="/name" icon="me" /></>;
  if (!me.data) return <Wait on={me} rows={6} />;
  const p = me.data;
  const own = vault.data?.pots.find((x) => x.id === 0);
  const [n, target] = [Number(amount), to.trim()];
  const goodTo = /^[GC][A-Z2-7]{55}$/.test(target);
  const shut = async (ok: unknown) => {
    if (!ok) return;
    setSheet(null);
    setAmount("");
    await vault.reload();
  };
  const out = async (fn: "withdraw" | "withdraw_assets", assets: number[], args: Val[]) => {
    try {
      const { makeRoom } = await import("@/lib/wallet");
      await makeRoom(session!, target, assets);
    } catch {
      say(copy.states.wrong, true);
      return null;
    }
    return act(fn === "withdraw" ? "withdraw" : "take", p.vault!, fn, args);
  };
  const won = badges(p.entries, (e) => (state.data?.season ?? 0) > e.season || !state.data?.playing);
  return (
    <>
      <Title aside={<Link href="/settings" aria-label={copy.settings.title} className="grid size-11 place-items-center rounded-full bg-card shadow-lift"><Icon name="cog" /></Link>}>{p.name}</Title>
      <p className="-mt-3 mb-5 flex items-center gap-2 text-quiet">{p.club > 0 && <Crest id={p.club} size={26} />}{[clubName(p.club), p.division !== null && DIVISIONS[p.division]].filter(Boolean).join(" · ")}</p>

      {version.old && (
        <div className="card mb-4 flex items-center justify-between gap-3 p-4">
          <p className="text-sm font-semibold">{copy.settings.old}</p>
          <button type="button" className="btn btn-main shrink-0" disabled={!!busy} onClick={async () => (await act("update", p.vault!, "use_version", [v.str(version.latest!)])) && version.again()}>
            <Working on={busy === "update"}>{copy.settings.update}</Working>
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-[28px] bg-ink text-chalk shadow-lift">
        <div className="grid grid-cols-2 divide-x divide-chalk/10">
          <div className="p-5">
            <p className="text-sm text-chalk/75">{c.own}</p>
            <p className="num mt-1 text-[2.125rem] font-extrabold leading-none">{own ? dollars(own.value) : "…"}</p>
            {own && Number(own.put_in) > 0 && <p className={`num mt-1.5 font-semibold ${own.value < units(own.put_in) - 0.01 ? "text-[#ff9b84]" : "text-brand"}`}>{percent(own.value / units(own.put_in) - 1)}</p>}
          </div>
          <div className="p-5">
            <p className="text-sm text-chalk/75">{c.cash}</p>
            <p className="num mt-1 text-[2.125rem] font-extrabold leading-none">{vault.data ? dollars(vault.data.cash) : "…"}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-px bg-chalk/10 text-[0.9375rem] font-semibold">
          <Link href="/add-money" className="grid min-h-13 place-items-center bg-ink hover:bg-chalk/5">{c.add}</Link>
          <button type="button" onClick={() => setSheet("put")} className="min-h-13 bg-ink hover:bg-chalk/5">{c.put}</button>
          <button type="button" onClick={() => setSheet("withdraw")} className="min-h-13 bg-ink hover:bg-chalk/5">{c.withdraw}</button>
          <button type="button" onClick={() => setSheet("take")} className="min-h-13 bg-ink hover:bg-chalk/5">{c.take}</button>
        </div>
      </div>
      {p.vault && (
        <a href={explorer("contract", p.vault)} target="_blank" rel="noreferrer" className="mt-3 flex min-h-11 items-center justify-between text-sm text-quiet">
          <span>{c.vault} <span className="num font-semibold text-text">{short(p.vault)}</span>. {c.onlyYou}</span>
          <Icon name="out" size={16} />
        </a>
      )}

      {own && own.holdings.some((h) => h > 0n) && (
        <ul className="card mt-4 divide-y divide-line px-4">
          {own.holdings.map((h, i) => h > 0n && (
            <li key={i} className="flex min-h-13 items-center gap-3">
              <Logo id={i} size={28} />
              <span className="flex-1 font-medium">{ASSETS[i].code}</span>
              <span className="num font-bold">{(Number(h) / (i === 7 ? 1e8 : 1e7)).toLocaleString("en-US", { maximumFractionDigits: i === 7 ? 6 : 2 })}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Link href="/following" className="btn">{copy.following.title}</Link>
        <Link href="/followers" className="btn">{copy.followers.title}</Link>
      </div>

      <Part title={c.badges}>
        {won.length ? (
          <ul className="flex flex-wrap gap-2">
            {won.map((b) => <li key={b} className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-semibold shadow-lift"><Icon name="trophy" size={17} className="text-gain" />{b}</li>)}
          </ul>
        ) : <p className="text-quiet">{c.noBadges}</p>}
      </Part>

      <Part title={c.history} action={<Link href="/history" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold">{copy.gwHistory.open}<Icon name="go" size={14} className="text-gain" /></Link>}>
        <History entries={p.entries} />
      </Part>

      {p.trades.length > 0 && (
        <Part title={c.trades}>
          <ul className="card divide-y divide-line px-4">
            {p.trades.slice(0, 8).map((t) => (
              <li key={t.id}>
                <a href={explorer("tx", t.tx)} target="_blank" rel="noreferrer" className="flex min-h-14 items-center gap-3">
                  <span className="flex-1 text-sm text-quiet">{day(t.at)}</span>
                  <span className="num font-bold">{dollars(units(t.after))}</span>
                  <Icon name="out" size={16} className="text-quiet" />
                </a>
              </li>
            ))}
          </ul>
        </Part>
      )}

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === "put" ? c.put : sheet === "take" ? c.take : c.withdraw}>
        {sheet === "put" && (
          <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); await shut(await act("put", p.vault!, "assign", [v.u32(0), v.i128(toUnits(n))])); }}>
            <AmountField label={c.amount} value={amount} onChange={setAmount} max={vault.data?.cash} />
            <button className="btn btn-main min-h-14" disabled={n < 10 || !!busy}><Working on={busy === "put"}>{c.put}</Working></button>
          </form>
        )}
        {sheet === "withdraw" && (
          <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); await shut(await out("withdraw", [0], [v.addr(target), v.i128(toUnits(n))])); }}>
            <AmountField label={c.amount} value={amount} onChange={setAmount} max={vault.data?.cash} />
            <label className="block"><span className="mb-2 block font-semibold">{c.to}</span><input className="field text-sm" value={to} onChange={(e) => setTo(e.target.value)} spellCheck={false} autoComplete="off" /></label>
            <button className="btn btn-main min-h-14" disabled={!goodTo || !(n > 0) || !!busy}><Working on={busy === "withdraw"}>{c.withdraw}</Working></button>
            {own && own.value > 0 && <button type="button" className="btn" disabled={!!busy} onClick={async () => shut(await act("sell", p.vault!, "leave", [v.u32(0)]))}><Working on={busy === "sell"}>{c.sell}</Working></button>}
          </form>
        )}
        {sheet === "take" && (
          <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); await shut(await out("withdraw_assets", (own?.holdings ?? []).flatMap((h, i) => (h > 0n ? [i] : [])), [v.u32(0), v.addr(target)])); }}>
            <p className="text-quiet">{c.takeLead}</p>
            <label className="block"><span className="mb-2 block font-semibold">{c.to}</span><input className="field text-sm" value={to} onChange={(e) => setTo(e.target.value)} spellCheck={false} autoComplete="off" /></label>
            <button className="btn btn-main min-h-14" disabled={!goodTo || !!busy}><Working on={busy === "take"}>{c.take}</Working></button>
          </form>
        )}
      </Sheet>
    </>
  );
}

export function History({ entries }: { entries: Entry[] }) {
  const rows = entries.filter((e) => !e.house);
  if (!rows.length) return <p className="text-quiet">{copy.result.none}</p>;
  return (
    <ul className="card divide-y divide-line px-4">
      {rows.map((e) => (
        <li key={`${e.season}${e.division}`} className="flex min-h-14 items-center gap-3">
          <span className="flex-1">
            <span className="block font-medium leading-tight">{e.season ? `${copy.me.season} ${e.season}` : copy.matchday.preseason}</span>
            <span className="text-sm text-quiet">{DIVISIONS[e.division]}{e.division < 2 ? `, ${REAL.toLowerCase()}` : ""}</span>
          </span>
          <span className="num text-lg font-bold">{ordinal(e.place)}</span>
          <span className="num w-14 text-right font-bold">{signed(e.points / 10)}</span>
          <span className={`num w-16 text-right font-semibold ${tone(e.ret)}`}>{percent(e.ret)}</span>
        </li>
      ))}
    </ul>
  );
}
