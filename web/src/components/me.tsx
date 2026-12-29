"use client";
import { SlideToConfirm } from "./slide-to-confirm";
import Link from "next/link";
import { useVersion } from "@/lib/version";
import { useCallback, useEffect, useState } from "react";
import { copy, DIVISIONS, REAL } from "@/copy";
import { clubName } from "@/config/clubs";
import { signed } from "@/game/squad";
import { useApp } from "@/lib/app";
import { StrKey } from "@stellar/stellar-sdk";
import { explorer, league, read, v, type Val } from "@/lib/chain";
import type { Entry } from "@/lib/service";
import { day, dollars, ordinal, percent, short, toUnits, tone, units } from "@/lib/words";
import { Crest } from "./club-picker";
import { Icon } from "./icons";
import { Actions, Balance, HIDDEN, Holdings, Shelves, useHidden } from "./me-money";
import { Choice, Empty, Sheet, Title, Wait, Working } from "./ui";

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
    const go = () => reload().catch((e) => console.error("vault", e));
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

function AddressField({ label, value, onChange, bad, ours }: { label: string; value: string; onChange: (v: string) => void; bad: boolean; ours: boolean }) {
  return (
    <label className="block">
      <span className="mb-2 block font-semibold">{label}</span>
      <input className="field text-sm" value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={bad} aria-describedby={bad ? "to-bad" : undefined} />
      {bad && <span id="to-bad" className="mt-2 block text-sm font-semibold text-loss">{ours ? copy.me.oursTo : copy.me.badTo}</span>}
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
  const [share, setShare] = useState(25);
  const [hidden] = useHidden();
  const c = copy.me;
  if (session === null) return <><Title>{c.title}</Title><Empty text={c.signedOut} go={c.signIn} href="/signin" icon="me" /></>;
  if (me.data === null) return <><Title>{c.title}</Title><Empty text={copy.matchday.empty} go={copy.name.go} href="/name" icon="me" /></>;
  if (!me.data) return <Wait on={me} rows={6} />;
  const p = me.data;
  const own = vault.data?.pots.find((x) => x.id === 0);
  const [n, target] = [Number(amount), to.trim()];
  // A real address, checksum and all, that isn't this vault or one of the league's own contracts.
  const ours = target === p.vault || Object.values(league.contracts).includes(target) || league.tokens.includes(target);
  const goodTo = (StrKey.isValidEd25519PublicKey(target) || StrKey.isValidContract(target)) && !ours;
  const cash = vault.data?.cash ?? 0;
  const canSell = !!own && own.value > 0 && !own.leaving;
  const shut = async (ok: unknown) => {
    if (!ok) return;
    setSheet(null);
    setAmount("");
    await vault.reload();
  };
  // A slice of the squad marked for sale sits in a pot of its own until the next pass sells it.
  const selling = !!own?.leaving || !!vault.data?.pots.some((x) => x.id > 0 && x.manager === p.player);
  const sellNow = async () => {
    if (share === 100) return shut(await act("sell", p.vault!, "leave", [v.u32(0)]));
    shut(await act("sellsome", p.vault!, "sell_some", [v.i128(share * 100)]));
  };
  const sellPart = own && (
    <>
      <span className="font-semibold">{c.sellFrom}</span>
      <Choice label={c.sellFrom} value={share} options={[[25, "25%"], [50, "50%"], [75, "75%"], [100, c.sellAll]]} onChange={setShare} />
      {share < 100 && version.old ? (
        // Selling part of a squad came with a newer vault. Moving to it is its own step, never part of a sale.
        <button type="button" className="btn btn-main" disabled={!!busy} onClick={async () => (await act("update", p.vault!, "use_version", [v.str(version.latest!)])) && version.again()}>
          <Working on={busy === "update"}>{c.updateFirst(version.latest ?? "")}</Working>
        </button>
      ) : (
      <button type="button" className="btn" disabled={!!busy} onClick={sellNow}>
        <Working on={busy === "sell" || busy === "sellsome"}>{c.sellGo(share === 100 ? c.sellAll.toLowerCase() : `${share}%`, ((own.value * share) / 100).toFixed(2))}</Working>
      </button>
      )}
    </>
  );
  const out = async (fn: "withdraw" | "withdraw_assets", assets: number[], args: Val[]) => {
    try {
      const { makeRoom } = await import("@/lib/wallet");
      await makeRoom(session!, target, assets);
    } catch (e) {
      console.error("make room", e);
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
      <Balance value={own ? own.value : vault.data ? 0 : null} putIn={own ? units(own.put_in) : 0} cash={vault.data ? vault.data.cash : null} selling={(vault.data?.pots ?? []).filter((x) => x.id > 0 && x.manager === p.player).reduce((t, x) => t + x.value, 0)} />
      <Actions onFund={() => setSheet("put")} onWithdraw={() => setSheet("withdraw")} onSend={() => setSheet("take")} />
      {p.vault && (
        <a href={explorer("contract", p.vault)} target="_blank" rel="noreferrer" className="mt-3 flex min-h-11 items-center justify-between text-sm text-quiet">
          <span>{c.vault} <span className="num font-semibold text-text">{short(p.vault)}</span></span>
          <Icon name="out" size={16} />
        </a>
      )}

      {own && <Holdings holdings={own.holdings} prices={state.data?.live?.prices ?? state.data?.open?.prices} />}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Link href="/following" className="btn">{copy.following.title}</Link>
        <Link href="/followers" className="btn">{copy.followers.title}</Link>
      </div>

      <Shelves
        badges={won.length ? (
          <ul className="flex flex-wrap gap-2">
            {won.map((b) => <li key={b} className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-semibold shadow-lift"><Icon name="trophy" size={17} className="text-gain" />{b}</li>)}
          </ul>
        ) : <p className="text-quiet">{c.noBadges}</p>}
        history={<>
          <History entries={p.entries} />
          <Link href="/history" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold">{copy.gwHistory.open}<Icon name="go" size={14} className="text-gain" /></Link>
        </>}
        trades={p.trades.length ? (
          <ul className="card divide-y divide-line px-4">
            {p.trades.slice(0, 8).map((t) => (
              <li key={t.id}>
                <a href={explorer("tx", t.tx)} target="_blank" rel="noreferrer" className="flex min-h-14 items-center gap-3">
                  <span className="flex-1 text-sm text-quiet">{day(t.at)}</span>
                  <span className="num font-bold">{hidden ? HIDDEN : dollars(units(t.after))}</span>
                  <Icon name="out" size={16} className="text-quiet" />
                </a>
              </li>
            ))}
          </ul>
        ) : <p className="text-quiet">{c.noTrades}</p>}
      />

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === "put" ? c.put : sheet === "take" ? c.take : c.withdraw}>
        {sheet === "put" && (
          <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); await shut(await act("put", p.vault!, "assign", [v.u32(0), v.i128(toUnits(n))])); }}>
            <AmountField label={c.amount} value={amount} onChange={setAmount} max={vault.data?.cash} />
            <button className="btn btn-main min-h-14" disabled={n < 10 || n > (vault.data?.cash ?? 0) + 1e-9 || !!busy}><Working on={busy === "put"}>{c.put}</Working></button>
          </form>
        )}
        {sheet === "withdraw" && (
          <form className="grid gap-5" onSubmit={(e) => e.preventDefault()}>
            {selling && <p role="status" className="rounded-2xl bg-brand/18 px-4 py-3 text-[0.9375rem]">{c.selling}</p>}
            {canSell && !cash && (
              <div className="grid gap-3 rounded-2xl bg-card p-4 shadow-lift">
                <p className="text-[0.9375rem]">{c.noCash}</p>
                {sellPart}
              </div>
            )}
            <AmountField label={c.amount} value={amount} onChange={setAmount} max={vault.data?.cash} />
            <AddressField label={c.to} value={to} onChange={setTo} bad={!!target && !goodTo} ours={ours} />
            <SlideToConfirm disabled={!goodTo || !(n > 0) || n > (vault.data?.cash ?? 0) + 1e-9 || (!!busy && busy !== "withdraw")} busy={busy === "withdraw"} onConfirm={async () => shut(await out("withdraw", [0], [v.addr(target), v.i128(toUnits(n))]))}>{c.withdraw}</SlideToConfirm>
            {canSell && !!cash && <div className="grid gap-3 border-t border-line pt-5">{sellPart}</div>}
          </form>
        )}
        {sheet === "take" && (
          <form className="grid gap-5" onSubmit={(e) => e.preventDefault()}>
            <p className="text-quiet">{c.takeLead}</p>
            <AddressField label={c.to} value={to} onChange={setTo} bad={!!target && !goodTo} ours={ours} />
            <SlideToConfirm disabled={!goodTo || (!!busy && busy !== "take")} busy={busy === "take"} onConfirm={async () => shut(await out("withdraw_assets", (own?.holdings ?? []).flatMap((h, i) => (h > 0n ? [i] : [])), [v.u32(0), v.addr(target)]))}>{c.take}</SlideToConfirm>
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
