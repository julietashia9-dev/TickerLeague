#![no_std]
//! One player's money: USDC cash, their own squad (pot 0), and a pot for each manager they follow.
//! Only the owner can take money out. The kickoff can only swap one roster asset for another.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error, token::TokenClient,
    Address, ContractExecutable, ContractExecutableRef, Env, String, Vec,
};
use types::*;

/// A pot's unit price starts at one dollar, with 7 decimals.
const UNIT: i128 = 10_000_000;
pub const OWN: u32 = 0;

#[contracttype]
enum Key {
    Owner,
    Registry,
    /// Fixed when the vault opens. It only changes when the owner moves to a newer version.
    Kickoff,
    NextPot,
    NoUsdy,
    Pot(u32),
    Following(Address),
    /// A trade between its two halves.
    Trading(u32),
    /// The number of the version this vault runs. Absent means the first.
    Version,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Mode {
    /// The owner approves each gameweek's squad.
    Ask = 0,
    Auto = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pot {
    pub manager: Address,
    pub holdings: Vec<i128>,
    /// Money put in, less money taken out. The exit floor counts from here.
    pub put_in: i128,
    /// The pot's best value so far. A cut is only taken above it.
    pub best: i128,
    pub units: i128,
    pub mode: Mode,
    /// Basis points the pot may fall before it's sold. Zero is off.
    pub floor: i128,
    /// The manager's cut, fixed when following starts.
    pub rate: i128,
    pub matched: Option<u32>,
    pub approved: Option<u32>,
    pub leaving: bool,
    /// The season a cut was last settled in.
    pub season: u32,
}

#[contractevent]
pub struct Deposited {
    pub amount: i128,
}
#[contractevent]
pub struct Assigned {
    #[topic]
    pub pot: u32,
    pub amount: i128,
}
#[contractevent]
pub struct Followed {
    #[topic]
    pub manager: Address,
    pub pot: u32,
    pub amount: i128,
    pub rate: i128,
}
#[contractevent]
pub struct Approved {
    #[topic]
    pub pot: u32,
    pub gameweek: u32,
}
#[contractevent]
pub struct Traded {
    #[topic]
    pub pot: u32,
    pub before: i128,
    pub after: i128,
}
#[contractevent]
pub struct FeePaid {
    #[topic]
    pub manager: Address,
    pub pot: u32,
    pub amount: i128,
}
/// Part of the owner's squad moved to a pot of its own, to be sold at the next window.
#[contractevent]
pub struct SellingSome {
    #[topic]
    pub pot: u32,
    pub share: i128,
}
#[contractevent]
pub struct Left {
    #[topic]
    pub pot: u32,
    pub manager: Address,
    pub cash: i128,
}
#[contractevent]
pub struct Withdrawn {
    pub to: Address,
    pub token: Address,
    pub amount: i128,
}

#[contract]
pub struct VaultContract;

fn inst<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(e: &Env, key: &Key) -> T {
    e.storage().instance().get(key).unwrap()
}
fn owner(e: &Env) -> Address {
    let o: Address = inst(e, &Key::Owner);
    o.require_auth();
    e.storage().instance().extend_ttl(TTL_LOW, TTL_HIGH);
    o
}
fn registry(e: &Env) -> RegistryClient<'_> {
    RegistryClient::new(e, &inst(e, &Key::Registry))
}
fn only_kickoff(e: &Env) {
    inst::<Address>(e, &Key::Kickoff).require_auth();
}
/// The number in a version tag such as "v3". A tag without one counts as 0, so it can't be moved to.
fn number(tag: &String) -> u32 {
    let mut buf = [0u8; 16];
    let len = (tag.len() as usize).min(buf.len());
    tag.copy_into_slice(&mut buf[..len]);
    buf[..len].iter().filter(|b| b.is_ascii_digit()).fold(0u32, |n, b| n.saturating_mul(10).saturating_add((b - b'0') as u32))
}
fn fail(e: &Env, error: Error) -> ! {
    panic_with_error!(e, error)
}
fn load(e: &Env, id: u32) -> Pot {
    let key = Key::Pot(id);
    match e.storage().persistent().get::<_, Pot>(&key) {
        Some(p) => {
            e.storage().persistent().extend_ttl(&key, TTL_LOW, TTL_HIGH);
            // The record of who this pot follows lives as long as the pot does.
            let following = Key::Following(p.manager.clone());
            if id != OWN && e.storage().persistent().has(&following) {
                e.storage().persistent().extend_ttl(&following, TTL_LOW, TTL_HIGH);
            }
            p
        }
        None => fail(e, Error::NotFound),
    }
}
fn save(e: &Env, id: u32, pot: &Pot) {
    e.storage().persistent().set(&Key::Pot(id), pot);
}
fn open(e: &Env) -> RegistryClient<'_> {
    let r = registry(e);
    if r.paused() {
        fail(e, Error::Paused);
    }
    r
}
fn season(e: &Env, r: &RegistryClient) -> (u32, Week) {
    let clock = r.clock();
    let g = clock.current(e.ledger().timestamp()).unwrap_or(0);
    (g, clock.week(g))
}
fn worth(assets: &Vec<Asset>, prices: &Vec<i128>, holdings: &Vec<i128>) -> i128 {
    let line = |(i, a): (usize, Asset)| {
        value_of(
            holdings.get_unchecked(i as u32),
            prices.get_unchecked(i as u32),
            a.decimals,
        )
    };
    assets.iter().enumerate().map(line).sum()
}
/// Value now. Where a source is down the last known price is used, so it never fails.
fn value(e: &Env, r: &RegistryClient, pot: &Pot) -> i128 {
    let prices = PricesClient::new(e, &r.address(&Role::Prices))
        .guard_prices()
        .prices;
    worth(&r.assets(), &prices, &pot.holdings)
}
/// Tokens of one asset that pots hold.
/// Where a slice of the owner's squad waits to be sold. One at a time, so pot numbers don't grow with sales.
const SLICE: u32 = u32::MAX;
/// Every pot number that may be in use.
fn ids(e: &Env) -> impl Iterator<Item = u32> {
    let next: u32 = inst(e, &Key::NextPot);
    (0..next).chain(core::iter::once(SLICE))
}
fn held(e: &Env, asset: u32) -> i128 {
    let one = |id| {
        e.storage()
            .persistent()
            .get::<_, Pot>(&Key::Pot(id))
            .map_or(0, |p| p.holdings.get_unchecked(asset))
    };
    ids(e).map(one).sum()
}
fn free_cash(e: &Env, r: &RegistryClient) -> i128 {
    let token = r.assets().get_unchecked(USDC).token;
    TokenClient::new(e, &token).balance(&e.current_contract_address()) - held(e, USDC)
}
fn total_put_in(e: &Env) -> i128 {
    ids(e)
        .filter_map(|id| e.storage().persistent().get::<_, Pot>(&Key::Pot(id)))
        .map(|p| p.put_in.max(0))
        .sum()
}
fn add(pot: &mut Pot, value: i128, amount: i128) {
    pot.units += if pot.units == 0 || value <= 0 {
        amount
    } else {
        amount * pot.units / value
    };
    pot.holdings
        .set(USDC, pot.holdings.get_unchecked(USDC) + amount);
    pot.put_in += amount;
    pot.best += amount;
}
fn take(pot: &mut Pot, value: i128, amount: i128) {
    pot.units -= if value <= amount {
        pot.units
    } else {
        amount * pot.units / value
    };
    pot.holdings
        .set(USDC, pot.holdings.get_unchecked(USDC) - amount);
    pot.put_in = (pot.put_in - amount).max(0);
    pot.best = (pot.best - amount).max(0);
}
fn check_amount(e: &Env, r: &RegistryClient, pot_value: i128, amount: i128) {
    let s = r.settings(&Vec::from_array(
        e,
        [Setting::MinAmount, Setting::AccountLimit],
    ));
    if amount <= 0 || pot_value + amount < s.get_unchecked(0) {
        fail(e, Error::BelowMinimum);
    }
    if amount > free_cash(e, r) {
        fail(e, Error::BadInput);
    }
    let limit = s.get_unchecked(1);
    if limit > 0 && total_put_in(e) + amount > limit {
        fail(e, Error::OverLimit);
    }
}
/// What a manager has in their own squad.
fn own_money(e: &Env, r: &RegistryClient, manager: &Address) -> i128 {
    // A vault can't call itself, and following yourself is refused anyway.
    r.vault_of(manager)
        .filter(|v| *v != e.current_contract_address())
        .map_or(0, |v| VaultClient::new(e, &v).value(&OWN))
}
/// Pays the manager's cut of profit above the pot's best, once per season or on leaving.
fn settle(e: &Env, r: &RegistryClient, id: u32, pot: &mut Pot) {
    settle_at(e, r, id, pot, None)
}
/// `at` prices the pot instead of the price now, so a season's cut is worked out at its close.
fn settle_at(e: &Env, r: &RegistryClient, id: u32, pot: &mut Pot, at: Option<Vec<i128>>) {
    if id == OWN {
        return;
    }
    let assets = r.assets();
    let now = match at {
        Some(prices) => worth(&assets, &prices, &pot.holdings),
        None => value(e, r, pot),
    };
    // A manager who has gone down is paid the lower rate.
    let rate = pot.rate.min(r.rate(&pot.manager));
    let fee = (now - pot.best).max(0) * rate / BPS;
    let me = e.current_contract_address();
    if let (true, Some(to)) = (fee > 0, r.vault_of(&pot.manager)) {
        // From the pot's dollars first, then an even slice of everything else.
        let cash = fee.min(pot.holdings.get_unchecked(USDC));
        let (rest, others) = (fee - cash, now - pot.holdings.get_unchecked(USDC));
        for (i, a) in assets.iter().enumerate() {
            let i = i as u32;
            let h = pot.holdings.get_unchecked(i);
            let part = if i == USDC {
                cash
            } else if rest > 0 && others > 0 {
                h * rest / others
            } else {
                0
            };
            if part > 0 {
                TokenClient::new(e, &a.token).transfer(&me, &to, &part);
                pot.holdings.set(i, h - part);
            }
        }
        pot.best = now - fee;
        FeePaid {
            manager: pot.manager.clone(),
            pot: id,
            amount: fee,
        }
        .publish(e);
    }
}
fn remove(e: &Env, r: &RegistryClient, id: u32, pot: &Pot, cash: i128) {
    let owner: Address = inst(e, &Key::Owner);
    // A slice of the owner's own squad being sold isn't following anyone.
    if id != OWN && pot.manager != owner {
        r.back(&owner, &pot.manager, &-pot.put_in, &0);
        e.storage()
            .persistent()
            .remove(&Key::Following(pot.manager.clone()));
    }
    e.storage().persistent().remove(&Key::Pot(id));
    Left {
        pot: id,
        manager: pot.manager.clone(),
        cash,
    }
    .publish(e);
}

