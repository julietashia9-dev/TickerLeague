use crate::setup::*;
use soroban_sdk::{
    testutils::Address as _, token::TokenClient, vec, Address, Error as SdkError, IntoVal, String,
    Vec,
};
use types::*;
use vault::Mode;

macro_rules! fails {
    ($call:expr, $e:expr) => {
        assert_eq!(
            SdkError::from($call.unwrap_err().unwrap()),
            SdkError::from($e)
        )
    };
}

/// A house manager with a squad that's playing, and the world around them.
fn with_manager<'a>() -> (World<'a>, Address) {
    let w = World::new(false);
    let (m, v) = w.funded(0, 1_000);
    v.assign(&0, &(1_000 * D));
    w.league.set_house(&vec![&w.e, m.clone()]);
    w.squads.first(&m, &w.balanced());
    w.kickoff.run(&m, &0, &vec![&w.e, w.pot(&m, 0)]);
    (w, m)
}

#[test]
fn a_new_squad_is_really_bought() {
    let (w, m) = with_manager();
    let v = w.vault(&m);
    let pot = v.pot(&0).unwrap();
    let split: std::vec::Vec<i128> = (0..8)
        .map(|i| value_of(pot.holdings.get_unchecked(i), w.now[i as usize], 7) / D)
        .collect();
    assert_eq!(split, [200, 0, 0, 199, 99, 199, 0, 299]);
    assert_eq!(pot.matched, Some(0));
    assert!(v.value(&0) > 998 * D && v.value(&0) <= 1_000 * D);
    // The vault holds what the pot says, and the kickoff kept nothing but dust.
    for (i, t) in w.tokens.iter().enumerate() {
        let t = TokenClient::new(&w.e, t);
        assert!(t.balance(&v.address) >= pot.holdings.get_unchecked(i as u32));
        assert!(value_of(t.balance(&w.kickoff.address), w.now[i], 7) < D / 1_000);
    }
}

#[test]
fn only_the_owner_can_take_money_out() {
    let (w, m) = with_manager();
    let (follower, v) = w.funded(1, 100);
    v.follow(&m, &(50 * D), &Mode::Auto, &1_500);
    let keeper = Address::generate(&w.e);
    let calls = |v: &vault::VaultContractClient, to: &Address| {
        [
            v.try_withdraw(to, &D).is_ok(),
            v.try_withdraw_assets(&1, to).is_ok(),
            v.try_withdraw_token(&w.tokens[0], to, &D).is_ok(),
            v.try_use_version(&String::from_str(&w.e, "v1")).is_ok(),
            v.try_leave(&1).is_ok(),
            v.try_close(&1).is_ok(),
            v.try_trade(&1, &Vec::from_array(&w.e, [0; 8])).is_ok(),
            v.try_level(&0).is_ok(),
            v.try_sell_some(&1_000).is_ok(),
        ]
    };
    // Nobody's signature but the one each call is given.
    for who in [&m, &keeper, &w.admin, &Address::generate(&w.e)] {
        let args: Vec<soroban_sdk::Val> = (who.clone(), D).into_val(&w.e);
        w.e.mock_auths(&[soroban_sdk::testutils::MockAuth {
            address: who,
            invoke: &soroban_sdk::testutils::MockAuthInvoke {
                contract: &v.address,
                fn_name: "withdraw",
                args,
                sub_invokes: &[],
            },
        }]);
        assert_eq!(calls(&v, who), [false; 9]);
    }
    w.e.mock_all_auths();
    // The owner can, also while trading is paused.
    w.registry.set_pause(&true);
    let home = Address::generate(&w.e);
    v.withdraw(&home, &(50 * D));
    v.withdraw_assets(&1, &home);
    assert_eq!(TokenClient::new(&w.e, &w.tokens[0]).balance(&home), 100 * D);
    fails!(v.try_assign(&0, &(10 * D)), Error::Paused);
    let _ = follower;
}

#[test]
fn eight_pots_get_one_price() {
    let (w, m) = with_manager();
    let mut pots = Vec::new(&w.e);
    let mut vaults = std::vec::Vec::new();
    for n in 1..9 {
        let (f, v) = w.funded(n, 1_000);
        v.follow(&m, &(n as i128 * 100 * D), &Mode::Auto, &0);
        pots.push_back(w.pot(&f, 1));
        vaults.push(v);
    }
    assert!(w.kickoff.run(&m, &0, &pots));
    // Bitcoin per dollar put in is the same for a $100 pot and an $800 one, to a few parts in a million.
    let rate = |i: usize| {
        vaults[i].pot(&1).unwrap().holdings.get_unchecked(7) * 1_000_000_000
            / ((i as i128 + 1) * 100 * D)
    };
    for i in 0..8 {
        assert!(
            (rate(i) - rate(7)).abs() * 100_000 <= rate(7),
            "{i}: {} {}",
            rate(i),
            rate(7)
        );
        let paid = (i as i128 + 1) * 100 * D;
        assert!(vaults[i].value(&1) * 100 > paid * 98);
    }
}

