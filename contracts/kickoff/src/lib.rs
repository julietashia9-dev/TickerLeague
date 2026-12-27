#![no_std]
//! Trades a batch of pots to the same squad at the same price. Buys and sells cancel out inside
//! the batch first, and only the difference goes to the market, once per asset.
//! This contract has no admin and can't be changed.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error, token::TokenClient,
    Address, Env, Vec,
};
use types::*;

const MAX_POTS: usize = 8;
const N: usize = ASSETS as usize;
/// Differences under half a percent of a pot aren't worth a trade.
const TOO_SMALL: i128 = 200;
/// The first entry window of the day opens at 02:00 UTC.
const WINDOW_FROM: u64 = 7_200;

#[contracttype]
enum Key {
    Registry,
}

/// A pot, named by its vault's owner.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PotId {
    pub owner: Address,
    pub pot: u32,
}

#[contractevent]
pub struct KickedOff {
    #[topic]
    pub manager: Address,
    #[topic]
    pub gameweek: u32,
    pub pots: u32,
}
#[contractevent]
pub struct Sold {
    pub pots: u32,
}
/// Part of a trade was bigger than the pool allows now. The rest waits for the next window.
#[contractevent]
pub struct HeldBack {
    #[topic]
    pub asset: u32,
    pub value: i128,
}

#[contract]
pub struct KickoffContract;

struct Side<'a> {
    vault: VaultClient<'a>,
    id: u32,
    hold: [i128; N],
    sell: [i128; N],
    /// Dollars set aside to buy each asset.
    budget: [i128; N],
    /// Dollars this pot should keep.
    keep: i128,
    cash: i128,
}

struct Desk<'a> {
    e: &'a Env,
    assets: Vec<Asset>,
    set: PriceSet,
    market: MarketClient<'a>,
    market_at: Address,
    guard: [i128; 2],
}

impl Desk<'_> {
    fn price(&self, a: usize) -> i128 {
        self.set.prices.get_unchecked(a as u32)
    }
    fn decimals(&self, a: usize) -> u32 {
        self.assets.get_unchecked(a as u32).decimals
    }
    fn token(&self, a: usize) -> Address {
        self.assets.get_unchecked(a as u32).token
    }
    fn open(&self, a: usize) -> bool {
        self.set.ok & (1 << a) != 0
    }
    fn value(&self, a: usize, amount: i128) -> i128 {
        value_of(amount, self.price(a), self.decimals(a))
    }
    fn swap(&self, from: usize, to: usize, amount: i128) -> i128 {
        if amount <= 0 {
            return 0;
        }
        let fair = amount_for(self.value(from, amount), self.price(to), self.decimals(to));
        let guard = self.guard[(from == N - 1 || to == N - 1) as usize];
        let (token_in, token_out) = (self.token(from), self.token(to));
        TokenClient::new(self.e, &token_in).transfer(
            &self.e.current_contract_address(),
            &self.market_at,
            &amount,
        );
        self.market.swap(
            &token_in,
            &token_out,
            &amount,
            &(fair * (BPS - guard) / BPS),
        )
    }

    /// Runs every pot's sells, then its buys. Returns false when a pool was too small for all of it.
    fn trade(&self, sides: &mut [Option<Side>], count: usize) -> bool {
        let e = self.e;
        let usdc = self.token(0);
        let mut full = true;
        let sides = &mut sides[..count];
        let total = |sides: &[Option<Side>], f: &dyn Fn(&Side) -> i128| {
            sides.iter().flatten().map(f).sum::<i128>()
        };

        // How much of each sale another pot in the batch buys, and how much the pool can take.
        let mut crossed = [0i128; N];
        for a in 1..N {
            let selling = total(sides, &|s| s.sell[a]);
            if selling == 0 {
                continue;
            }
            let wanted = total(sides, &|s| s.budget[a]) * 98 / 100;
            crossed[a] = selling.min(amount_for(wanted, self.price(a), self.decimals(a)));
            let room = self.market.room(&self.token(a), &usdc);
            if selling - crossed[a] > room {
                full = false;
                HeldBack {
                    asset: a as u32,
                    value: self.value(a, selling - crossed[a] - room),
                }
                .publish(e);
                for s in sides.iter_mut().flatten() {
                    s.sell[a] = s.sell[a] * (crossed[a] + room) / selling;
                }
            }
        }
        for s in sides.iter_mut().flatten() {
            // A pot that only buys hands over just what it spends, which saves sending change back.
            let spend: i128 = s.budget.iter().sum();
            s.sell[0] = if s.sell.iter().any(|x| *x > 0) {
                s.hold[0]
            } else {
                spend.min(s.hold[0] - s.keep).max(0)
            };
            s.vault.trade(&s.id, &Vec::from_array(e, s.sell));
            s.cash = s.sell[0];
            s.keep -= s.hold[0] - s.sell[0];
        }
        for a in 1..N {
            let selling = total(sides, &|s| s.sell[a]);
            if selling == 0 {
                continue;
            }
            crossed[a] = crossed[a].min(selling);
            let got = self.value(a, crossed[a]) + self.swap(a, 0, selling - crossed[a]);
            for s in sides.iter_mut().flatten() {
                s.cash += got * s.sell[a] / selling;
            }
        }

        // Fit each pot's buys to the dollars it really has.
        for s in sides.iter_mut().flatten() {
            let want: i128 = s.budget.iter().sum();
            let have = (s.cash - s.keep).max(0);
            if want > have {
                s.budget = s.budget.map(|b| b * have / want);
            }
        }
        let mut bought = [[0i128; N]; MAX_POTS];
        for a in 1..N {
            let mut spend = total(sides, &|s| s.budget[a]);
            if spend == 0 {
                continue;
            }
            let inside = self.value(a, crossed[a]);
            if spend < inside {
                panic_with_error!(e, Error::LossGuard);
            }
            let room = self.market.room(&usdc, &self.token(a));
            if spend - inside > room {
                full = false;
                HeldBack {
                    asset: a as u32,
                    value: spend - inside - room,
                }
                .publish(e);
                let fits = inside + room;
                for s in sides.iter_mut().flatten() {
                    s.budget[a] = s.budget[a] * fits / spend;
                }
                spend = total(sides, &|s| s.budget[a]);
            }
            let got = crossed[a] + self.swap(0, a, (spend - inside).max(0));
            for (s, b) in sides.iter().flatten().zip(bought.iter_mut()) {
                b[a] = got * s.budget[a] / spend;
            }
        }
        let me = e.current_contract_address();
        for (s, b) in sides.iter().flatten().zip(bought.iter_mut()) {
            b[0] = s.cash - s.budget.iter().sum::<i128>();
            for (a, amount) in b.iter().enumerate().filter(|(_, x)| **x > 0) {
                TokenClient::new(e, &self.token(a)).transfer(&me, &s.vault.address, amount);
            }
        }
        for (s, b) in sides.iter().flatten().zip(bought) {
            s.vault.receive(&s.id, &Vec::from_array(e, b));
        }
        full
    }
}

