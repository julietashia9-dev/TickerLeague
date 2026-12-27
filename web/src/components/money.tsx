"use client";
import { useEffect, useMemo, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import qrcode from "qrcode-generator";
import mainnet from "@/config/mainnet.json";
import { countries, ruleFor } from "@/config/countries";
import { copy } from "@/copy";
import type { Player } from "@/lib/service";
import { useApp } from "@/lib/app";
import { v } from "@/lib/chain";
import { ask, useService } from "@/lib/service";
import { dollars, units } from "@/lib/words";
import { Icon } from "./icons";
import { useVault } from "./me";
import { Choice, Empty, Part, Title, Toggle, Working } from "./ui";

/** Real money can only be reached once its contracts are up. */
const upper = mainnet.contracts as Record<string, string> | null;
const COUNTRY = "country";

export function GoReal() {
  const { state } = useApp();
  // Country names come from the browser, so they can only be listed there.
  const [list, setList] = useState<[string, string][]>([]);
  useEffect(() => {
    const t = setTimeout(() => setList(countries()), 0);
    return () => clearTimeout(t);
  }, []);
  const [country, setCountry] = useState("");
  const [age, setAge] = useState(false);
  const [risk, setRisk] = useState(false);
  const c = copy.goReal;
  const rule = country ? ruleFor(country) : null;
  const here = state.data?.country;
  const mismatch = !!country && !!here && here !== country;
  const ready = rule && rule !== "closed" && !mismatch && age && risk;
  return (
    <>
      <Title back="/divisions">{c.title}</Title>
      <div className="grid gap-5 rounded-[28px] border-2 border-gold bg-gold/10 p-5 sm:p-7">
        <label className="block">
          <span className="mb-2 block font-semibold">{c.country}</span>
          <select className="field" value={country} onChange={(e) => { setCountry(e.target.value); localStorage.setItem(COUNTRY, e.target.value); }}>
            <option value="">{c.choose}</option>
            {list.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        {rule === "closed" && <p role="alert" className="rounded-xl bg-card px-4 py-3 font-medium">{c.closed}</p>}
        {rule === "noUsdy" && <p className="rounded-xl bg-card px-4 py-3">{c.noUsdy}</p>}
        {rule && rule !== "closed" && mismatch && <p role="alert" className="rounded-xl bg-card px-4 py-3 font-medium">{c.mismatch}</p>}
        <div className="divide-y divide-line border-y border-line">
          <Toggle label={c.age} on={age} onChange={setAge} />
          <Toggle label={c.risk} on={risk} onChange={setRisk} />
        </div>
        <div>
          <h2 className="text-xl font-bold">{c.limits}</h2>
          <ul className="mt-2 grid gap-1.5 text-[0.9375rem]">
            {[c.l1, c.l2, c.l3].map((x) => <li key={x} className="flex gap-2"><Icon name="check" size={18} className="mt-0.5 text-goldtext" />{x}</li>)}
          </ul>
        </div>
        <button type="button" disabled={!ready || !upper} className="btn btn-gold min-h-14">{c.open}</button>
        {!upper && <p className="text-center text-sm font-medium">{c.soon}</p>}
      </div>
    </>
  );
}

/**
 * The vault's address with a pot's number inside it. The number only tells our service what the
 * money was meant for: if a wallet drops it, the money still lands in the owner's cash.
 */
export const tagged = (vault: string, pot: number) => {
  const raw = new Uint8Array(40);
  raw.set(StrKey.decodeContract(vault));
  new DataView(raw.buffer).setBigUint64(32, BigInt(pot));
  return StrKey.encodeMuxedContract(raw);
};
export const potNames = (p: Player): [number, string][] => [
  [0, copy.addMoney.mySquad],
  ...p.pots.filter((x) => x.pot > 0 && x.open).map((x): [number, string] => [x.pot, x.manager_name ?? ""]),
];

/** The vault's address as a picture a phone can read. Real-money vaults only: money sent anywhere else would be lost. */
export function DepositCode({ address: vault, pots }: { address: string; pots: [number, string][] }) {
  const { say } = useApp();
  const [pot, setPot] = useState(-1);
  const address = pot < 0 ? vault : tagged(vault, pot);
  const path = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(address);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { d, n };
  }, [address]);
  return (
    <div className="card flex flex-col items-center gap-4 p-5">
      <label className="block w-full">
        <span className="mb-2 block font-semibold">{copy.addMoney.goesTo}</span>
        <select className="field" value={pot} onChange={(e) => setPot(+e.target.value)}>
          <option value={-1}>{copy.addMoney.toCash}</option>
          {pots.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <svg viewBox={`-3 -3 ${path.n + 6} ${path.n + 6}`} className="w-52 rounded-xl bg-white" role="img" aria-label={copy.addMoney.address}><path d={path.d} fill="#17342a" /></svg>
      <p className="break-all text-center text-sm">{address}</p>
      <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(address).then(() => say(copy.addMoney.copied))}><Icon name="copy" size={18} />{copy.addMoney.copy}</button>
      {pot >= 0 && (
        <div className="w-full border-t border-line pt-4 text-sm text-quiet">
          <p>{copy.addMoney.plainLead}</p>
          <p className="mt-2 break-all font-medium text-text">{vault}</p>
        </div>
      )}
    </div>
  );
}

