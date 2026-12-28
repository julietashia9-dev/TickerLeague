/** Numbers and times, the way people read them. */
import { sign } from "@/game/squad";

export const dollars = (n: number, digits = 2) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
/** From a contract's whole numbers, 7 decimals. */
export const units = (n: bigint | number | string) => Number(n) / 1e7;
export const toUnits = (n: number) => BigInt(Math.round(n * 1e7));
export const price = (n: number) =>
  n >= 1_000 ? dollars(n, 0) : n >= 10 ? dollars(n) : `$${n.toFixed(4)}`;
export const percent = (n: number, digits = 2) =>
  `${sign(n * 100, digits)}${(Math.abs(n) * 100).toFixed(digits)}%`;
/** A move too small to show has no direction. */
export const tone = (n: number) => ({ "+": "text-gain", "−": "text-loss", "": "text-quiet" })[sign(n * 100, 2)];
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export const ordinal = (n: number) => {
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};
/** Every time in the app is UTC, so players in different places read the same deadline. */
export const day = (at: number) =>
  `${new Date(at * 1000).toLocaleString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })} UTC`;
export function left(seconds: number): [number, string][] {
  const s = Math.max(0, seconds);
  const parts: [number, string][] = [[Math.floor(s / 86_400), "d"], [Math.floor(s / 3_600) % 24, "h"], [Math.floor(s / 60) % 60, "m"], [s % 60, "s"]];
  return parts[0][0] ? parts.slice(0, 3) : parts.slice(1);
}
