"""Turn data/history.json into the replay contract's price table and the house squads' recipes."""
import json, pathlib, random

root = pathlib.Path(__file__).resolve().parent.parent
d = json.load(open(root / "data/history.json"))
weeks, closes = d["weeks"], {k: [float(x) for x in v] for k, v in d["closes"].items()}
first = weeks.index("2025-12-22")  # its close is the opening price on 29 December 2025
usd = d["assumed_yearly_return"]
rows = []
for n in range(21):
    i, bill = first + n, lambda a: (1 + a / 52) ** n
    price = [1, 1, bill(usd["USDY"]), bill(usd["TESOURO"]) / closes["BRL"][i], closes["EURC"][i],
             bill(usd["CETES"]) / closes["MXN"][i], closes["XLM"][i], closes["SolvBTC"][i]]
    rows.append([round(p * 1e8) for p in price])

# Nineteen fixed recipes, from safe to bold. Each is a legal squad.
rnd = random.Random(44_207_108)
recipes, seen = [], set()
while len(recipes) < 19:
    bold = 0 if len(recipes) < 4 else 1 if len(recipes) < 12 else 2  # forwards started
    keeper = rnd.choice([0, 1])
    forwards = rnd.sample([6, 7], bold)
    rest = rnd.sample([2, 3, 4, 5], 4 - bold)
    if not {2, 3} & set(rest):  # at least one defender starts
        continue
    five = [keeper] + sorted(rest) + sorted(forwards)
    bench = rnd.sample([a for a in range(8) if a not in five], 2)
    shares = rnd.choice([[2] * 5, [1, 2, 2, 2, 3], [1, 1, 2, 3, 3], [2, 1, 1, 2, 4], [3, 2, 2, 2, 1]])
    captain, vice = five[-1], five[-2]
    if (tuple(five[1:]), tuple(shares)) in seen:
        continue
    seen.add((tuple(five[1:]), tuple(shares)))
    recipes.append((five, shares, bench, captain, vice))

def rust(rows):
    return ",\n    ".join(str(r) for r in rows)

(root / "contracts/replay/src/data.rs").write_text(f"""//! Made by scripts/build-replay.py from data/history.json. Don't edit by hand.

/// Weekly prices from 29 December 2025 to 18 May 2026, in dollars with 8 decimals.
/// Bond returns are assumed: 3.7% a year for USDY, 7% for CETES, 13% for TESOURO.
#[rustfmt::skip]
pub const PRICES: [[i64; 8]; 21] = [
    {rust(rows)},
];
""")
(root / "contracts/types/src/house.rs").write_text(f"""//! Made by scripts/build-replay.py. Don't edit by hand.
use crate::{{Chip, Squad}};
use soroban_sdk::{{Env, Vec}};

pub const HOUSE: u32 = 19;

/// Starters, shares in tenths, bench, captain and vice-captain.
type Recipe = ([u32; 5], [u32; 5], [u32; 2], u32, u32);
#[rustfmt::skip]
const RECIPES: [Recipe; HOUSE as usize] = [
    {rust([f"({f}, {s}, {b}, {c}, {v})" for f, s, b, c, v in recipes])},
];

/// The fixed, public squad of a house player.
pub fn house_squad(e: &Env, player: u32) -> Squad {{
    let (starters, shares, bench, captain, vice) = RECIPES[player as usize];
    Squad {{
        starters: Vec::from_array(e, starters),
        shares: Vec::from_array(e, shares),
        bench: Vec::from_array(e, bench),
        captain,
        vice,
        chip: Chip::None,
    }}
}}
""")
json.dump([dict(starters=f, shares=s, bench=b, captain=c, vice=v) for f, s, b, c, v in recipes],
          open(root / "data/house.json", "w"), indent=1)

app = root / "web/src/game/replay-data.json"
app.write_text(json.dumps(dict(
    prices=[[p / 1e8 for p in r] for r in rows], names=json.load(open(app))["names"],
    house=[dict(starters=f, shares=s, bench=b, captain=c, vice=v, chip=0) for f, s, b, c, v in recipes],
), separators=(",", ":")))

# The expected replay tables, worked out here separately from the contract.
def play(recipe, w):
    five, shares, _, captain, _ = recipe
    mv = [rows[w + 1][a] / rows[w][a] - 1 for a in range(8)]
    pts = sum(mv[a] * 100 * s / 2 * (2 if a == captain else 1) for a, s in zip(five, shares))
    ret = sum(mv[a] * s / 10 for a, s in zip(five, shares))
    pts += 4  # keepers are fixed at $1
    dfs = [a for a in five if a in (2, 3)]
    pts += 4 if dfs and all(mv[a] >= 0 for a in dfs) else 0
    pts -= 10 if ret < -0.05 else 0
    return int(abs(pts) * 10 + 0.5) * (1 if pts >= 0 else -1)

expected = [[sum(play(r, s * 4 + w) for w in range(4)) for r in recipes] for s in range(5)]
json.dump(expected, open(root / "data/replay-expected.json", "w"))
(root / "contracts/replay/src/expected.rs").write_text(
    f"// Made by scripts/build-replay.py: house points per season, in tenths.\n#[rustfmt::skip]\npub const EXPECTED: [[i64; 19]; 5] = [\n    {rust(expected)},\n];\n")
print("seasons", [max(x) for x in expected], [min(x) for x in expected])