#[test]
fn a_changed_squad_trades_only_the_difference() {
    let (mut w, m) = with_manager();
    // XLM comes in for the euro, at the same share.
    let new = w.squad([(0, 2), (3, 2), (6, 1), (5, 2), (7, 3)], [2, 4], 7, 3);
    w.seal(&m, 1, &new);
    w.deadline(1, [0; 8]);
    assert!(w.squads.reveal(&m, &1, &new, &w.salt()));
    let before = w.vault(&m).pot(&0).unwrap().holdings;
    assert!(w.kickoff.run(&m, &1, &vec![&w.e, w.pot(&m, 0)]));
    let after = w.vault(&m).pot(&0).unwrap().holdings;
    assert_eq!(after.get_unchecked(4), 0);
    assert!(after.get_unchecked(6) > 0);
    for same in [3, 5, 7] {
        assert_eq!(before.get_unchecked(same), after.get_unchecked(same));
    }
    // Once matched, running it again has nothing to do.
    fails!(
        w.kickoff.try_run(&m, &1, &vec![&w.e, w.pot(&m, 0)]),
        Error::AlreadyDone
    );
}

/// Follows with $100 and moves Bitcoin at the next deadline by some basis points.
fn follow_and_move(
    w: &mut World,
    m: &Address,
    n: u32,
    up: i128,
) -> vault::VaultContractClient<'static> {
    let (f, v) = w.funded(n, 200);
    v.follow(m, &(100 * D), &Mode::Auto, &0);
    w.kickoff.run(m, &0, &vec![&w.e, w.pot(&f, 1)]);
    let mut moves = [0; 8];
    moves[7] = up;
    w.deadline(1, moves);
    v
}

#[test]
fn the_cut_is_only_on_new_profit() {
    let (mut w, m) = with_manager();
    let v = follow_and_move(&mut w, &m, 1, 1_000);
    let (before, mine) = (v.value(&1), w.vault(&m).cash());
    assert!(before > 102 * D);
    v.settle_fee(&1);
    let fee = w.vault(&m).cash() - mine;
    assert_eq!(fee, (before - 100 * D) * 500 / BPS);
    fails!(v.try_settle_fee(&1), Error::TooEarly);

    // Down 9%, then back up but still below the old best: nothing is due.
    w.deadline(2, [0, 0, 0, 0, 0, 0, 0, -900]);
    w.deadline(6, [0, 0, 0, 0, 0, 0, 0, 500]);
    assert!(v.value(&1) < v.pot(&1).unwrap().best);
    let mine = w.vault(&m).cash();
    v.settle_fee(&1);
    assert_eq!(w.vault(&m).cash(), mine);
}

#[test]
fn a_deposit_is_not_profit_and_does_not_move_the_record() {
    let (mut w, m) = with_manager();
    let v = follow_and_move(&mut w, &m, 1, 0);
    v.settle_fee(&1);
    let (record, mine) = (v.unit_price(&1), w.vault(&m).cash());
    v.top_up(&1, &(90 * D));
    assert!((v.unit_price(&1) - record).abs() <= 1);
    w.set_time(BASE + 6 * WEEK + 5);
    v.settle_fee(&1);
    assert_eq!(w.vault(&m).cash(), mine);
    // The same for a manager's own squad.
    let own = w.vault(&m);
    let record = own.unit_price(&0);
    w.mint(0, &own.address, 5_000 * D);
    own.assign(&0, &(5_000 * D));
    assert!((own.unit_price(&0) - record).abs() <= 1);
}

#[test]
fn the_floor_sells_a_falling_pot() {
    let (mut w, m) = with_manager();
    let (f, v) = w.funded(1, 100);
    v.follow(&m, &(100 * D), &Mode::Auto, &1_000);
    w.kickoff.run(&m, &0, &vec![&w.e, w.pot(&f, 1)]);
    fails!(
        w.kickoff.try_sell(&vec![&w.e, w.pot(&f, 1)]),
        Error::AlreadyDone
    );
    w.move_prices([0, 0, 0, 0, 0, 0, 0, -3_500]);
    assert!(w.kickoff.sell(&vec![&w.e, w.pot(&f, 1)]));
    assert_eq!(v.pots().len(), 0);
    assert!(v.cash() > 88 * D && v.cash() < 90 * D);
    assert_eq!(w.registry.player(&m).behind, 0);
}

