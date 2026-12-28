"use client";
/** Whether this player has the euro playing up front. The chain only knows who starts, so this lives on the phone. */
import { useSyncExternalStore } from "react";

const KEY = "euro-up";
const listeners = new Set<() => void>();

export function setEuroUp(up: boolean) {
  localStorage.setItem(KEY, up ? "1" : "0");
  listeners.forEach((l) => l());
}

export function useEuroUp(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => localStorage.getItem(KEY) === "1",
    () => false,
  );
}