fn desk<'a>(e: &'a Env, r: &RegistryClient) -> Desk<'a> {
    if r.paused() {
        panic_with_error!(e, Error::Paused);
    }
    let market_at = r.address(&Role::Market);
    Desk {
        e,
        assets: r.assets(),
        set: PricesClient::new(e, &r.address(&Role::Prices)).guard_prices(),
        market: MarketClient::new(e, &market_at),
        market_at,
        guard: [
            r.setting(&Setting::LossGuard),
            r.setting(&Setting::LossGuardBitcoin),
        ],
    }
}

fn holdings(view: &PotView) -> [i128; N] {
    core::array::from_fn(|i| view.holdings.get_unchecked(i as u32))
}

/// Real money only trades in the entry windows and straight after a deadline.
fn check_window(e: &Env, r: &RegistryClient) {
    let every = r.setting(&Setting::WindowEvery) as u64;
    if every == 0 {
        return;
    }
    let (now, length, clock) = (
        e.ledger().timestamp(),
        r.setting(&Setting::WindowLength) as u64,
        r.clock(),
    );
    let after_deadline = clock
        .current(now)
        .is_some_and(|g| now - clock.deadline(g) < every);
    if !after_deadline && (now + every - WINDOW_FROM % every) % every >= length {
        panic_with_error!(e, Error::TooEarly);
    }
}

#[contractimpl]
impl KickoffContract {
    pub fn __constructor(e: Env, registry: Address) {
        e.storage().instance().set(&Key::Registry, &registry);
    }

