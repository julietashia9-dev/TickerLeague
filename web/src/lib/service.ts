/** Reads from the service, keeping the last answer for when the connection drops. */
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import type { Squad } from "@/game/squad";

export interface Snapshot { gameweek: number; prices: number[]; ok: number; one_source: number; tx: string }
export interface State {
  now: number; gameweek: number; season: number; week: number; playing: boolean; next: number; deadline: number;
  live: { at: number; prices: number[] } | null; open: Snapshot | null; before: Snapshot | null; late: boolean;
  country: string | null; jobs: { at: number; jobs: { name: string; did: string[]; error?: string }[] } | null;
}
export interface Entry {
  season: number; division: number; number: number; player: string; points: number; ret: number; weeks: number;
  transfers: number; house: number; place: number;
  /** The first gameweek that counts. Later than the season's first for somebody who joined partway. */
  starts: number;
}
export interface SquadRow { gameweek: number; state: string; squad: Squad | null; extra: number; transfers: number; rule: number | null; tx: string }
export interface PotRow { vault: string; pot: number; owner: string; manager: string; manager_name: string | null; open: number }
export interface Player {
  player: string; name: string; club: number; vault: string | null; division: number | null; accepting: number;
  entries: Entry[]; squads: SquadRow[]; scores: { gameweek: number; points: number; tx: string }[];
  offers: { season: number; until: number; answer: number | null }[];
  moves: { season: number; division: number; up: number }[]; pots: PotRow[];
  trades: { id: string; pot: number; before: string; after: string; at: number; tx: string }[];
  earned: { id: string; amount: string; at: number; tx: string }[];
}
export interface Row { player: string; name: string | null; points: number; ret: number; weeks: number; transfers: number; house: number; place: number; starts: number }
export interface League {
  season: number; division: number; number: number; scored: number; finished: number; rows: Row[];
  playing: Record<string, SquadRow>;
}
export interface Manager {
  player: string; name: string; division: number | null; vault: string; accepting: number; followers: number;
  squad: Squad | null; ret: number | null; points: number | null; house: boolean;
}

export async function ask<T>(path: string, body?: unknown): Promise<T | null> {
  const r = await fetch(`${site.service}/${path}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("service");
  return (await r.json()) as T;
}

export interface Loaded<T> {
  data: T | null | undefined;
  /** When the shown data was fetched, if the connection has dropped since. */
  staleSince: number | null;
  reload: () => Promise<void>;
}

/** `data` is undefined while loading and null when there's nothing there. */
export function useService<T>(path: string | null, every = 0): Loaded<T> {
  const [state, setState] = useState<{ path: string | null; data: T | null | undefined; staleSince: number | null }>({
    path: null, data: undefined, staleSince: null,
  });
  const latest = useRef(path);
  const reload = useCallback(async () => {
    if (!path) return;
    const key = `last:${path}`;
    try {
      const data = await ask<T>(path);
      if (latest.current !== path) return;
      setState({ path, data, staleSince: null });
      try {
        localStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
      } catch {
        // Storage is full. The page still works, only without its offline copy.
      }
    } catch {
      const kept = localStorage.getItem(key);
      const last = kept ? (JSON.parse(kept) as { at: number; data: T }) : null;
      if (latest.current === path) setState({ path, data: last?.data ?? undefined, staleSince: last?.at ?? Date.now() });
    }
  }, [path]);
  useEffect(() => {
    latest.current = path;
    const first = setTimeout(reload, 0);
    const timer = every ? setInterval(() => document.visibilityState === "visible" && reload(), every * 1000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [path, every, reload]);
  const mine = state.path === path;
  return { data: mine ? state.data : undefined, staleSince: mine ? state.staleSince : null, reload };
}