#[test]
fn asking_first_keeps_last_weeks_squad() {
    let (mut w, m) = with_manager();
    let (f, v) = w.funded(1, 100);
    v.follow(&m, &(100 * D), &Mode::Ask, &1_500);
    let pots = vec![&w.e, w.pot(&f, 1)];
    w.kickoff.run(&m, &0, &pots);
    w.deadline(1, [0; 8]);
    fails!(w.kickoff.try_run(&m, &1, &pots), Error::AlreadyDone);
    v.approve_gameweek(&1, &1);
    assert!(w.kickoff.run(&m, &1, &pots));
}

#[test]
fn a_bad_trade_moves_nothing() {
    let (w, m) = with_manager();
    // A follower so big that the pool's curve would cost it more than the guard allows.
    let (f, v) = w.funded(1, 40_000);
    v.follow(&m, &(40_000 * D), &Mode::Auto, &0);
    let full = w.kickoff.run(&m, &0, &vec![&w.e, w.pot(&f, 1)]);
    // The pool rule buys part now and holds the rest back.
    assert!(!full);
    assert!(v.value(&1) * 100 > 40_000 * D * 98);
    assert!(v.pot(&1).unwrap().matched.is_none());
}

#[test]
fn the_vault_refuses_a_loss_beyond_the_guard() {
    let (w, m) = with_manager();
    let v = w.vault(&m);
    let before = v.pot(&0).unwrap().holdings;
    // Someone in the kickoff's place hands back less than they took.
    let mut dollars = Vec::from_array(&w.e, [0; 8]);
    dollars.set(0, before.get_unchecked(0));
    v.trade(&0, &dollars);
    fails!(
        v.try_receive(&0, &Vec::from_array(&w.e, [0; 8])),
        Error::LossGuard
    );
    // Or claims to have sent tokens that never came.
    let mut lie = before.clone();
    for i in 1..8 {
        lie.set(i, 0);
    }
    fails!(v.try_receive(&0, &lie), Error::BadInput);
}

#[test]
fn vault_code_is_locked() {
    let (w, m) = with_manager();
    let v1 = String::from_str(&w.e, "v1");
    let hash = w.registry.version(&v1).unwrap();
    fails!(
        w.registry.try_publish_version(&v1, &hash),
        Error::VersionLocked
    );
    fails!(
        w.vault(&m).try_use_version(&String::from_str(&w.e, "v9")),
        Error::NotFound
    );
    // The version it already runs isn't a move.
    fails!(w.vault(&m).try_use_version(&v1), Error::BadInput);
}

#[test]
fn real_money_changes_wait_in_public() {
    let w = World::new(true);
    let id = w.registry.set_setting(&Setting::LossGuard, &9_000);
    assert_eq!(w.registry.setting(&Setting::LossGuard), 100);
    fails!(w.registry.try_apply(&id), Error::TooEarly);
    w.set_time(BASE + 60 + 172_800);
    w.registry.apply(&id);
    assert_eq!(w.registry.setting(&Setting::LossGuard), 9_000);
    fails!(
        w.registry.try_fill_role(&Role::Kickoff, &w.admin),
        Error::AlreadyDone
    );
}

#[test]
fn a_frozen_starter_is_replaced_from_the_bench() {
    let (mut w, m) = with_manager();
    w.registry.set_frozen(&4, &true);
    w.deadline(1, [0; 8]);
    assert!(w.kickoff.run(&m, &1, &vec![&w.e, w.pot(&m, 0)]));
    let h = w.vault(&m).pot(&0).unwrap().holdings;
    // The euro can't be sold, so it stays. USDY, first on the bench, takes its 10%.
    assert!(h.get_unchecked(4) > 0);
    assert!(value_of(h.get_unchecked(2), w.now[2], 7) > 80 * D);
}