#[contractimpl]
impl VaultContract {
    pub fn __constructor(e: Env, owner: Address, registry: Address, kickoff: Address) {
        let s = e.storage().instance();
        s.set(&Key::Owner, &owner);
        s.set(&Key::Registry, &registry);
        s.set(&Key::Kickoff, &kickoff);
        s.set(&Key::NextPot, &1u32);
        s.extend_ttl(TTL_LOW, TTL_HIGH);
    }

    // The owner.

    pub fn deposit(e: Env, amount: i128) {
        let from = owner(&e);
        let token = open(&e).assets().get_unchecked(USDC).token;
        TokenClient::new(&e, &token).transfer(&from, &e.current_contract_address(), &amount);
        Deposited { amount }.publish(&e);
    }

    /// Puts cash behind the owner's own squad, or tops up a pot.
    pub fn assign(e: Env, pot: u32, amount: i128) {
        let me = owner(&e);
        let r = open(&e);
        let mut p = if pot == OWN && !e.storage().persistent().has(&Key::Pot(OWN)) {
            Pot {
                manager: me.clone(),
                holdings: Vec::from_array(&e, [0; ASSETS as usize]),
                put_in: 0,
                best: 0,
                units: 0,
                mode: Mode::Auto,
                floor: 0,
                rate: 0,
                matched: None,
                approved: None,
                leaving: false,
                season: 0,
            }
        } else {
            load(&e, pot)
        };
        if p.leaving {
            fail(&e, Error::BadInput);
        }
        let v = value(&e, &r, &p);
        check_amount(&e, &r, v, amount);
        if pot != OWN {
            r.back(&me, &p.manager, &amount, &own_money(&e, &r, &p.manager));
        }
        add(&mut p, v, amount);
        p.matched = None;
        save(&e, pot, &p);
        Assigned { pot, amount }.publish(&e);
    }

