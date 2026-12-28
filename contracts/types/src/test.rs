use crate::*;
use soroban_sdk::{vec, Env, Vec};

const ALL: u32 = 0xff;

fn squad(e: &Env, five: [(u32, u32); 5], bench: [u32; 2], captain: u32, vice: u32) -> Squad {
    Squad {
        starters: Vec::from_array(e, five.map(|x| x.0)),
        shares: Vec::from_array(e, five.map(|x| x.1)),
        bench: Vec::from_array(e, bench),
        captain,
        vice,
        chip: Chip::None,
    }
}

// Assets: 0 USDC, 1 PYUSD, 2 USDY, 3 TESOURO, 4 EURC, 5 CETES, 6 XLM, 7 SolvBTC.
fn careful(e: &Env) -> Squad {
    squad(e, [(0, 2), (2, 2), (3, 2), (4, 2), (5, 2)], [6, 7], 5, 4)
}
fn balanced(e: &Env) -> Squad {
    squad(e, [(0, 2), (3, 2), (4, 1), (5, 2), (7, 3)], [2, 6], 7, 3)
}
fn attack(e: &Env) -> Squad {
    squad(e, [(0, 1), (3, 1), (5, 1), (6, 3), (7, 4)], [2, 4], 7, 6)
}

/// Prices after a move given in millionths, from an opening price of $1.
fn after(moves: [i128; 8]) -> [i128; 8] {
    moves.map(|m| PRICE_ONE + PRICE_ONE * m / 1_000_000)
}
const OPEN: [i128; 8] = [PRICE_ONE; 8];
/// Week starting 2025-09-29: data/history.json, with yearly returns of 3.7%, 13% and 7% assumed for the bonds.
const WEEK_1: [i128; 8] = [0, 0, 712, 5048, 5387, -1362, 77802, 100909];
/// Week starting 2025-10-06: data/history.json, with yearly returns of 3.7%, 13% and 7% assumed for the bonds.
const WEEK_2: [i128; 8] = [0, 0, 712, -39132, -15734, -7777, -138062, -69026];

fn play(s: &Squad, moves: [i128; 8]) -> Score {
    score(&s.line_up(ALL), s.chip, &OPEN, &after(moves), 0)
}

#[test]
fn worked_example_comes_out_exactly() {
    let e = Env::default();
    // Points in tenths, return in hundredths of a percent.
    let bps = |s: Score| (s.ret + s.ret.signum() * 50_000_000) / 100_000_000;
    for (s, one, two) in [
        (careful(&e), (88, 20), (-30, -124)),
        (balanced(&e), (389, 315), (-222, -317)),
        (attack(&e), (602, 641), (-567, -737)),
    ] {
        assert_eq!(s.check(), Ok(()));
        let (a, b) = (play(&s, WEEK_1), play(&s, WEEK_2));
        assert_eq!((a.points, bps(a)), one);
        assert_eq!((b.points, bps(b)), two);
        assert_eq!(b.red_card, two.1 < -500);
    }
}

#[test]
fn every_rule_refuses_what_it_should() {
    let e = Env::default();
    let ok = balanced(&e);
    let with = |f: &dyn Fn(&mut Squad)| {
        let mut s = ok.clone();
        f(&mut s);
        s.check()
    };
    assert_eq!(with(&|_| {}), Ok(()));
    assert_eq!(with(&|s| s.bench = vec![&e, 2]), Err(Rule::Size));
    assert_eq!(with(&|s| s.bench = vec![&e, 2, 8]), Err(Rule::UnknownAsset));
    assert_eq!(with(&|s| s.bench = vec![&e, 2, 7]), Err(Rule::Repeated));
    assert_eq!(
        with(&|s| s.starters = vec![&e, 0, 1, 4, 5, 7]),
        Err(Rule::OneKeeper)
    );
    assert_eq!(
        with(&|s| s.starters = vec![&e, 0, 6, 4, 5, 7]),
        Err(Rule::Repeated)
    );
    assert_eq!(
        with(&|s| {
            s.starters = vec![&e, 0, 6, 4, 5, 7];
            s.bench = vec![&e, 2, 3];
        }),
        Err(Rule::NoDefender)
    );
    assert_eq!(
        with(&|s| s.starters = vec![&e, 6, 3, 4, 5, 7]),
        Err(Rule::Repeated)
    );
    assert_eq!(
        with(&|s| s.shares = vec![&e, 2, 2, 2, 2, 1]),
        Err(Rule::Shares)
    );
    assert_eq!(
        with(&|s| s.shares = vec![&e, 1, 1, 1, 2, 5]),
        Err(Rule::Shares)
    );
    assert_eq!(
        with(&|s| s.shares = vec![&e, 0, 2, 2, 2, 4]),
        Err(Rule::Shares)
    );
    assert_eq!(with(&|s| s.captain = 6), Err(Rule::Captain));
    assert_eq!(with(&|s| s.vice = s.captain), Err(Rule::Captain));
    // No forwards at all, or both, are legal.
    assert_eq!(careful(&e).check(), Ok(()));
    assert_eq!(attack(&e).check(), Ok(()));
}

