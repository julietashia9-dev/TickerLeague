use crate::setup::*;
use league::{Fate, LeagueId, Pass};
use soroban_sdk::{
    testutils::Address as _, vec, xdr::ToXdr, Address, BytesN, Error as SdkError, String, Vec,
};
use types::*;

macro_rules! fails {
    ($call:expr, $e:expr) => {
        assert_eq!(
            SdkError::from($call.unwrap_err().unwrap()),
            SdkError::from($e)
        )
    };
}

fn id(season: u32, division: u32, number: u32) -> LeagueId {
    LeagueId {
        season,
        division,
        number,
    }
}
fn house(w: &World) {
    let mut all = Vec::new(&w.e);
    for i in 0..HOUSE {
        let h = w.player(1_000 + i);
        w.squads.first(&h, &house_squad(&w.e, i));
        all.push_back(h);
    }
    w.league.set_house(&all);
}
/// Players spread over the recipes, so their points differ.
fn crowd(w: &World, n: u32) -> std::vec::Vec<Address> {
    (0..n)
        .map(|i| {
            let p = w.player(i);
            let mut s = house_squad(&w.e, i % HOUSE);
            if (i / HOUSE) % 2 == 1 {
                core::mem::swap(&mut s.captain, &mut s.vice);
            }
            w.squads.first(&p, &s);
            w.league.join(&p);
            p
        })
        .collect()
}
fn leagues(w: &World, season: u32) -> std::vec::Vec<LeagueId> {
    let r = w.league.rules();
    (r.top..=r.bottom)
        .flat_map(|d| {
            (0..w.league.managers(&season, &d).div_ceil(20)).map(move |n| id(season, d, n))
        })
        .collect()
}
/// Plays every gameweek of a season and settles its leagues.
fn play_season(w: &mut World, season: u32) {
    let clock = w.registry.clock();
    let first = clock.first(season);
    let all = leagues(w, season);
    for g in 0..clock.count(season) {
        if w.prices.price_at(&(first + g)).is_none() {
            w.deadline(first + g, [0; 8]);
        }
        let x = (g as i128 * 7 + season as i128 * 3) % 5 - 2;
        w.deadline(
            first + g + 1,
            [0, 0, 7, 8, 40 * x, 30 - 10 * x, 300 * x + 50, 250 - 200 * x],
        );
        for l in &all {
            w.league.score_league(l, &(first + g));
        }
    }
    for l in &all {
        w.league.finish_league(l);
    }
}
fn roll(w: &World, season: u32) {
    while !w.league.move_managers(&season) {}
    while !w.league.draw_leagues(&(season + 1)) {}
}
fn in_division(w: &World, all: &[Address], d: u32) -> u32 {
    all.iter()
        .filter(|p| w.league.division(p) == Some(d))
        .count() as u32
}

#[test]
fn a_league_of_twenty_scores_in_one_transaction() {
    let mut w = World::new(false);
    house(&w);
    crowd(&w, 20);
    w.deadline(1, [0; 8]);
    roll(&w, 0);
    w.deadline(2, [0, 0, 10, 10, -20, 30, 500, -300]);
    // The real network's limits, not the relaxed ones used for setting up.
    w.e.cost_estimate().budget().reset_default();
    w.league.score_league(&id(1, 4, 0), &1);
    let t = w.league.standing(&id(1, 4, 0)).unwrap();
    assert_eq!((t.rows.len(), t.scored), (20, 1));
    assert!(t.rows.iter().all(|r| r.weeks == 1 && !r.house));
    w.e.cost_estimate().budget().reset_unlimited();
    fails!(
        w.league.try_score_league(&id(1, 4, 0), &1),
        Error::AlreadyDone
    );
    fails!(w.league.try_score_league(&id(1, 4, 0), &2), Error::TooEarly);
}

#[test]
fn house_squads_fill_the_empty_seats() {
    let mut w = World::new(false);
    house(&w);
    let people = crowd(&w, 3);
    w.deadline(1, [0; 8]);
    roll(&w, 0);
    let t = w.league.standing(&id(1, 4, 0)).unwrap();
    assert_eq!(
        (t.rows.len(), t.rows.iter().filter(|r| r.house).count()),
        (20, 17)
    );
    // Someone joining mid-season takes a house squad's place, and scores from the next deadline.
    w.set_time(BASE + WEEK + 100);
    w.push();
    let late = w.player(50);
    w.squads.first(&late, &w.balanced());
    w.league.join(&late);
    let t = w.league.standing(&id(1, 4, 0)).unwrap();
    assert_eq!(t.rows.iter().filter(|r| r.house).count(), 16);
    w.deadline(2, [0; 8]);
    w.league.score_league(&id(1, 4, 0), &1);
    let row = |p: &Address| {
        w.league
            .standing(&id(1, 4, 0))
            .unwrap()
            .rows
            .iter()
            .find(|r| r.player == *p)
            .unwrap()
    };
    assert_eq!((row(&late).weeks, row(&people[0]).weeks), (0, 1));
}