    pub fn follow(e: Env, manager: Address, amount: i128, mode: Mode, floor: i128) -> u32 {
        let me = owner(&e);
        let r = open(&e);
        let following = Key::Following(manager.clone());
        if e.storage().persistent().has(&following) {
            fail(&e, Error::AlreadyDone);
        }
        if ![0, 1_000, 1_500, 2_500].contains(&floor) {
            fail(&e, Error::BadInput);
        }
        check_amount(&e, &r, 0, amount);
        let rate = r.back(&me, &manager, &amount, &own_money(&e, &r, &manager));
        let (gameweek, week) = season(&e, &r);
        let id: u32 = inst(&e, &Key::NextPot);
        let mut p = Pot {
            manager: manager.clone(),
            holdings: Vec::from_array(&e, [0; ASSETS as usize]),
            put_in: 0,
            best: 0,
            units: 0,
            mode,
            floor,
            rate,
            matched: None,
            // Following a squad approves the one that's playing.
            approved: Some(gameweek),
            leaving: false,
            season: week.season,
        };
        add(&mut p, 0, amount);
        save(&e, id, &p);
        e.storage().persistent().set(&following, &id);
        e.storage().instance().set(&Key::NextPot, &(id + 1));
        Followed {
            manager,
            pot: id,
            amount,
            rate,
        }
        .publish(&e);
        id
    }

