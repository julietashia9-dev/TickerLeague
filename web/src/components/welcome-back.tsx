"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { copy, explain } from "@/copy";
import { useApp } from "@/lib/app";
import { askPasskey, isOpen, setOpen } from "@/lib/passkey";
import type { Session } from "@/lib/wallet";
import { Icon } from "./icons";
import { Frame } from "./sign-in";
import { Working } from "./ui";

/** What a player with an account sees when they open the app: their passkey is asked for, then they're in. */
export function WelcomeBack({ session }: { session: Session }) {
  const { me, setSession, say } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [missed, setMissed] = useState(false);
  const asked = useRef(false);
  const c = copy.back;
  const enter = useCallback(async (any: boolean) => {
    setBusy(true);
    try {
      if (session.kind === "passkey" && !isOpen()) {
        // The first time, only the passkey they last used. After a miss, any, so a backup works too.
        const id = await askPasskey(any ? undefined : session.passkey);
        if (id !== session.passkey) setSession(await (await import("@/lib/wallet")).openWith(id));
      }
      setOpen();
      router.replace("/matchday");
    } catch (e) {
      if (any) say(explain(e), true);
      setMissed(true);
      setBusy(false);
    }
  }, [session, setSession, say, router]);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const t = setTimeout(() => enter(false), 0);
    return () => {
      clearTimeout(t);
      asked.current = false;
    };
    // Asked once, when the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function startAgain() {
    await (await import("@/lib/wallet")).signOut(session);
    setSession(null);
    router.push("/signin");
  }
  if (isOpen() && !missed) return null;
  return (
    <Frame title={me.data ? c.title(me.data.name) : c.plain}>
      <button type="button" disabled={busy} onClick={() => enter(missed)} className="btn btn-main min-h-14 w-full">
        <Working on={busy}>
          <Icon name="key" size={20} />
          {c.go}
        </Working>
      </button>
      {missed && (
        <div className="mt-7 border-t border-line pt-5 text-sm text-quiet">
          <p>{c.lost}</p>
          <button type="button" onClick={startAgain} className="mt-1 min-h-11 font-semibold text-gain">{c.again}</button>
        </div>
      )}
    </Frame>
  );
}
