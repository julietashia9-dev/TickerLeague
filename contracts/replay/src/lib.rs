#![no_std]
//! Five past seasons on real past prices, one in each division, scored by the same rules as the
//! live leagues. Nothing here touches a player's real division or record.
mod data;
#[cfg(test)]
mod test;

use data::PRICES;
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error, Address, Env, Vec,
};
use types::*;

const WEEKS: u32 = 4;
const UP: u32 = 3;
const DOWN: u32 = 6;
const ALL: u32 = 0xff;
/// Marks the player's own row; the others are house squads by number.
pub const YOU: u32 = 99;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Run {
    pub division: u32,
    /// Gameweeks played this season.
    pub week: u32,
    pub points: i64,
    pub index: i128,
    pub transfers: u32,
    pub free: u32,
    pub chips: u32,
    /// The last squad played, if any.
    pub squad: Vec<Squad>,
    /// Points of each gameweek this season, in tenths.
    pub weekly: Vec<i64>,
    /// Seasons finished, as (division, place).
    pub past: Vec<(u32, u32)>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub who: u32,
    pub points: i64,
    pub index: i128,
}

#[contracttype]
enum Key {
    Run(Address),
}

#[contractevent]
pub struct WeekPlayed {
    #[topic]
    pub player: Address,
    pub division: u32,
    pub week: u32,
    pub points: i64,
}
#[contractevent]
pub struct SeasonPlayed {
    #[topic]
    pub player: Address,
    pub division: u32,
    pub place: u32,
    pub next: u32,
}

#[contract]
pub struct ReplayContract;

const ONE: i128 = 1_000_000_000_000;

fn fresh(e: &Env, division: u32, past: Vec<(u32, u32)>, squad: Vec<Squad>) -> Run {
    Run {
        division,
        week: 0,
        points: 0,
        index: ONE,
        transfers: 0,
        free: 0,
        chips: 0,
        squad,
        weekly: Vec::new(e),
        past,
    }
}
/// Division 4 plays the oldest season, the Premier Division the newest.
fn prices(division: u32, week: u32) -> [i128; 8] {
    PRICES[((DIVISION_4 - division) * WEEKS + week) as usize].map(|p| p as i128 * 1_000_000)
}
fn week_score(squad: &Squad, division: u32, week: u32, chip: Chip, extra: u32) -> Score {
    score(
        &squad.line_up(ALL),
        chip,
        &prices(division, week),
        &prices(division, week + 1),
        extra,
    )
}
fn standings(e: &Env, run: &Run) -> Vec<Line> {
    let mut out: Vec<Line> = Vec::new(e);
    let mut add = |line: Line| {
        let at = out
            .iter()
            .position(|l| (l.points, l.index) < (line.points, line.index));
        out.insert(at.map_or(out.len(), |i| i as u32), line);
    };
    add(Line {
        who: YOU,
        points: run.points,
        index: run.index,
    });
    for who in 0..HOUSE {
        let squad = house_squad(e, who);
        let (mut points, mut index) = (0, ONE);
        for w in 0..run.week {
            let s = week_score(&squad, run.division, w, Chip::None, 0);
            points += s.points;
            index = index * (ONE + s.ret) / ONE;
        }
        add(Line { who, points, index });
    }
    out
}

fn load(e: &Env, player: &Address) -> Run {
    match e.storage().persistent().get(&Key::Run(player.clone())) {
        Some(r) => r,
        None => panic_with_error!(e, Error::NotFound),
    }
}
fn save(e: &Env, player: &Address, run: &Run) {
    let key = Key::Run(player.clone());
    e.storage().persistent().set(&key, run);
    e.storage().persistent().extend_ttl(&key, TTL_LOW, TTL_HIGH);
}
fn week(e: &Env, player: &Address, squad: Squad) -> Run {
    let mut r = load(e, player);
    let chip = squad.chip;
    if squad.check().is_err() || !chip.open_in(r.division) {
        panic_with_error!(e, Error::BadSquad);
    }
    let bit = 1 << chip as u32;
    if chip != Chip::None && r.chips & bit != 0 {
        panic_with_error!(e, Error::ChipUsed);
    }
    // The first squad of a season is free, then one transfer a gameweek, carried over.
    let mut extra = 0;
    if r.week > 0 {
        r.free += 1;
        let made = r.squad.first().map_or(0, |s| squad.transfers_from(&s));
        if !matches!(chip, Chip::Wildcard | Chip::FreeHit) {
            extra = made.saturating_sub(r.free);
            r.free = r.free.saturating_sub(made);
            r.transfers += made;
        }
    }
    if chip != Chip::None {
        r.chips |= bit;
    }
    let s = week_score(&squad, r.division, r.week, chip, extra);
    r.points += s.points;
    r.index = r.index * (ONE + s.ret) / ONE;
    r.weekly.push_back(s.points);
    r.week += 1;
    if chip != Chip::FreeHit || r.squad.is_empty() {
        r.squad = Vec::from_array(e, [squad]);
    }
    WeekPlayed {
        player: player.clone(),
        division: r.division,
        week: r.week,
        points: s.points,
    }
    .publish(e);
    save(e, player, &r);
    r
}
fn advance(e: &Env, player: &Address) -> Run {
    let r = load(e, player);
    if r.week < WEEKS {
        panic_with_error!(e, Error::TooEarly);
    }
    let place = standings(e, &r).iter().position(|l| l.who == YOU).unwrap() as u32 + 1;
    let next = if place <= UP && r.division > PREMIER {
        r.division - 1
    } else if place > HOUSE + 1 - DOWN && r.division < DIVISION_4 {
        r.division + 1
    } else {
        r.division
    };
    let mut past = r.past;
    past.push_back((r.division, place));
    SeasonPlayed {
        player: player.clone(),
        division: r.division,
        place,
        next,
    }
    .publish(e);
    let run = fresh(e, next, past, r.squad);
    save(e, player, &run);
    run
}

#[contractimpl]
impl ReplayContract {
    /// Starts again from Division 4.
    pub fn start(e: Env, player: Address) {
        player.require_auth();
        e.storage().persistent().set(
            &Key::Run(player),
            &fresh(&e, DIVISION_4, Vec::new(&e), Vec::new(&e)),
        );
    }

    pub fn play_week(e: Env, player: Address, squad: Squad) -> Run {
        player.require_auth();
        week(&e, &player, squad)
    }

    /// Plays one or more gameweeks in one go. Starts a first season, or the next one, when it's time.
    pub fn play(e: Env, player: Address, squads: Vec<Squad>) -> Run {
        player.require_auth();
        let now = Self::run(e.clone(), player.clone());
        match now {
            None => save(
                &e,
                &player,
                &fresh(&e, DIVISION_4, Vec::new(&e), Vec::new(&e)),
            ),
            Some(r) if r.week == WEEKS => {
                advance(&e, &player);
            }
            _ => {}
        }
        if squads.is_empty() || squads.len() > WEEKS {
            panic_with_error!(&e, Error::BadSquad);
        }
        for squad in squads {
            week(&e, &player, squad);
        }
        load(&e, &player)
    }

    /// Goes up, down, or plays the season again, once its four gameweeks are done.
    pub fn next_season(e: Env, player: Address) -> Run {
        player.require_auth();
        advance(&e, &player)
    }

    pub fn run(e: Env, player: Address) -> Option<Run> {
        e.storage().persistent().get(&Key::Run(player))
    }
    pub fn table(e: Env, player: Address) -> Vec<Line> {
        Self::run(e.clone(), player).map_or(Vec::new(&e), |r| standings(&e, &r))
    }
}
