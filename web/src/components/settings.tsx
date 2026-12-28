"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clubId, clubName } from "@/config/clubs";
import { useVersion } from "@/lib/version";
import { copy, explain } from "@/copy";
import { useApp } from "@/lib/app";
import { v } from "@/lib/chain";
import { canPush, current, turnOff, turnOn } from "@/lib/push";
import { InstallRow } from "./install";
import { ClubPicker } from "./sign-in";
import { Choice, Empty, Part, Title, Toggle, Working } from "./ui";

type Theme = "auto" | "light" | "dark";
const OFF = "alerts-off";

export function applyTheme(t: Theme) {
  localStorage.setItem("theme", t);
  document.documentElement.dataset.theme = t === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
}

function Alerts({ player }: { player: string }) {
  const { say } = useApp();
  const [on, setOn] = useState<boolean | null>(null);
  const [off, setOff] = useState<string[]>([]);
  useEffect(() => {
    const t = setTimeout(async () => {
      setOff((localStorage.getItem(OFF) ?? "").split(",").filter(Boolean));
      setOn(canPush() ? !!(await current()) : null);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const c = copy.settings;
  if (on === null) return <p className="text-quiet">{c.noAlerts}</p>;
  const flip = async (kind: string, want: boolean) => {
    const next = want ? off.filter((k) => k !== kind) : [...off, kind];
    setOff(next);
    localStorage.setItem(OFF, next.join(","));
    if (on) await turnOn(player, next).catch((e) => say(explain(e), true));
  };
  return (
    <div className="card divide-y divide-line px-5">
      <Toggle
        label={c.alertsOn}
        on={on}
        onChange={async (want) => {
          try {
            if (want) setOn(await turnOn(player, off));
            else {
              await turnOff(player);
              setOn(false);
            }
          } catch (e) {
            say(explain(e), true);
          }
        }}
      />
      {on && Object.entries(copy.alerts).map(([k, text]) => <Toggle key={k} label={text} on={!off.includes(k)} onChange={(w) => flip(k, w)} />)}
    </div>
  );
}

export function Settings() {
  const { session, setSession, me, act, busy, say } = useApp();
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>("auto");
  const [club, setClub] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const p = me.data;
  const c = copy.settings;
  useEffect(() => {
    const t = setTimeout(() => setTheme((localStorage.getItem("theme") as Theme) ?? "auto"), 0);
    return () => clearTimeout(t);
  }, []);
  const version = useVersion(p?.vault);
  const picked = club ?? (p ? (clubName(p.club) ?? "") : "");
  return (
    <>
      <Title back="/me">{c.title}</Title>
      <Part title={c.theme}>
        <Choice label={c.theme} value={theme} options={[["auto", c.auto], ["light", c.light], ["dark", c.dark]]} onChange={(t) => { setTheme(t); applyTheme(t); }} />
      </Part>
      <div className="mt-6"><InstallRow /></div>
      {!session || !p ? <div className="mt-8"><Empty text={copy.me.signedOut} go={copy.me.signIn} href="/signin" icon="me" /></div> : (
        <>
          <Part title={copy.name.field}><p className="num text-2xl font-bold">{p.name}</p></Part>
          <Part title={c.club}>
            <div className="flex gap-3">
              <ClubPicker value={picked} onChange={setClub} />
              <button type="button" className="btn" disabled={club === null || !!busy} onClick={async () => (await act("club", "registry", "set_club", [v.addr(p.player), v.u32(clubId(picked))])) && setClub(null)}>
                <Working on={busy === "club"}>{c.save}</Working>
              </button>
            </div>
          </Part>
          <Part title={c.alerts}><Alerts player={p.player} /></Part>
          {session.kind === "passkey" && (
            <Part title={c.backup}>
              <p className="mb-3 text-quiet">{c.backupLead}</p>
              <button
                type="button"
                className="btn"
                disabled={adding}
                onClick={async () => {
                  setAdding(true);
                  try {
                    await (await import("@/lib/wallet")).addBackup(session, me.data?.name);
                    say(c.backupDone);
                  } catch (e) {
                    say(explain(e), true);
                  }
                  setAdding(false);
                }}
              >
                <Working on={adding}>{c.addBackup}</Working>
              </button>
            </Part>
          )}
          <Part title={c.vault}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-quiet">{version.old ? c.old : version.latest ? c.latest : null}</p>
              {version.old && (
                <button type="button" className="btn btn-main" disabled={!!busy} onClick={async () => (await act("update", p.vault!, "use_version", [v.str(version.latest!)])) && version.again()}>
                  <Working on={busy === "update"}>{c.update}</Working>
                </button>
              )}
            </div>
          </Part>
          <button
            type="button"
            className="btn btn-quiet mt-10 w-full"
            onClick={async () => {
              await (await import("@/lib/wallet")).signOut(session);
              setSession(null);
              router.push("/");
            }}
          >
            {c.out}
          </button>
        </>
      )}
    </>
  );
}