    pub fn top_up(e: Env, pot: u32, amount: i128) {
        if pot == OWN {
            fail(&e, Error::BadInput);
        }
        Self::assign(e, pot, amount)
    }

    /// Sells part of the owner's squad: `share` basis points of every asset, so the split stays as
    /// it was locked. The slice becomes a pot of its own that the next window sells into cash.
    pub fn sell_some(e: Env, share: i128) -> u32 {
        let me = owner(&e);
        // Like selling everything, this stays open while trading is paused: it only marks a sale.
        let r = registry(&e);
        if share <= 0 || share >= BPS {
            fail(&e, Error::BadInput);
        }
        let mut p = load(&e, OWN);
        if p.leaving {
            fail(&e, Error::BadInput);
        }
        let mut slice = Vec::new(&e);
        for (i, h) in p.holdings.iter().enumerate() {
            let part = h * share / BPS;
            slice.push_back(part);
            p.holdings.set(i as u32, h - part);
        }
        let cut = |x: &mut i128| {
            let part = *x * share / BPS;
            *x -= part;
            part
        };
        let (put_in, best, units) = (cut(&mut p.put_in), cut(&mut p.best), cut(&mut p.units));
        // A real-money manager with followers keeps the stake those followers rely on.
        let own_min = r.setting(&Setting::OwnMoney);
        if own_min > 0 {
            let behind = r.player(&me).behind;
            let left = value(&e, &r, &p);
            if behind > 0 && (left < own_min || left * BPS < (left + behind) * r.setting(&Setting::OwnShare)) {
                fail(&e, Error::ManagerFull);
            }
        }
        let id = SLICE;
        if e.storage().persistent().has(&Key::Pot(id)) {
            fail(&e, Error::AlreadyDone);
        }
        save(
            &e,
            id,
            &Pot {
                manager: me,
                holdings: slice,
                put_in,
                best,
                units,
                mode: Mode::Auto,
                floor: 0,
                rate: 0,
                matched: p.matched,
                approved: None,
                leaving: true,
                season: p.season,
            },
        );
        save(&e, OWN, &p);
        SellingSome { pot: id, share }.publish(&e);
        id
    }