#[test]
fn chips_open_by_division() {
    assert!(Chip::BenchBoost.open_in(DIVISION_4) && Chip::FreeHit.open_in(DIVISION_4));
    assert!(!Chip::TripleCaptain.open_in(DIVISION_4) && !Chip::Wildcard.open_in(DIVISION_4));
    assert!(Chip::TripleCaptain.open_in(DIVISION_3) && Chip::Wildcard.open_in(PREMIER));
}

#[test]
fn chips_change_points_only() {
    let e = Env::default();
    let mut s = balanced(&e);
    let plain = play(&s, WEEK_1);
    s.chip = Chip::TripleCaptain;
    let triple = play(&s, WEEK_1);
    // Bitcoin at 30% is worth 15.1 points, added once more.
    assert_eq!(triple.points - plain.points, 151);
    s.chip = Chip::BenchBoost;
    let boost = play(&s, WEEK_1);
    // USDY +0.07% and XLM +7.78%, each as if it held 20%: 38.911 + 7.851 = 46.8.
    assert_eq!(boost.points, 468);
    assert_eq!((plain.ret, plain.ret), (triple.ret, boost.ret));
}

#[test]
fn bench_comes_on_at_the_same_share() {
    let e = Env::default();
    let s = balanced(&e);
    let no = |a: u32| ALL & !(1 << a);
    // Bitcoin frozen: USDY, first on the bench, takes its 30%, and the vice-captain leads.
    let l = s.line_up(no(7));
    assert_eq!((l.asset[4], l.share[4], l.captain), (Some(2), 3, Some(3)));
    assert_eq!(l.split(), [2000, 0, 3000, 2000, 1000, 2000, 0, 0]);
    // Two out: both bench assets play, in order.
    let l = s.line_up(no(7) & no(4));
    assert_eq!((l.asset[2], l.asset[4]), (Some(2), Some(6)));
    // Keeper out with no other keeper in the squad: the share waits in USDC and scores nothing.
    let l = s.line_up(no(0));
    assert_eq!((l.asset[0], l.split()[0]), (None, 2000));
    assert!(!score(&l, Chip::None, &OPEN, &OPEN, 0).clean_sheet);
    // Keeper out with the other keeper on the bench.
    let two = squad(&e, [(0, 2), (3, 2), (4, 1), (5, 2), (7, 3)], [6, 1], 7, 3);
    assert_eq!(two.line_up(no(0)).asset[0], Some(1));
    // The spare keeper never plays outfield.
    assert_eq!(two.line_up(no(7) & no(6)).asset[4], None);
}

#[test]
fn bonuses_and_costs() {
    let e = Env::default();
    let flat = play(&careful(&e), [0; 8]);
    assert_eq!(
        (flat.points, flat.clean_sheet, flat.solid_defence),
        (80, true, true)
    );
    assert!(play(&careful(&e), [5_000, 0, 0, 0, 0, 0, 0, 0]).clean_sheet);
    assert!(!play(&careful(&e), [-5_001, 0, 0, 0, 0, 0, 0, 0]).clean_sheet);
    assert!(!play(&careful(&e), [0, 0, -1, 0, 0, 0, 0, 0]).solid_defence);
    // Both defenders frozen: whoever comes on instead can't earn it.
    let line = attack(&e).line_up(ALL & !(1 << 3) & !(1 << 2));
    assert!(!score(&line, Chip::None, &OPEN, &OPEN, 0).solid_defence);
    assert_eq!(
        score(&careful(&e).line_up(ALL), Chip::None, &OPEN, &OPEN, 2).points,
        0
    );
    // Exactly 5% down is not a red card.
    assert!(!play(&attack(&e), [0, 0, 0, 0, 0, 0, 0, -125_000]).red_card);
    assert!(play(&attack(&e), [0, 0, 0, 0, 0, 0, 0, -125_010]).red_card);
}

#[test]
fn transfers_count_new_starters_only() {
    let e = Env::default();
    assert_eq!(balanced(&e).transfers_from(&balanced(&e)), 0);
    assert_eq!(balanced(&e).transfers_from(&careful(&e)), 1);
    assert_eq!(attack(&e).transfers_from(&careful(&e)), 2);
}