    /// Matches up to eight pots to a manager's squad for the gameweek that's playing. Anyone can call it.
    pub fn run(e: Env, manager: Address, gameweek: u32, pots: Vec<PotId>) -> bool {
        let r = RegistryClient::new(&e, &e.storage().instance().get(&Key::Registry).unwrap());
        check_window(&e, &r);
        let clock = r.clock();
        if pots.is_empty()
            || pots.len() as usize > MAX_POTS
            || clock.current(e.ledger().timestamp()).unwrap_or(0) != gameweek
        {
            panic_with_error!(&e, Error::BadInput);
        }
        let d = desk(&e, &r);
        let played = SquadsClient::new(&e, &r.address(&Role::Squads)).squad_at(&manager, &gameweek);
        // Assets that couldn't play at the deadline are replaced from the bench.
        let snapshot = PricesClient::new(&e, &r.address(&Role::Prices)).price_at(&gameweek);
        let split = played
            .squad
            .line_up(snapshot.map_or(d.set.ok, |s| s.ok))
            .split();
        let week = clock.week(gameweek).week;
        let stake = r.setting(&Setting::SeasonStake);

        let mut sides: [Option<Side>; MAX_POTS] = [const { None }; MAX_POTS];
        let mut count = 0;
        let mut blocked = false;
        for id in pots.iter() {
            let Some(at) = r.vault_of(&id.owner) else {
                continue;
            };
            let vault = VaultClient::new(&e, &at);
            let own = id.pot == 0;
            let view = vault.pot_view(&id.pot);
            if view.manager != manager
                || view.exit
                || !view.approved
                || view.matched == Some(gameweek)
            {
                continue;
            }
            let fresh = own && stake > 0 && (week == 0 || view.matched.is_none());
            if fresh {
                vault.level(&stake);
            }
            let view = if fresh { vault.pot_view(&id.pot) } else { view };
            let mut split = split;
            if view.no_usdy {
                split[3] += core::mem::take(&mut split[2]);
            }
            let hold = holdings(&view);
            let worth: [i128; N] =
                core::array::from_fn(|a| if d.open(a) { d.value(a, hold[a]) } else { 0 });
            let all: i128 = worth.iter().sum();
            let base = if fresh { all.min(stake) } else { all };
            let mut s = Side {
                vault,
                id: id.pot,
                hold,
                sell: [0; N],
                budget: [0; N],
                keep: 0,
                cash: 0,
            };
            for a in 1..N {
                let target = base * split[a] / BPS;
                let gap = target - worth[a];
                if gap.abs() * TOO_SMALL < base && target > 0 {
                    continue;
                }
                if !d.open(a) {
                    blocked |= target > 0;
                } else if target == 0 {
                    s.sell[a] = hold[a];
                } else if gap < 0 {
                    s.sell[a] = amount_for(-gap, d.price(a), d.decimals(a)).min(hold[a]);
                } else {
                    s.budget[a] = gap;
                }
            }
            s.keep = base * split[0] / BPS + (all - base);
            if s.keep * TOO_SMALL < base {
                s.keep = 0;
            }
            sides[count] = Some(s);
            count += 1;
        }
        if count == 0 {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        let full = d.trade(&mut sides, count) && !blocked;
        for s in sides.iter().flatten() {
            if s.id == 0 && stake > 0 && week == 0 {
                s.vault.level(&stake);
            }
            if full {
                s.vault.mark(&s.id, &gameweek);
            }
        }
        KickedOff {
            manager,
            gameweek,
            pots: count as u32,
        }
        .publish(&e);
        full
    }

    /// Sells pots that are leaving or down to their floor. Anyone can call it, and pots that
    /// aren't due are left alone.
    pub fn sell(e: Env, pots: Vec<PotId>) -> bool {
        let r = RegistryClient::new(&e, &e.storage().instance().get(&Key::Registry).unwrap());
        check_window(&e, &r);
        if pots.len() as usize > MAX_POTS {
            panic_with_error!(&e, Error::BadInput);
        }
        let d = desk(&e, &r);
        let mut sides: [Option<Side>; MAX_POTS] = [const { None }; MAX_POTS];
        let mut count = 0;
        for id in pots.iter() {
            let Some(at) = r.vault_of(&id.owner) else {
                continue;
            };
            let vault = VaultClient::new(&e, &at);
            let view = vault.pot_view(&id.pot);
            if !view.exit {
                continue;
            }
            let hold = holdings(&view);
            let sell = core::array::from_fn(|a| if a > 0 && d.open(a) { hold[a] } else { 0 });
            sides[count] = Some(Side {
                vault,
                id: id.pot,
                hold,
                sell,
                budget: [0; N],
                keep: 0,
                cash: 0,
            });
            count += 1;
        }
        if count == 0 {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        let full = d.trade(&mut sides, count);
        if full {
            for s in sides.iter().flatten() {
                s.vault.close(&s.id);
            }
        }
        Sold { pots: count as u32 }.publish(&e);
        full
    }
}
