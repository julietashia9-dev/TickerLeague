//! Random runs of everything that moves a follower's money, checked after every step.
use crate::setup::*;
use soroban_sdk::{testutils::Address as _, token::TokenClient, vec, Address, Error as SdkError};
use types::*;
use vault::{Mode, VaultContractClient};

/// A small repeatable generator, so a failing run can be played again from its number.
struct Dice(u64);
impl Dice {
    fn roll(&mut self, below: i128) -> i128 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % below as u64) as i128
    }
}

fn worth(v: &VaultContractClient) -> i128 {
    v.pots().iter().map(|p| v.value(&p)).sum::<i128>() + v.cash()
}

/// The tokens in a vault cover what its pots say they hold, and nothing is ever negative.
fn covered(w: &World, v: &VaultContractClient, run: &str) {
    for (i, token) in w.tokens.iter().enumerate() {
        let held: i128 = v
            .pots()
            .iter()
            .map(|p| v.pot(&p).unwrap().holdings.get_unchecked(i as u32))
            .sum();
        let real = TokenClient::new(&w.e, token).balance(&v.address);
        assert!(
            held >= 0 && real >= held,
            "{run}: asset {i} holds {real} of {held}"
        );
    }
    assert!(v.cash() >= 0, "{run}");
}

fn play(seed: u64) {
    let mut dice = Dice(seed * 7_919 + 1);
    let mut w = World::new(false);
    let (m, own) = w.funded(0, 1_000);
    own.assign(&0, &(1_000 * D));
    w.league.set_house(&vec![&w.e, m.clone()]);
    w.squads.first(&m, &w.balanced());
    w.kickoff.run(&m, &0, &vec![&w.e, w.pot(&m, 0)]);
    let (f, v) = w.funded(1, 5_000);
    let away = Address::generate(&w.e);
    let mut gameweek = 0;
    let mut pot = v.follow(&m, &((10 + dice.roll(400)) * D), &Mode::Auto, &0);

    for step in 0..14 {
        let run = std::format!("seed {seed}, step {step}");
        let (before, mine) = (worth(&v), own.cash());
        let open = v.pots().iter().any(|p| p == pot);
        match dice.roll(6) {
            0 if open => {
                let (record, amount) =
                    (v.unit_price(&pot), (10 + dice.roll(200)) * D + dice.roll(D));
                if v.cash() >= amount && v.value(&pot) > 0 {
                    v.top_up(&pot, &amount);
                    assert!(
                        (v.unit_price(&pot) - record).abs() <= 2,
                        "{run}: a deposit moved the record"
                    );
                    assert!(
                        (worth(&v) - before).abs() <= 8,
                        "{run}: a deposit changed the total"
                    );
                }
            }
            1 => {
                let amount = dice.roll(v.cash() / 4 + 1) + 1;
                if v.cash() >= amount {
                    v.withdraw(&away, &amount);
                    assert_eq!(worth(&v), before - amount, "{run}");
                }
            }
            2 if open => {
                let rate = v.pot(&pot).unwrap().rate;
                let most = (v.value(&pot) - v.pot(&pot).unwrap().best).max(0) * rate / BPS;
                v.leave(&pot);
                w.kickoff.sell(&vec![&w.e, w.pot(&f, pot)]);
                let fee = own.cash() - mine;
                assert!(
                    fee <= most + 1,
                    "{run}: a cut of {fee} where {most} was due"
                );
                assert!(worth(&v) <= before - fee + 8, "{run}: a sale made money");
                assert!(
                    worth(&v) >= before - fee - before * 200 / BPS,
                    "{run}: a sale lost more than the guard"
                );
            }
            2 => {
                pot = v.follow(&m, &((10 + dice.roll(100)) * D), &Mode::Auto, &0);
            }
            3 => {
                gameweek += 1;
                let mut moves = [0; 8];
                for i in [2, 3, 4, 5, 6, 7] {
                    moves[i] = dice.roll(1_201) - 600;
                }
                w.deadline(gameweek, moves);
            }
            4 if open => {
                let p = v.pot(&pot).unwrap();
                let most = (v.value(&pot) - p.best).max(0) * p.rate / BPS;
                if v.try_settle_fee(&pot).is_ok() {
                    let fee = own.cash() - mine;
                    assert!(
                        fee <= most + 1,
                        "{run}: a cut of {fee} where {most} was due"
                    );
                    assert!(
                        (worth(&v) + fee - before).abs() <= before * 100 / BPS,
                        "{run}: the cut cost more than itself"
                    );
                    // Nothing more is due straight after.
                    assert!(v.value(&pot) <= v.pot(&pot).unwrap().best + 8, "{run}");
                }
            }
            _ if open => {
                // A pot that already matches is refused, and nothing may move then.
                if let Err(e) = w
                    .kickoff
                    .try_run(&m, &gameweek, &vec![&w.e, w.pot(&f, pot)])
                {
                    assert_eq!(
                        SdkError::from(e.unwrap()),
                        SdkError::from(Error::AlreadyDone),
                        "{run}"
                    );
                    assert_eq!(worth(&v), before, "{run}");
                }
                assert!(worth(&v) <= before + 8, "{run}: a trade made money");
                assert!(
                    worth(&v) >= before - before * 200 / BPS,
                    "{run}: a trade lost more than the guard"
                );
            }
            _ => {}
        }
        covered(&w, &v, &run);
        covered(&w, &own, &run);
    }
    // Whatever happened, the owner can take everything home.
    for p in v.pots() {
        if p != 0 {
            v.withdraw_assets(&p, &away);
        }
    }
    if v.cash() > 0 {
        v.withdraw(&away, &v.cash());
    }
    assert!(worth(&v) <= 8, "seed {seed}: {} left behind", worth(&v));
}

#[test]
fn money_adds_up_in_random_runs_a() {
    (0..12).for_each(play);
}
#[test]
fn money_adds_up_in_random_runs_b() {
    (12..24).for_each(play);
}