#[test]
fn two_seasons_of_going_up_and_down() {
    let mut w = World::new(false);
    house(&w);
    let all = crowd(&w, 100);
    w.deadline(1, [0; 8]);
    roll(&w, 0);
    assert_eq!(w.league.managers(&1, &4), 100);

    // Season 1 shares out the seats: 15% earn an offer, the next 25% and 30% go up.
    play_season(&mut w, 1);
    fails!(w.league.try_send_offers(&2, &40), Error::TooEarly);
    w.league.send_offers(&1, &40);
    let offered: std::vec::Vec<_> = all
        .iter()
        .filter(|p| w.league.offer(p).is_some())
        .cloned()
        .collect();
    assert_eq!(offered.len(), 15);
    // One says yes, one says no and it goes to the next finisher, the rest run out of time.
    w.league.answer_offer(&offered[0], &true);
    w.league.answer_offer(&offered[1], &false);
    assert_eq!(
        all.iter().filter(|p| w.league.offer(p).is_some()).count(),
        14
    );
    fails!(w.league.try_move_managers(&1), Error::TooEarly);
    fails!(w.league.try_expire_offer(&offered[2]), Error::TooEarly);
    let clock = w.registry.clock();
    w.set_time(clock.deadline(clock.first(2)) - 86_400);
    w.league.expire_offer(&offered[2]);
    fails!(
        w.league.try_answer_offer(&offered[3], &true),
        Error::DeadlinePassed
    );
    w.deadline(6, [0; 8]);
    roll(&w, 1);
    // 40 places are for Division 2; the one who left for the Championship isn't in them.
    assert_eq!(w.league.managers(&2, &2), 39);
    assert_eq!(w.league.managers(&2, &3), 30);
    assert_eq!(w.league.managers(&2, &4), 30);
    assert_eq!(w.league.player_state(&offered[0]).unwrap().fate, Fate::Up);

    // Season 2 moves one division at a time.
    play_season(&mut w, 2);
    w.deadline(11, [0; 8]);
    let down: std::vec::Vec<_> = all
        .iter()
        .filter(|p| w.league.player_state(p).unwrap().fate == Fate::Down)
        .cloned()
        .collect();
    // Two full tables of real managers and house squads: the bottom six places go down.
    assert!(!down.is_empty());
    let was: std::vec::Vec<_> = down.iter().map(|p| w.league.division(p).unwrap()).collect();
    roll(&w, 2);
    for (p, d) in down.iter().zip(was) {
        assert_eq!(w.league.division(p), Some(d + 1));
    }
    let total: u32 = (2..=4).map(|d| w.league.managers(&3, &d)).sum();
    assert_eq!(total, 99);
    assert!(w.league.managers(&3, &2) <= 80 && w.league.managers(&3, &3) <= 160);
    for d in 2..=4 {
        assert_eq!(in_division(&w, &all[..], d), w.league.managers(&3, &d));
    }
}

fn pass(w: &World, player: &Address, season: u32) -> Pass {
    Pass {
        player: player.clone(),
        season,
        division: CHAMPIONSHIP,
        from: id(1, 2, 0),
        place: 1,
        proof: BytesN::from_array(&w.e, &[1; 32]),
    }
}
fn signed(w: &World, p: &Pass) -> BytesN<64> {
    w.signer
        .sign(&w.e, &(w.league.address.clone(), p.clone()).to_xdr(&w.e))
}

#[test]
fn a_pass_works_once_and_only_as_signed() {
    let w = World::new(true);
    let p = pass(&w, &Address::generate(&w.e), 1);
    let sig = signed(&w, &p);
    let mut other = p.clone();
    other.player = Address::generate(&w.e);
    assert!(w.league.try_admit(&other, &sig).is_err());
    assert!(w
        .league
        .try_admit(&p, &BytesN::from_array(&w.e, &[0; 64]))
        .is_err());
    w.league.admit(&p, &sig);
    assert_eq!(w.league.division(&p.player), Some(CHAMPIONSHIP));
    fails!(w.league.try_admit(&p, &sig), Error::PassUsed);
    // Nobody walks in without one.
    fails!(w.league.try_join(&p.player), Error::BadInput);
}