#[test]
fn seals_open_only_after_the_deadline_and_only_once() {
    let (mut w, m) = with_manager();
    let s = w.balanced();
    w.seal(&m, 1, &s);
    fails!(w.squads.try_reveal(&m, &1, &s, &w.salt()), Error::TooEarly);
    w.deadline(1, [0; 8]);
    fails!(
        w.squads
            .try_seal(&m, &1, &w.salt(), &soroban_sdk::Bytes::new(&w.e)),
        Error::DeadlinePassed
    );
    // Until it's opened nobody can trade on a guess.
    fails!(w.squads.try_squad_at(&m, &1), Error::TooEarly);
    // Another player's copy of the seal doesn't open.
    let (thief, _) = w.funded(1, 0);
    fails!(
        w.squads.try_reveal(&thief, &1, &s, &w.salt()),
        Error::NotFound
    );
    let mut other = s.clone();
    other.captain = 3;
    other.vice = 7;
    fails!(
        w.squads.try_reveal(&m, &1, &other, &w.salt()),
        Error::BadSeal
    );
    assert!(w.squads.reveal(&m, &1, &s, &w.salt()));
    fails!(w.squads.try_reveal(&m, &1, &s, &w.salt()), Error::NotFound);
}

#[test]
fn transfers_carry_over_and_extra_ones_cost() {
    let (mut w, m) = with_manager();
    let base = w.balanced();
    let two_new = w.squad([(1, 2), (3, 2), (6, 1), (5, 2), (7, 3)], [2, 0], 7, 3);
    let play = |w: &mut World, g: u32, s: &Squad| {
        w.seal(&m, g, s);
        w.deadline(g, [0; 8]);
        w.squads.reveal(&m, &g, s, &w.salt());
        w.squads.squad_at(&m, &g)
    };
    assert_eq!(play(&mut w, 1, &two_new).extra, 0); // the season's first squad is free
    assert_eq!(play(&mut w, 2, &base).extra, 1); // two made, one free
    assert_eq!(play(&mut w, 3, &base).extra, 0);
    assert_eq!(w.squads.transfers(&m), Some(2)); // carried over
                                                 // A Free Hit costs nothing and the old five comes back.
    let mut hit = two_new.clone();
    hit.chip = Chip::FreeHit;
    assert_eq!(play(&mut w, 4, &hit).extra, 0);
    assert_eq!(w.squads.squad_at(&m, &5).squad, base);
    assert_eq!(w.squads.chips(&m), 0); // a new season next
}

#[test]
fn a_broken_or_closed_chip_squad_is_rejected() {
    let (mut w, m) = with_manager();
    let mut s = w.balanced();
    s.chip = Chip::TripleCaptain; // opens in Division 3
    w.seal(&m, 1, &s);
    w.deadline(1, [0; 8]);
    assert!(!w.squads.reveal(&m, &1, &s, &w.salt()));
    assert_eq!(w.squads.squad_at(&m, &1).squad, w.balanced());
}

#[test]
fn prices_that_disagree_stop_trading_and_then_score_on_one() {
    let (mut w, m) = with_manager();
    w.set_time(BASE + WEEK + 5);
    let mut other = w.now;
    other[7] = other[7] * 103 / 100;
    let v = |p| Vec::from_array(&w.e, p);
    w.prices.push_mirror(&v(w.now), &v(other), &2);
    fails!(w.prices.try_guard_price(&7), Error::PriceDisputed);
    fails!(w.prices.try_snapshot(&1), Error::PriceDisputed);
    w.set_time(BASE + WEEK + 1_800);
    w.prices.push_mirror(&v(w.now), &v(other), &2);
    w.prices.snapshot(&1);
    assert!(w.prices.snapshot_at(&1).unwrap().one_source);
    w.set_time(BASE + WEEK + 4_000);
    fails!(w.prices.try_guard_price(&7), Error::StalePrice);
    let _ = (&mut w, m);
}

#[test]
fn following_has_its_rules() {
    let (w, m) = with_manager();
    let v = w.vault(&m);
    w.mint(0, &v.address, 100 * D);
    fails!(
        v.try_follow(&m, &(20 * D), &Mode::Auto, &0),
        Error::SameOwner
    );
    let (_, f) = w.funded(1, 100);
    fails!(
        f.try_follow(&m, &(9 * D), &Mode::Auto, &0),
        Error::BelowMinimum
    );
    fails!(
        f.try_follow(&m, &(20 * D), &Mode::Auto, &7),
        Error::BadInput
    );
    w.registry.accept_followers(&m, &false);
    fails!(
        f.try_follow(&m, &(20 * D), &Mode::Auto, &0),
        Error::ManagerFull
    );
    // A Division 4 manager can't be followed.
    let (p, _) = w.funded(2, 0);
    w.league.join(&p);
    fails!(
        f.try_follow(&p, &(20 * D), &Mode::Auto, &0),
        Error::NotFound
    );
}

