"""Writes docs/<contract>.md from the contracts' own comments, so the two can't drift apart."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WHO = {
    "registry": "Roster and settings change through the admin, after a wait in public. A player registers their own name and vault. The guardian can pause trading or freeze an asset, and can't touch money.",
    "prices": "Anyone can take a gameweek's snapshot. Only the keeper copies prices over, and only on the test network.",
    "market": "Anyone can swap test tokens. Each player can claim test funds once a day, into their own vault.",
    "market-main": "Anyone can swap. It has no admin and holds no money between calls.",
    "squads": "Only a player can seal their squad. Once the deadline has passed, anyone can open any seal.",
    "vault": "Only the owner can deposit from their wallet, assign, follow, leave, withdraw or change version. The kickoff can swap one roster asset for another, to match a squad, and nothing else.",
    "kickoff": "Anyone can run it. It only ever trades a pot towards the squad its owner sealed or chose to follow.",
    "league": "A player joins and answers offers for themselves. Every scoring, ranking and drawing step can be run by anyone. A pass from the other network needs the pass service's signature.",
    "replay": "Each player runs their own replay.",
    "door": "Each player opens their own door.",
    "minis": "Anyone can make a mini-league and join one by its code, and leave it. Only its owner can rename it, remove a member, change when scoring starts or give it a new code. The admin could copy in the leagues made before this contract, once, and that is now sealed.",
}
for name, who in WHO.items():
    src = (ROOT / "contracts" / name / "src" / "lib.rs").read_text()
    intro = " ".join(l[3:].strip() for l in src.splitlines() if l.startswith("//!"))
    impl = re.split(r"#\[contractimpl[^\]]*\]", src, maxsplit=1)[1]
    rows, note = [], []
    lines = iter(impl.splitlines())
    for line in lines:
        s = line.strip()
        if s.startswith("///"):
            note.append(s[3:].strip())
        elif s.startswith("pub fn"):
            while "{" not in s:
                s += " " + next(lines).strip()
            sig = re.sub(r"\be: Env,?\s*|_e: Env,?\s*", "", s[7:].split("{")[0].strip())
            sig = re.sub(r"\(\s+", "(", re.sub(r",\s*\)", ")", sig))
            if not sig.startswith("__constructor"):
                rows.append(f"- `{sig}`" + (f"  \n  {' '.join(note)}" if note else ""))
            note = []
        elif s and not s.startswith("#["):
            note = []
    events = re.findall(r"#\[contractevent[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*pub struct (\w+)", src)
    out = [f"# {name}", "", intro, "", "## Who can do what", "", who, "", "## Functions", "", *rows]
    if events:
        out += ["", "## Events", "", ", ".join(f"`{e}`" for e in events)]
    (ROOT / "docs" / f"{name}.md").write_text("\n".join(out) + "\n")