    /// Asks for a pot to be sold at the next window. Pot 0 sells the owner's own squad.
    pub fn leave(e: Env, pot: u32) {
        owner(&e);
        let mut p = load(&e, pot);
        p.leaving = true;
        save(&e, pot, &p);
    }

    pub fn set_mode(e: Env, pot: u32, mode: Mode) {
        owner(&e);
        let mut p = load(&e, pot);
        p.mode = mode;
        save(&e, pot, &p);
    }
    pub fn set_floor(e: Env, pot: u32, floor: i128) {
        owner(&e);
        if ![0, 1_000, 1_500, 2_500].contains(&floor) {
            fail(&e, Error::BadInput);
        }
        let mut p = load(&e, pot);
        p.floor = floor;
        save(&e, pot, &p);
    }
    pub fn approve_gameweek(e: Env, pot: u32, gameweek: u32) {
        owner(&e);
        let mut p = load(&e, pot);
        p.approved = Some(gameweek);
        save(&e, pot, &p);
        Approved { pot, gameweek }.publish(&e);
    }
    /// Where USDY isn't offered, its share goes into TESOURO.
    pub fn set_no_usdy(e: Env, on: bool) {
        owner(&e);
        e.storage().instance().set(&Key::NoUsdy, &on);
    }

    pub fn withdraw(e: Env, to: Address, amount: i128) {
        owner(&e);
        let r = registry(&e);
        if amount <= 0 || amount > free_cash(&e, &r) {
            fail(&e, Error::BadInput);
        }
        let token = r.assets().get_unchecked(USDC).token;
        TokenClient::new(&e, &token).transfer(&e.current_contract_address(), &to, &amount);
        Withdrawn { to, token, amount }.publish(&e);
    }
    /// Takes a pot's assets as they are, without selling them.
    pub fn withdraw_assets(e: Env, pot: u32, to: Address) {
        owner(&e);
        let r = registry(&e);
        let mut p = load(&e, pot);
        settle(&e, &r, pot, &mut p);
        let me = e.current_contract_address();
        for (i, a) in r.assets().iter().enumerate() {
            let amount = p.holdings.get_unchecked(i as u32);
            if amount > 0 {
                TokenClient::new(&e, &a.token).transfer(&me, &to, &amount);
                Withdrawn {
                    to: to.clone(),
                    token: a.token,
                    amount,
                }
                .publish(&e);
            }
        }
        remove(&e, &r, pot, &p, 0);
    }
    /// Takes any token that isn't in a pot, such as one sent here by mistake.
    pub fn withdraw_token(e: Env, token: Address, to: Address, amount: i128) {
        owner(&e);
        let mut free = TokenClient::new(&e, &token).balance(&e.current_contract_address());
        for (i, a) in registry(&e).assets().iter().enumerate() {
            if a.token == token {
                free -= held(&e, i as u32);
            }
        }
        if amount <= 0 || amount > free {
            fail(&e, Error::BadInput);
        }
        TokenClient::new(&e, &token).transfer(&e.current_contract_address(), &to, &amount);
        Withdrawn { to, token, amount }.publish(&e);
    }

    /// Moves this vault to a newer published version. Nobody else can.
    pub fn use_version(e: Env, tag: String) {
        owner(&e);
        let r = registry(&e);
        if r.version(&tag).is_none() {
            fail(&e, Error::NotFound);
        }
        // Only forward: an older version could undo what a newer one fixed.
        let (now, to) = (e.storage().instance().get(&Key::Version).unwrap_or(1u32), number(&tag));
        if to <= now {
            fail(&e, Error::BadInput);
        }
        e.storage().instance().set(&Key::Version, &to);
        e.storage()
            .instance()
            .set(&Key::Kickoff, &r.address(&Role::Kickoff));
        let executable = ContractExecutable::ExternalRef(ContractExecutableRef {
            owner: r.address.clone(),
            tag,
        });
        e.deployer().update_current_contract(executable);
    }