#[test]
fn a_real_season_scores_only_managers_with_money_in() {
    let mut w = World::new(true);
    let mut people = std::vec::Vec::new();
    for n in 0..16 {
        let (p, v) = w.funded(n, 400);
        w.squads.first(&p, &w.balanced());
        if n < 15 {
            v.assign(&0, &(100 * D));
        }
        let ticket = pass(&w, &p, 1);
        w.league.admit(&ticket, &signed(&w, &ticket));
        people.push(p);
    }
    w.deadline(1, [0; 8]);
    roll(&w, 0);
    play_season(&mut w, 1);
    let t = w.league.standing(&id(1, 1, 0)).unwrap();
    assert_eq!(t.rows.len(), 16);
    let last = t.rows.iter().find(|r| r.player == people[15]).unwrap();
    assert_eq!((last.weeks, last.points), (0, 0));
    // With 16 managers, places 15 and 16 go down. The Premier Division opens with the top ten.
    let fallen = people
        .iter()
        .filter(|p| w.league.player_state(p).unwrap().fate == Fate::Down)
        .count();
    assert_eq!(fallen, 2);
    w.deadline(6, [0; 8]);
    roll(&w, 1);
    assert_eq!(
        (w.league.managers(&2, &0), w.league.managers(&2, &1)),
        (10, 4)
    );
    assert_eq!(in_division(&w, &people, 2), 2);
}

#[test]
fn real_followers_need_a_manager_with_money_in() {
    let w = World::new(true);
    let (m, v) = w.funded(1, 400);
    let ticket = pass(&w, &m, 1);
    w.league.admit(&ticket, &signed(&w, &ticket));
    let (_, f) = w.funded(2, 600);
    fails!(
        f.try_follow(&m, &(100 * D), &vault::Mode::Auto, &0),
        Error::ManagerFull
    );
    v.assign(&0, &(49 * D));
    fails!(
        f.try_follow(&m, &(100 * D), &vault::Mode::Auto, &0),
        Error::ManagerFull
    );
    v.assign(&0, &(10 * D));
    f.follow(&m, &(100 * D), &vault::Mode::Auto, &0);
    assert_eq!(f.pot(&1).unwrap().rate, 1_000);
    fails!(f.try_top_up(&1, &(401 * D)), Error::OverLimit);
}

#[test]
fn one_approval_opens_the_door() {
    let w = World::new(false);
    let rooms = door::Rooms {
        registry: w.registry.address.clone(),
        market: w.market.address.clone(),
        league: w.league.address.clone(),
        squads: w.squads.address.clone(),
    };
    let at = w.e.register(door::DoorContract, (rooms,));
    let door = door::DoorContractClient::new(&w.e, &at);
    let p = Address::generate(&w.e);
    door.enter(&p, &String::from_str(&w.e, "Newcomer"), &3);
    // One tree of approvals, signed once by the player.
    assert_eq!(w.e.auths().len(), 1);
    door.first_squad(&p, &w.balanced(), &(1_000 * D));
    assert_eq!(w.e.auths().len(), 1);
    assert_eq!(w.league.division(&p), Some(4));
    assert!(w.kickoff.run(&p, &0, &vec![&w.e, w.pot(&p, 0)]));
    assert!(w.vault(&p).value(&0) > 995 * D);
}

#[test]
fn mini_leagues() {
    let w = World::new(false);
    let (a, b) = (w.player(1), w.player(2));
    let code = w
        .league
        .create_mini(&a, &String::from_str(&w.e, "Office league"));
    w.league.join_mini(&b, &code);
    fails!(w.league.try_join_mini(&b, &code), Error::AlreadyDone);
    assert_eq!(
        w.league.mini(&code).unwrap().members,
        vec![&w.e, a.clone(), b.clone()]
    );
    w.league.leave_mini(&a, &code);
    assert_eq!(w.league.minis(&a).len(), 0);
    for i in 0..9 {
        w.league
            .create_mini(&b, &String::from_str(&w.e, &std::format!("League {i}")));
    }
    fails!(
        w.league
            .try_create_mini(&b, &String::from_str(&w.e, "One too many")),
        Error::LeagueFull
    );
}
