"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copy, explain } from "@/copy";
import { clubName, LEAGUES } from "@/config/clubs";
import { useApp } from "@/lib/app";
import { ask, type Player } from "@/lib/service";
import { v } from "@/lib/chain";
import { installWay } from "@/lib/install";
import { askPasskey, lookForPasskey, namePasskey, setOpen } from "@/lib/passkey";
import type { Session } from "@/lib/wallet";
import { WALLETS, walletsHere, type WalletId } from "@/lib/wallets";
import { ClubGrid, Crest, LeagueList } from "./club-picker";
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
    <Frame title={c.title}>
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

const STEPS = 4;

/** Joining, one question a screen: name, league, club, then a last look before the vault opens. */
export function PickName() {
  const { act, busy, session } = useApp();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [league, setLeague] = useState<number | null>(null);
  const [club, setClub] = useState(0);
  const [taken, setTaken] = useState(false);
  const c = copy.name;
  const good = /^[A-Za-z0-9]{3,16}$/.test(name);
  useEffect(() => {
    if (session === null) router.replace("/signin");
  }, [session, router]);
  // Checked as they type, and again on Continue, so a name that's gone is caught here, not at the end.
  const [checking, setChecking] = useState(false);
  const isTaken = async (n: string) => !!(await ask<{ taken: boolean }>(`name/${n}`).catch(() => null))?.taken;
  useEffect(() => {
    if (!good) return;
    let live = true;
    const t = setTimeout(async () => {
      const got = await isTaken(name);
      if (live) setTaken(got);
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name, good]);
  async function named() {
    if (!good || taken || checking) return;
    setChecking(true);
    const gone = await isTaken(name);
    setChecking(false);
    setTaken(gone);
    if (!gone) go(1);
  }
  const go = (to: number) => {
    setStep(to);
    window.scrollTo({ top: 0 });
  };
  async function join() {
    if (!session || !good || taken) return;
    const done = await act("join", "door", "enter", [v.addr(session.address), v.str(name), v.u32(club)]);
    if (!done) return;
    if (session.kind === "passkey") namePasskey(name);
    router.push(installWay() ? "/install" : "/squad");
  }
  const title = [c.title, c.leagueTitle, league === null ? c.clubTitle : LEAGUES[league].name, c.readyTitle][step];
  const next: [string, boolean, () => void] | null =
    step === 0 ? [c.go, good && !taken && !checking, named] : step === 2 ? [c.go, club > 0, () => go(3)] : step === 3 ? [c.open, true, join] : null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
        {step > 0 ? (
          <button type="button" onClick={() => go(step === 3 && !club ? 1 : step - 1)} disabled={!!busy} aria-label={c.back} className="grid size-11 place-items-center rounded-full">
            <Icon name="back" />
          </button>
        ) : (
          <span />
        )}
        <ol className="flex justify-center gap-1.5" aria-label={c.step(step + 1, STEPS)}>
          {Array.from({ length: STEPS }, (_, i) => (
            <li key={i} className={`h-1 rounded-full transition-all duration-300 ${i === step ? "w-6 bg-text" : i < step ? "w-3 bg-text/50" : "w-3 bg-line"}`} />
          ))}
        </ol>
      </div>
      <div key={step} className="mt-8 flex-1 animate-[rise_.35s_cubic-bezier(.22,1,.36,1)]">
        <h1 className="text-[2.125rem] font-extrabold leading-[1.02]">{title}</h1>
        <div className="mt-7">
          {step === 0 && (
            <form onSubmit={(e) => { e.preventDefault(); void named(); }}>
              <label className="block">
                <span className="sr-only">{c.field}</span>
                <input
                  className="field !min-h-16 !text-xl"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value.trim());
                    setTaken(false);
                  }}
                  placeholder={c.field}
                  maxLength={16}
                  autoFocus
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
            </form>
          )}
          {step === 1 && (
            <>
              <LeagueList value={league} onPick={(l) => { if (l !== league) setClub(0); setLeague(l); go(2); }} />
              <button type="button" onClick={() => { setClub(0); setLeague(null); go(3); }} className="mx-auto mt-5 flex min-h-11 items-center font-semibold text-quiet underline-offset-4 hover:underline">
                {c.noClub}
              </button>
            </>
          )}
          {step === 2 && league !== null && <ClubGrid league={league} value={club} onPick={setClub} />}
          {step === 3 && (
            <div className="rounded-[28px] bg-ink p-5 text-chalk shadow-lift">
              <div className="flex items-start justify-between gap-3">
                {club ? <Crest id={club} size={64} /> : <span className="grid size-16 place-items-center rounded-[28%] bg-chalk/10"><Icon name="me" size={30} /></span>}
                <span className="rounded-full bg-chalk/10 px-3 py-1.5 text-sm font-semibold">{c.division}</span>
              </div>
              <p className="mt-10 truncate text-[2rem] font-extrabold leading-none">{name}</p>
              <p className="mt-2 text-chalk/70">{club ? clubName(club) : c.none}</p>
            </div>
          )}
        </div>
      </div>
      {next && (
        <div className="sticky bottom-[max(1.25rem,env(safe-area-inset-bottom))] mt-6 bg-gradient-to-t from-ground from-60% pt-3">
          <button type="button" disabled={!next[1] || !!busy} onClick={next[2]} className="btn btn-main min-h-14 w-full">
            <Working on={busy === "join"} text={c.working}>
              {next[0]}
            </Working>
          </button>
        </div>
      )}
    </main>
  );
}
