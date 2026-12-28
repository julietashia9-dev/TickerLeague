"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { copy, explain } from "@/copy";
import { useApp } from "@/lib/app";
import { askPasskey, isOpen, setOpen } from "@/lib/passkey";
import type { Session } from "@/lib/wallet";
import { Icon } from "./icons";
import { Crest } from "./club-picker";
import { Logotype } from "./logotype";
import { Working } from "./ui";

/** What a player with an account sees when they open the app: our own sheet first, then the phone's screen lock on a tap. */
export function WelcomeBack({ session }: { session: Session }) {
  const { me, setSession, say } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [missed, setMissed] = useState(false);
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
  async function startAgain() {
    await (await import("@/lib/wallet")).signOut(session);
    setSession(null);
    router.push("/signin");
  }
  // Already let in during this visit: nothing to ask, go straight to the game.
  useEffect(() => {
    if (isOpen()) router.replace("/matchday");
  }, [router]);
  if (isOpen() && !missed) return null;
  const p = me.data;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
      <Logotype className="mx-1 text-[2.25rem]" />
      <section aria-labelledby="back-title" className="mt-auto animate-[rise_.45s_cubic-bezier(.22,1,.36,1)] rounded-[32px] bg-sheet p-6 text-center shadow-lift">
        <div className="mx-auto w-fit">
          {p?.club ? (
            <Crest id={p.club} size={84} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- the app's own icon
            <img src="/icon-192.png" alt="" width={84} height={84} className="rounded-[24px] shadow-lift" />
          )}
        </div>
        <h1 id="back-title" className="mt-5 text-[1.875rem] font-extrabold leading-tight">{p ? c.title(p.name) : c.plain}</h1>
        <button type="button" disabled={busy} onClick={() => enter(missed)} className="btn btn-main mt-7 min-h-14 w-full">
          <Working on={busy}>
            <Icon name="key" size={20} />
            {c.go}
          </Working>
        </button>
        {missed && (
          <div className="mt-6 border-t border-line pt-5 text-sm text-quiet">
            <p>{c.lost}</p>
            <button type="button" onClick={startAgain} className="mt-1 min-h-11 font-semibold text-gain">{c.again}</button>
          </div>
        )}
      </section>
    </main>
  );
}
