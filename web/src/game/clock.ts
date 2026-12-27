/** The season calendar, as the registry contract counts it. Times are in seconds. */
export interface Clock {
  base: number;
  length: number;
  preseason: number;
  weeks: number;
}

export const deadline = (c: Clock, gameweek: number) => c.base + c.length * gameweek;

export function currentGameweek(c: Clock, now: number): number {
  return Math.floor((now - c.base) / c.length);
}

export function weekOf(c: Clock, gameweek: number) {
  if (gameweek < c.preseason) return { season: 0, week: gameweek, playing: true };
  const n = gameweek - c.preseason;
  const week = n % (c.weeks + 1);
  return { season: 1 + Math.floor(n / (c.weeks + 1)), week, playing: week < c.weeks };
}

export const firstOf = (c: Clock, season: number) =>
  season === 0 ? 0 : c.preseason + (season - 1) * (c.weeks + 1);

export const weeksIn = (c: Clock, season: number) => (season === 0 ? c.preseason : c.weeks);

/** The gameweek a squad sealed now would play in. */
export function nextGameweek(c: Clock, now: number): number {
  const next = now < c.base ? 0 : currentGameweek(c, now) + 1;
  return weekOf(c, next).playing ? next : next + 1;
}
