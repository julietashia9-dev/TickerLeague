"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copy, explain } from "@/copy";
import { clubId, CLUBS } from "@/config/clubs";
import { useApp } from "@/lib/app";
import { ask, type Player } from "@/lib/service";
import { v } from "@/lib/chain";
import { installWay } from "@/lib/install";
import { askPasskey, lookForPasskey, setOpen } from "@/lib/passkey";
import type { Session } from "@/lib/wallet";
import { WALLETS, walletsHere, type WalletId } from "@/lib/wallets";
import { Icon } from "./icons";
import { Shirt } from "./shirt";
import { Logotype } from "./logotype";
import { Sheet, Working } from "./ui";

export function Frame({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-10 pt-6">
      <Link href="/">
        <Logotype />
      </Link>
      <div className="my-auto rounded-[32px] bg-sheet p-6 shadow-lift sm:p-8">
        <h1 className="text-[2.375rem] font-extrabold leading-[0.98]">{title}</h1>
        {lead && <p className="mt-3 text-quiet">{lead}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </main>
  );
}

type Way = "create" | "elsewhere" | WalletId;

export function SignIn() {
  const { setSession, say } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState<Way | null>(null);
  const [wrong, setWrong] = useState<WalletId | null>(null);
  const [here, setHere] = useState<WalletId[]>(["varial"]);
  // Extensions add themselves to the page a moment after it loads.
  useEffect(() => {
    const looks = [0, 600, 2_000].map((ms) => setTimeout(() => setHere(walletsHere()), ms));
    return () => looks.forEach(clearTimeout);
  }, []);
  const c = copy.signIn;
  async function go(how: Way) {
    setBusy(how);
    try {
      // A passkey this phone already holds always comes before making another account.
      const held = how === "create" ? await lookForPasskey() : how === "elsewhere" ? await askPasskey() : null;
      const w = await import("@/lib/wallet");
      const session: Session = held ? await w.openWith(held) : how === "create" || how === "elsewhere" ? await w.createPasskey() : await w.connectWallet(how);
      setSession(session);
      router.push(await firstStop(session));
    } catch (e) {
      if (e instanceof (await import("@/lib/wallet")).WrongNetwork) setWrong(how as WalletId);
      else say(explain(e), true);
      setBusy(null);
    }
  }
  return (
    <Frame title={c.title} lead={c.lead}>
      <div className="mb-7 flex justify-center -space-x-3" aria-hidden>
        <Shirt id={4} size={74} />
        <span className="z-10 -mt-3">
          <Shirt id={7} size={92} band="C" />
        </span>
        <Shirt id={6} size={74} />
      </div>
      <button type="button" disabled={!!busy} onClick={() => go("create")} className="btn btn-main min-h-14 w-full">
        <Working on={busy === "create"} text={copy.name.working}>
          <Icon name="key" size={20} />
          {c.create}
        </Working>
      </button>
      <p className="mt-7 text-center text-xs text-quiet">{c.walletLead}</p>
      <div className="mt-2 grid gap-2">
        {here.map((id) => (
          <button key={id} type="button" disabled={!!busy} onClick={() => go(id)} className="btn btn-quiet w-full">
            <Working on={busy === id}>
              <Icon name="wallet" size={20} />
              {c.connect(WALLETS[id])}
            </Working>
          </button>
        ))}
      </div>
      <button type="button" disabled={!!busy} onClick={() => go("elsewhere")} className="mx-auto mt-2 block min-h-11 px-3 text-xs text-quiet underline underline-offset-4">
        <Working on={busy === "elsewhere"}>{c.elsewhere}</Working>
      </button>
      <Sheet open={!!wrong} onClose={() => setWrong(null)} title={wrong ? c.network(WALLETS[wrong]) : ""}>
        {wrong === "varial" && <VarialMenu />}
        <p className="mt-4 text-quiet">{wrong && wrong !== "varial" ? c.networkOther(WALLETS[wrong]) : c.networkLead}</p>
        <button type="button" className="btn btn-main mt-5 w-full" onClick={() => { const again = wrong; setWrong(null); if (again) go(again); }}>
          {copy.states.retry}
        </button>
      </Sheet>
    </Frame>
  );
}

/** Where a player goes once they're in: to name themselves, to pick a squad, or to the match. */
export async function firstStop(session: Session): Promise<string> {
  setOpen();
  const known = await ask<Player>(`player/${session.address}`);
  return known ? (known.squads.length ? "/matchday" : "/squad") : "/name";
}

/** Varial's own menu, with the setting the league needs marked. The names are Varial's. */
function VarialMenu() {
  return (
    <svg viewBox="0 0 320 190" className="w-full rounded-2xl bg-[#161616]" role="img" aria-label={copy.signIn.networkLead}>
      <rect x="14" y="14" width="150" height="34" rx="17" fill="#232323" />
      <circle cx="34" cy="31" r="6" fill="#30a46c" />
      <path d="m142 28 5 5 5-5" stroke="#999" strokeWidth="2" fill="none" />
      {["Main Net", "Test Net", "Futurenet"].map((name, i) => (
        <g key={name} transform={`translate(14 ${60 + i * 40})`}>
          <rect width="292" height="34" rx="8" fill={i === 1 ? "#1f3d2a" : "#1e1e1e"} stroke={i === 1 ? "#44cf6c" : "none"} strokeWidth="2.500" />
          <circle cx="20" cy="17" r="6" fill={["#30a46c", "#d36cff", "#ff8b3d"][i]} />
          <text x="38" y="22" fill="#ededed" fontSize="14" fontFamily="sans-serif">{name}</text>
          {i === 1 && <path d="m264 17 5 5 9-10" stroke="#44cf6c" strokeWidth="3" fill="none" strokeLinecap="round" />}
        </g>
      ))}
    </svg>
  );
}

export function PickName() {
  const { act, busy, session } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [taken, setTaken] = useState(false);
  const c = copy.name;
  const good = /^[A-Za-z0-9]{3,16}$/.test(name);
  useEffect(() => {
    if (session === null) router.replace("/signin");
  }, [session, router]);
  useEffect(() => {
    if (!good) return;
    const t = setTimeout(async () => setTaken(!!(await ask<{ taken: boolean }>(`name/${name}`).catch(() => null))?.taken), 350);
    return () => clearTimeout(t);
  }, [name, good]);
  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !good || taken) return;
    const done = await act("join", "door", "enter", [v.addr(session.address), v.str(name), v.u32(clubId(club))]);
    if (done) router.push(installWay() ? "/install" : "/squad");
  }
  return (
    <Frame title={c.title}>
      <form onSubmit={join} className="grid gap-6">
        <label className="block">
          <span className="mb-2 block font-semibold">{c.field}</span>
          <input
            className="field"
            value={name}
            onChange={(e) => {
              setName(e.target.value.trim());
              setTaken(false);
            }}
            maxLength={16}
            autoComplete="nickname"
            autoCapitalize="words"
            spellCheck={false}
            aria-invalid={taken}
            aria-describedby="name-hint"
          />
          <span id="name-hint" className={`mt-2 block text-sm ${taken ? "font-semibold text-loss" : "text-quiet"}`}>
            {taken ? c.taken : c.hint}
          </span>
        </label>
        <label className="block">
          <span className="mb-2 block font-semibold">{c.club}</span>
          <ClubPicker value={club} onChange={setClub} />
          <span className="mt-2 block text-sm text-quiet">{c.clubHint}</span>
        </label>
        <button type="submit" disabled={!good || taken || !!busy} className="btn btn-main min-h-14">
          <Working on={busy === "join"} text={c.working}>
            {c.go}
          </Working>
        </button>
      </form>
    </Frame>
  );
}

export function ClubPicker({ value, onChange }: { value: string; onChange: (club: string) => void }) {
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{copy.name.none}</option>
      {CLUBS.map(([league, clubs]) => (
        <optgroup key={league} label={league}>
          {clubs.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
