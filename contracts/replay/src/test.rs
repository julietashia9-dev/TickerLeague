use crate::*;
use soroban_sdk::testutils::Address as _;

mod expected {
    include!("expected.rs");
}

fn setup<'a>() -> (Env, ReplayContractClient<'a>, Address) {
    let e = Env::default();
    e.mock_all_auths();
    e.cost_estimate().budget().reset_unlimited();
    let c = ReplayContractClient::new(&e, &e.register(ReplayContract, ()));
    let p = Address::generate(&e);
    c.start(&p);
    (e, c, p)
}

/// The best house recipe for a division's season.
fn best(division: u32) -> u32 {
    let season = expected::EXPECTED[(4 - division) as usize];
    (0..HOUSE).max_by_key(|i| season[*i as usize]).unwrap()
}
fn worst(division: u32) -> u32 {
    let season = expected::EXPECTED[(4 - division) as usize];
    (0..HOUSE).min_by_key(|i| season[*i as usize]).unwrap()
}

#[test]
fn a_manager_goes_through_all_five_divisions() {
    let (e, c, p) = setup();
    for division in (0..=4).rev() {
        let squad = house_squad(&e, best(division));
        assert_eq!(c.run(&p).unwrap().division, division);
        for _ in 0..4 {
            c.play_week(&p, &squad);
        }
        // Every house squad's season matches the separately worked-out points.
        let table = c.table(&p);
        assert_eq!(table.len(), 20);
        for line in table.iter().filter(|l| l.who != YOU) {
            assert_eq!(
                line.points,
                expected::EXPECTED[(4 - division) as usize][line.who as usize]
            );
        }
        c.next_season(&p);
    }
    assert_eq!(c.run(&p).unwrap().division, 0);
    assert_eq!(c.run(&p).unwrap().past.len(), 5);
}

#[test]
fn a_bad_season_goes_down() {
    let (e, c, p) = setup();
    for division in [4, 3] {
        let who = if division == 4 { best(4) } else { worst(3) };
        for _ in 0..4 {
            c.play_week(&p, &house_squad(&e, who));
        }
        c.next_season(&p);
    }
    assert_eq!(c.run(&p).unwrap().division, 4);
}

#[test]
fn refuses_what_the_live_game_refuses() {
    let (e, c, p) = setup();
    let mut s = house_squad(&e, 0);
    s.chip = Chip::Wildcard;
    assert_eq!(
        c.try_play_week(&p, &s).unwrap_err().unwrap(),
        Error::BadSquad.into()
    );
    s.chip = Chip::BenchBoost;
    c.play_week(&p, &s);
    assert_eq!(
        c.try_play_week(&p, &s).unwrap_err().unwrap(),
        Error::ChipUsed.into()
    );
    assert_eq!(
        c.try_next_season(&p).unwrap_err().unwrap(),
        Error::TooEarly.into()
    );
}

#[test]
fn house_recipes_are_legal_and_different() {
    let e = Env::default();
    for i in 0..HOUSE {
        assert_eq!(house_squad(&e, i).check(), Ok(()));
        assert!((0..i).all(|j| house_squad(&e, i) != house_squad(&e, j)));
    }
}

#[test]
fn whole_seasons_play_in_one_approval() {
    let (e, one, p) = setup();
    let q = Address::generate(&e);
    for division in [4, 3] {
        let squad = house_squad(&e, best(division));
        for _ in 0..4 {
            one.play_week(&p, &squad);
        }
        one.play(
            &q,
            &Vec::from_array(&e, [squad.clone(), squad.clone(), squad.clone(), squad]),
        );
        assert_eq!(one.run(&q), one.run(&p));
        one.next_season(&p);
    }
}
