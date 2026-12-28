import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { autoPick, check, lineUp, score, STYLES, type Squad } from "./squad.ts";

const history = JSON.parse(readFileSync(new URL("../../../data/history.json", import.meta.url), "utf8"));
const at = (day: string) => {
  const i = history.weeks.indexOf(day);
  const c = history.closes;
  const n = i;
  return [
    1, 1, (1 + 0.037 / 52) ** n, (1 + 0.13 / 52) ** n / +c.BRL[i], +c.EURC[i], (1 + 0.07 / 52) ** n / +c.MXN[i], +c.XLM[i],
    +c.SolvBTC[i],
  ];
};
const squad = (five: [number, number][], captain: number, bench: number[]): Squad => ({
  starters: five.map((x) => x[0]), shares: five.map((x) => x[1]), bench, captain, vice: five[0][0], chip: 0,
});

test("scores two real weeks", () => {
  const all = {
    careful: [squad([[0, 2], [2, 2], [3, 2], [4, 2], [5, 2]], 5, [6, 7]), 8.8, -3],
    balanced: [squad([[0, 2], [3, 2], [4, 1], [5, 2], [7, 3]], 7, [2, 6]), 38.9, -22.2],
    attack: [squad([[0, 1], [3, 1], [5, 1], [6, 3], [7, 4]], 7, [2, 4]), 60.2, -56.7],
  } as const;
  for (const [s, one, two] of Object.values(all)) {
    assert.equal(check(s as Squad), 0);
    const line = lineUp(s as Squad);
    assert.equal(score(line, 0, at("2025-09-22"), at("2025-09-29")).points, one);
    assert.equal(score(line, 0, at("2025-09-29"), at("2025-10-06")).points, two);
  }
});

test("a squad without a defender is refused", () => {
  assert.equal(check(squad([[0, 1], [4, 1], [5, 1], [6, 3], [7, 4]], 7, [2, 3])), 9);
});

test("a frozen starter and captain are replaced", () => {
  const s = squad([[0, 2], [3, 2], [4, 1], [5, 2], [7, 3]], 7, [2, 6]);
  const line = lineUp({ ...s, vice: 3 }, 0xff & ~(1 << 7));
  assert.deepEqual([line.asset, line.captain, line.bench], [[0, 3, 4, 5, 2], 3, [null, 6]]);
});

test("every style and every auto pick is a legal squad", () => {
  for (const s of Object.values(STYLES)) assert.equal(check(s), 0);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 2000; i++) assert.equal(check(autoPick(random)), 0);
});