    // Anyone.

    /// Pays the manager's cut once the season it was earned in has ended.
    pub fn settle_fee(e: Env, pot: u32) {
        let r = registry(&e);
        let mut p = load(&e, pot);
        let (_, week) = season(&e, &r);
        // In the break the season just played has ended.
        let ended = if week.playing {
            week.season
        } else {
            week.season + 1
        };
        if p.season >= ended {
            fail(&e, Error::TooEarly);
        }
        // At the closing prices of the season that ended, so nobody picks the moment the cut is taken.
        // An asset that couldn't be priced then counts at today's price, and so does everything
        // if the closing snapshot is missing.
        let clock = r.clock();
        let close = clock.first(ended - 1) + clock.count(ended - 1);
        let prices = PricesClient::new(&e, &r.address(&Role::Prices));
        let today = prices.guard_prices().prices;
        let at = prices.price_at(&close).map(|set| {
            let mut at = Vec::new(&e);
            for i in 0..set.prices.len() {
                at.push_back(if set.ok & (1 << i) != 0 { set.prices.get_unchecked(i) } else { today.get_unchecked(i) });
            }
            at
        });
        settle_at(&e, &r, pot, &mut p, at);
        p.season = ended;
        save(&e, pot, &p);
    }

    pub fn owner(e: Env) -> Address {
        inst(&e, &Key::Owner)
    }
    pub fn cash(e: Env) -> i128 {
        free_cash(&e, &registry(&e))
    }
    pub fn pot(e: Env, id: u32) -> Option<Pot> {
        e.storage().persistent().get(&Key::Pot(id))
    }
    pub fn pots(e: Env) -> Vec<u32> {
        let mut out = Vec::new(&e);
        for id in ids(&e).filter(|id| e.storage().persistent().has(&Key::Pot(*id))) {
            out.push_back(id);
        }
        out
    }
    pub fn value(e: Env, pot: u32) -> i128 {
        Self::pot(e.clone(), pot).map_or(0, |p| value(&e, &registry(&e), &p))
    }
    /// A pot's record, like a fund's. Adding or removing money doesn't move it.
    pub fn unit_price(e: Env, pot: u32) -> i128 {
        let p = load(&e, pot);
        if p.units == 0 {
            UNIT
        } else {
            value(&e, &registry(&e), &p) * UNIT / p.units
        }
    }

    // The kickoff.

    pub fn pot_view(e: Env, pot: u32) -> PotView {
        let r = registry(&e);
        let p = load(&e, pot);
        let gameweek = season(&e, &r).0;
        let mut exit =
            p.leaving || (p.floor > 0 && value(&e, &r, &p) * BPS <= p.put_in * (BPS - p.floor));
        if pot != OWN && !exit && r.setting(&Setting::OwnMoney) > 0 {
            // A Championship or Premier Division manager who took everything out closes their followers' pots.
            let league = LeagueClient::new(&e, &r.address(&Role::League));
            let real = league.division(&p.manager).is_some_and(|d| d < DIVISION_2);
            exit = real && own_money(&e, &r, &p.manager) == 0;
        }
        PotView {
            manager: p.manager,
            holdings: p.holdings,
            matched: p.matched,
            approved: p.mode == Mode::Auto || p.approved == Some(gameweek),
            exit,
            no_usdy: e.storage().instance().get(&Key::NoUsdy).unwrap_or(false),
        }
    }