#[test]
fn a_pot_with_no_spare_cash_still_kicks_off() {
    let (mut w, m) = with_manager();
    // One asset wants topping up, nothing is far enough over to sell, and the cash is a touch short.
    w.deadline(1, [0, 0, 0, 170, 300, 170, 0, -300]);
    let v = w.vault(&m);
    let before = v.pot(&0).unwrap().holdings;
    let cash = v.cash();
    assert!(w.kickoff.run(&m, &1, &vec![&w.e, w.pot(&m, 0)]));
    let pot = v.pot(&0).unwrap();
    assert_eq!(pot.matched, Some(1));
    assert_eq!(pot.holdings.slice(1..), before.slice(1..));
    // A new season starts level at $1,000. What's over goes to the vault's cash, to the last unit.
    assert_eq!(
        pot.holdings.get_unchecked(0) + v.cash(),
        before.get_unchecked(0) + cash
    );
    assert!(v.cash() > cash);
}

#[test]
fn selling_some_keeps_the_split_and_frees_the_cash() {
    let (w, m) = with_manager();
    let v = w.vault(&m);
    let before = v.pot(&0).unwrap();
    let (worth, cash) = (v.value(&0), v.cash());
    let id = v.sell_some(&2_500);
    // Three quarters of every asset stays, so the locked split doesn't change.
    let after = v.pot(&0).unwrap();
    for i in 0..8 {
        let (was, is) = (before.holdings.get_unchecked(i), after.holdings.get_unchecked(i));
        assert_eq!(is, was - was * 2_500 / 10_000);
    }
    assert_eq!(after.put_in, before.put_in - before.put_in * 2_500 / 10_000);
    assert!(v.pot(&id).unwrap().leaving);
    // One slice at a time.
    fails!(v.try_sell_some(&1_000), Error::AlreadyDone);
    // All of it goes through selling the squad, and nothing isn't a sale.
    fails!(v.try_sell_some(&10_000), Error::BadInput);
    fails!(v.try_sell_some(&0), Error::BadInput);
    assert!(w.kickoff.sell(&vec![&w.e, w.pot(&m, id)]));
    assert!(v.pot(&id).is_none());
    let freed = v.cash() - cash;
    assert!((freed - worth / 4).abs() <= worth / 100, "{freed} of {worth}");
    assert!((v.value(&0) - worth * 3 / 4).abs() <= D);
}

#[test]
fn a_vault_only_moves_to_a_newer_version() {
    let (w, m) = with_manager();
    let v = w.vault(&m);
    let tag = |t: &str| String::from_str(&w.e, t);
    let hash = w.e.deployer().upload_contract_wasm(VAULT);
    w.registry.publish_version(&tag("v2"), &hash);
    v.use_version(&tag("v2"));
    fails!(v.try_use_version(&tag("v1")), Error::BadInput);
    fails!(v.try_use_version(&tag("v2")), Error::BadInput);
}

#[test]
fn new_vault_code_waits_in_public_too() {
    let w = World::new(true);
    let v2 = String::from_str(&w.e, "v2");
    let hash = w.e.deployer().upload_contract_wasm(VAULT);
    let id = w.registry.publish_version(&v2, &hash);
    assert_eq!(w.registry.latest(), String::from_str(&w.e, "v1"));
    fails!(w.registry.try_apply(&id), Error::TooEarly);
    w.set_time(BASE + 60 + 172_800);
    w.registry.apply(&id);
    assert_eq!(w.registry.latest(), v2);
}

#[test]
fn a_waiting_change_can_be_replaced_cancelled_or_left_to_expire() {
    let w = World::new(true);
    // A newer proposal for the same setting replaces the older one, so a mistake can't land after its fix.
    let mistake = w.registry.set_setting(&Setting::LossGuard, &9_000);
    let fix = w.registry.set_setting(&Setting::LossGuard, &150);
    assert!(w.registry.pending(&mistake).is_none());
    // The admin can withdraw one.
    let other = w.registry.set_setting(&Setting::MinAmount, &1);
    w.registry.cancel(&other);
    assert!(w.registry.pending(&other).is_none());
    // One nobody applies within a week of being ready is dropped.
    w.set_time(BASE + 60 + 172_800 + 7 * 86_400 + 1);
    fails!(w.registry.try_apply(&fix), Error::NotFound);
    assert_eq!(w.registry.setting(&Setting::LossGuard), 100);
}

#[test]
fn a_sealed_squad_must_open_within_the_hour() {
    let (mut w, m) = with_manager();
    let s = w.balanced();
    w.seal(&m, 1, &s);
    w.deadline(1, [0; 8]);
    // The league allows a day, but nobody gets more than an hour of prices to choose with.
    w.set_time(w.registry.clock().deadline(1) + 3_600);
    fails!(w.squads.try_reveal(&m, &1, &s, &w.salt()), Error::DeadlinePassed);
}
