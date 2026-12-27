"use client";
/** Assets a player keeps an eye on, kept on this phone like FPL's watchlist. */
import { useCallback, useSyncExternalStore } from "react";

const KEY = "watchlist";
const listeners = new Set<() => void>();
const read = () => localStorage.getItem(KEY) ?? "[]";

export function useWatchlist() {
  const raw = useSyncExternalStore(
    (on) => {
      listeners.add(on);
      return () => listeners.delete(on);
    },
    read,
    () => "[]",
  );
  const list = JSON.parse(raw) as number[];
  const toggle = useCallback((id: number) => {
    const now = JSON.parse(read()) as number[];
    localStorage.setItem(KEY, JSON.stringify(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
    listeners.forEach((l) => l());
  }, []);
  return { list, watching: (id: number) => list.includes(id), toggle };
}
