import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { climb, climber, fresh, HOUSE_SQUADS, nextSeason, playWeek, scoreWeek } from "./replay.ts";

const expected: number[][] = JSON.parse(readFileSync(new URL("../../../data/replay-expected.json", import.meta.url), "utf8"));

test("every house squad's season matches the stored result", () => {
  [4, 3, 2, 1, 0].forEach((division, season) =>
    HOUSE_SQUADS.forEach((squad, i) => {
      const total = [0, 1, 2, 3].reduce((n, w) => n + Math.round(scoreWeek(squad, division, w).points * 10), 0);
      assert.equal(total, expected[season][i], `season ${season}, house ${i}`);
    }),
  );
});
test("a manager can go through all five divisions", () => {
  let r = fresh();
  for (const squad of climb()) {
    for (let w = 0; w < 4; w++) r = playWeek(r, squad);
    r = nextSeason(r);
  }
  assert.deepEqual(r.past.map(([d]) => d), [4, 3, 2, 1, 0]);
  let c = fresh();
  for (let s = 0; s < 5; s++) {
    for (let w = 0; w < 4; w++) c = playWeek(c, HOUSE_SQUADS[climber()]);
    c = nextSeason(c);
  }
  console.log("one squad's way up:", climber(), JSON.stringify(c.past), "ends in", c.division);
});