interface Arrival { id: string; chain: string; state: string }
function FromChain({ vault }: { vault: string }) {
  const [chain, setChain] = useState("base");
  const [tx, setTx] = useState("");
  const rows = useService<Arrival[]>(`arrivals/${vault}`, 30);
  const c = copy.addMoney;
  const words: Record<string, string> = { waiting: c.waiting, arrived: c.arrived };
  return (
    <form className="card grid gap-4 p-5" onSubmit={async (e) => { e.preventDefault(); await ask("arrivals", { vault, chain, tx }).catch(() => null); setTx(""); rows.reload(); }}>
      <p className="text-quiet">{c.chainLead}</p>
      <Choice label={c.chain} value={chain} onChange={setChain} options={[["base", "Base"], ["arbitrum", "Arbitrum"], ["ethereum", "Ethereum"]]} />
      <input className="field text-sm" aria-label={c.tx} placeholder={c.tx} value={tx} onChange={(e) => setTx(e.target.value.trim())} />
      <button className="btn btn-main" disabled={!/^0x[0-9a-f]{64}$/i.test(tx)}>{c.check}</button>
      {rows.data?.map((a) => <p key={a.id} className="flex justify-between text-sm"><span className="capitalize">{a.chain}</span><span className="font-semibold">{words[a.state] ?? c.failed}</span></p>)}
    </form>
  );
}

interface Meant { id: string; pot: number; amount: string }
/** Money that came in through a tagged address, with one press to put it where it was meant to go. */
function Meant({ p, cash, reload }: { p: Player; cash: number; reload: () => unknown }) {
  const { act, busy } = useApp();
  const came = useService<Meant[]>(p.vault ? `deposits/${p.vault}` : null, 30);
  const [done, setDone] = useState<string[]>([]);
  const names = new Map(potNames(p));
  const rows = (came.data ?? []).filter((d) => names.has(d.pot) && !done.includes(d.id) && units(d.amount) <= cash);
  if (!rows.length) return null;
  return (
    <ul className="card mt-4 divide-y divide-line px-4">
      {rows.map((d) => (
        <li key={d.id} className="flex min-h-16 items-center justify-between gap-3 py-2">
          <span><span className="num text-lg">{dollars(units(d.amount))}</span> {copy.addMoney.arrivedFor} {names.get(d.pot)}</span>
          <button type="button" className="btn" disabled={!!busy} onClick={async () => {
            if (!(await act(d.id, p.vault!, "assign", [v.u32(d.pot), v.i128(BigInt(d.amount))]))) return;
            setDone((x) => [...x, d.id]);
            await reload();
          }}>
            <Working on={busy === d.id}>{copy.addMoney.putThere}</Working>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AddMoney() {
  const { me, act, busy, say } = useApp();
  const vault = useVault(me.data?.vault);
  const c = copy.addMoney;
  if (!me.data) return <><Title back="/me">{c.title}</Title><Empty text={copy.me.signedOut} go={copy.me.signIn} href="/signin" icon="wallet" /></>;
  const real = (me.data.division ?? 4) < 2 && upper;
  return (
    <>
      <Title back="/me">{c.title}</Title>
      <div className="rounded-[26px] bg-ink p-6 text-chalk shadow-lift">
        <p className="text-sm text-chalk/75">{c.cash}</p>
        <p className="num text-5xl font-extrabold">{vault.data ? dollars(vault.data.cash) : "…"}</p>
      </div>
      <Meant p={me.data} cash={vault.data?.cash ?? 0} reload={vault.reload} />
      {!real && (
        <div className="card mt-4 p-5">
          <p className="text-quiet">{c.testLead}</p>
          <button type="button" className="btn btn-main mt-4 min-h-14 w-full" disabled={!!busy} onClick={async () => { if (await act("claim", "market", "claim_test_funds", [v.addr(me.data!.player)])) { say(c.claimed); await vault.reload(); } }}>
            <Working on={busy === "claim"}>{c.test}</Working>
          </button>
        </div>
      )}
      {real ? (
        <>
          <Part title={c.address}><DepositCode address={me.data.vault!} pots={potNames(me.data)} /></Part>
          <Part title={c.chain}><FromChain vault={me.data.vault!} /></Part>
        </>
      ) : (
        <Part title={c.soon}>
          <ul className="card divide-y divide-line px-4">
            {[c.wallet, c.address, c.chain].map((x) => <li key={x} className="flex min-h-14 items-center gap-3 text-quiet"><Icon name="lock" size={18} />{x}</li>)}
          </ul>
        </Part>
      )}
    </>
  );
}
