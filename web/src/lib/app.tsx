"use client";
/** Who's playing, what time it is on the network, and how to act. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { copy, explain } from "@/copy";
import { league, read, type Val } from "./chain";
import { holdInstallPrompt } from "./install";
import { useService, type Loaded, type Player, type State } from "./service";
import type { Done, Session } from "./wallet";

interface App {
  /** Undefined until the phone's storage has been read. */
  session: Session | null | undefined;
  setSession: (s: Session | null) => void;
  state: Loaded<State>;
  me: Loaded<Player>;
  /** Seconds on Stellar's clock. Zero until known. */
  now: number;
  /** Trading stopped for safety, or the network was wiped and we're setting up again. */
  trouble: "paused" | "reset" | null;
  busy: string | null;
  /** The action the progress ring is showing, and how it went. */
  progress: { what: string; phase: "work" | "done" | "fail"; error?: string } | null;
  clearProgress: () => void;
  note: { text: string; bad: boolean } | null;
  say: (text: string, bad?: boolean) => void;
  /** Asks the player to approve one action and sends it. Returns null if it didn't happen. */
  act: (what: string, to: string, fn: string, args: Val[]) => Promise<Done | null>;
}
const Context = createContext<App | null>(null);
export const useApp = () => useContext(Context)!;
export { league };

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<App["progress"]>(null);
  const clearProgress = useCallback(() => setProgress(null), []);
  const [note, setNote] = useState<App["note"]>(null);
  const [tick, setTick] = useState(0);
  const state = useService<State>("state", 20);
  const me = useService<Player>(session ? `player/${session.address}` : null, 30);

  useEffect(() => {
    const read = setTimeout(async () => setSession((await import("./wallet")).lastSession()), 0);
    const timer = setInterval(() => setTick(Math.floor(Date.now() / 1000)), 1_000);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js");
    const letGo = holdInstallPrompt();
    return () => {
      letGo();
      clearTimeout(read);
      clearInterval(timer);
    };
  }, []);

  const [trouble, setTrouble] = useState<App["trouble"]>(null);
  useEffect(() => {
    const look = () =>
      read<boolean>("registry", "paused")
        .then((p) => setTrouble(p ? "paused" : null))
        .catch((e) => /MissingValue|non-existing|not found/i.test(String(e)) && setTrouble("reset"));
    const first = setTimeout(look, 1_500);
    const timer = setInterval(look, 120_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const [skew, setSkew] = useState(0);
  const told = state.data?.now;
  useEffect(() => {
    if (!told || state.staleSince) return;
    const t = setTimeout(() => setSkew(told - Math.floor(Date.now() / 1000)), 0);
    return () => clearTimeout(t);
  }, [told, state.staleSince]);

  const say = useCallback((text: string, bad = false) => {
    setNote({ text, bad });
    setTimeout(() => setNote((n) => (n?.text === text ? null : n)), 6_000);
  }, []);
  const act = useCallback<App["act"]>(
    async (what, to, fn, args) => {
      if (!session) {
        say(copy.states.signFirst, true);
        return null;
      }
      setBusy(what);
      setProgress({ what, phase: "work" });
      try {
        const { act: run } = await import("./wallet");
        const done = await run(session, to, fn, args);
        await Promise.all([me.reload(), state.reload()]);
        // Long enough to see the ring close into its tick.
        setProgress({ what, phase: "done" });
        await new Promise((r) => setTimeout(r, 1_300));
        setProgress(null);
        return done;
      } catch (e) {
        console.error(what, e);
        setProgress({ what, phase: "fail", error: explain(e) });
        return null;
      } finally {
        setBusy(null);
      }
    },
    [session, me, state, say],
  );

  const value = useMemo<App>(
    () => ({ session, setSession, state, me, now: tick ? tick + skew : (told ?? 0), trouble, busy, progress, clearProgress, note, say, act }),
    [session, state, me, tick, skew, told, trouble, busy, progress, clearProgress, note, say, act],
  );
  return <Context value={value}>{children}</Context>;
}