    /// Brings the owner's squad to the season's starting stake, using this vault's cash.
    pub fn level(e: Env, stake: i128) {
        only_kickoff(&e);
        let r = registry(&e);
        let mut p = load(&e, OWN);
        let v = value(&e, &r, &p);
        if v < stake {
            let more = (stake - v).min(free_cash(&e, &r));
            if more > 0 {
                add(&mut p, v, more);
            }
        } else {
            let less = (v - stake).min(p.holdings.get_unchecked(USDC));
            if less > 0 {
                take(&mut p, v, less);
            }
        }
        save(&e, OWN, &p);
    }

    /// First half of a trade: hands over what's being sold, and the dollars to spend.
    pub fn trade(e: Env, pot: u32, sells: Vec<i128>) {
        only_kickoff(&e);
        let r = open(&e);
        let mut p = load(&e, pot);
        let (me, kickoff) = (
            e.current_contract_address(),
            inst::<Address>(&e, &Key::Kickoff),
        );
        e.storage().temporary().set(&Key::Trading(pot), &p.holdings);
        for (i, a) in r.assets().iter().enumerate() {
            let i = i as u32;
            let h = p.holdings.get_unchecked(i);
            let out = sells.get_unchecked(i);
            if out < 0 || out > h {
                fail(&e, Error::BadInput);
            }
            if out > 0 {
                TokenClient::new(&e, &a.token).transfer(&me, &kickoff, &out);
                p.holdings.set(i, h - out);
            }
        }
        save(&e, pot, &p);
    }

    /// Second half: checks what came back. If the pot lost more than the guard allows, the whole
    /// transaction fails and nothing has moved.
    pub fn receive(e: Env, pot: u32, buys: Vec<i128>) -> Result<(), Error> {
        only_kickoff(&e);
        let r = registry(&e);
        let key = Key::Trading(pot);
        let before: Vec<i128> = e.storage().temporary().get(&key).ok_or(Error::BadInput)?;
        e.storage().temporary().remove(&key);
        let mut p = load(&e, pot);
        let me = e.current_contract_address();
        let assets = r.assets();
        for (i, b) in buys.iter().enumerate() {
            let i = i as u32;
            if b < 0 {
                return Err(Error::BadInput);
            }
            p.holdings.set(i, p.holdings.get_unchecked(i) + b);
        }
        save(&e, pot, &p);
        // What the pots say they hold has to be here.
        for (i, a) in assets.iter().enumerate() {
            if buys.get_unchecked(i as u32) > 0
                && TokenClient::new(&e, &a.token).balance(&me) < held(&e, i as u32)
            {
                return Err(Error::BadInput);
            }
        }
        let prices = PricesClient::new(&e, &r.address(&Role::Prices))
            .guard_prices()
            .prices;
        let (was, is) = (
            worth(&assets, &prices, &before),
            worth(&assets, &prices, &p.holdings),
        );
        let bitcoin = ASSETS - 1;
        let moved = before.get_unchecked(bitcoin) != p.holdings.get_unchecked(bitcoin);
        let guard = r.setting(if moved {
            &Setting::LossGuardBitcoin
        } else {
            &Setting::LossGuard
        });
        if is * BPS < was * (BPS - guard) {
            return Err(Error::LossGuard);
        }
        Traded {
            pot,
            before: was,
            after: is,
        }
        .publish(&e);
        Ok(())
    }

    /// Records that a pot now matches its manager's squad.
    pub fn mark(e: Env, pot: u32, gameweek: u32) {
        only_kickoff(&e);
        let mut p = load(&e, pot);
        p.matched = Some(gameweek);
        save(&e, pot, &p);
    }

    /// Finishes a sold pot: settles the cut and turns what's left into cash.
    pub fn close(e: Env, pot: u32) {
        only_kickoff(&e);
        let r = registry(&e);
        let mut p = load(&e, pot);
        settle(&e, &r, pot, &mut p);
        let cash = p.holdings.get_unchecked(USDC);
        p.holdings.set(USDC, 0);
        if p.holdings.iter().all(|h| h == 0) {
            remove(&e, &r, pot, &p, cash);
        } else {
            // A frozen asset can't be sold. It stays visible until it can.
            p.leaving = true;
            save(&e, pot, &p);
        }
    }
}
