#![no_std]
//! Prices for scoring and for the trade guard. On the main network they come from RedStone with a
//! second check. On the test network a service copies the same eight prices over.
use soroban_sdk::{
    contract, contractclient, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Env, String, Symbol, Vec, U256,
};
use types::*;

const MIRROR_FRESH: u64 = 600;
const REFLECTOR_FRESH: u64 = 900;
const REDSTONE_FRESH: u64 = 90_000;
/// How long a gameweek waits for two sources to agree before it's scored on one.
const DISPUTE_WAIT: u64 = 1_800;

#[contracttype]
enum Key {
    Admin,
    Registry,
    Wait,
    Mirror,
    Source(u32),
    NextSource(u32),
    Last,
    /// Prices already read in this ledger, and which ledger that was. The key stays the same from
    /// ledger to ledger, because a transaction names the entries it touches before it runs.
    Now,
    Snapshot(u32),
}

/// The second price an asset is checked against.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Check {
    /// Reflector contract and symbol, within 1%.
    Reflector(Address, Symbol),
    /// Aquarius pool, position of the asset in it and of the dollar, within 2%.
    Pool(Address, u32, u32),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Source {
    pub redstone: Address,
    pub feed: String,
    pub check: Check,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Snapshot {
    pub set: PriceSet,
    pub one_source: bool,
    pub ledger: u32,
}

/// The main network's prices as copied, with the ledger they came from.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mirror {
    pub prices: Vec<i128>,
    pub checks: Vec<i128>,
    pub ledger: u32,
    pub time: u64,
}

#[contracttype]
pub struct RedstoneData {
    pub package_timestamp: u64,
    pub price: U256,
    pub write_timestamp: u64,
}
#[contractclient(name = "RedstoneClient")]
pub trait Redstone {
    fn read_price_data(e: Env, feed_ids: Vec<String>) -> Vec<RedstoneData>;
}
#[contracttype]
pub enum ReflectorAsset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
pub struct ReflectorData {
    pub price: i128,
    pub timestamp: u64,
}
#[contractclient(name = "ReflectorClient")]
pub trait Reflector {
    fn lastprice(e: Env, asset: ReflectorAsset) -> Option<ReflectorData>;
}
#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn estimate_swap(e: Env, in_idx: u32, out_idx: u32, in_amount: u128) -> u128;
}

#[contractevent]
pub struct SnapshotTaken {
    #[topic]
    pub gameweek: u32,
    pub set: PriceSet,
    pub one_source: bool,
}
#[contractevent]
pub struct PriceDisputed {
    #[topic]
    pub asset: u32,
    pub price: i128,
    pub check: i128,
}
#[contractevent]
pub struct SourceProposed {
    #[topic]
    pub asset: u32,
    pub source: Source,
    pub from: u64,
}

#[contract]
pub struct PricesContract;

/// One asset's reading. Zero means missing or too old.
struct Reading {
    price: i128,
    agreed: bool,
}

fn registry(e: &Env) -> RegistryClient<'_> {
    RegistryClient::new(e, &e.storage().instance().get(&Key::Registry).unwrap())
}

fn close_to(a: i128, b: i128, bps: i128) -> bool {
    b > 0 && (a - b).abs() * BPS <= a * bps
}

fn read_source(e: &Env, asset: &Asset, s: Source, now: u64) -> Reading {
    let none = Reading {
        price: 0,
        agreed: false,
    };
    let feed = Vec::from_array(e, [s.feed]);
    let Ok(Ok(data)) = RedstoneClient::new(e, &s.redstone).try_read_price_data(&feed) else {
        return none;
    };
    let Some(d) = data.first() else { return none };
    if d.write_timestamp / 1000 + REDSTONE_FRESH < now {
        return none;
    }
    // RedStone has 8 decimals.
    let price = d.price.to_u128().map_or(0, |p| p as i128 * 1_000_000);
    if price == 0 {
        return none;
    }
    let (check, bps) = match s.check {
        Check::Reflector(at, symbol) => {
            let got = ReflectorClient::new(e, &at).try_lastprice(&ReflectorAsset::Other(symbol));
            let fresh = got
                .ok()
                .and_then(Result::ok)
                .flatten()
                .filter(|p| p.timestamp + REFLECTOR_FRESH >= now);
            (fresh.map_or(0, |p| p.price), 100)
        }
        Check::Pool(at, i, dollar) => {
            // What $10 worth of the asset fetches in the pool.
            let amount = amount_for(100_000_000, price, asset.decimals);
            let out = PoolClient::new(e, &at).try_estimate_swap(&i, &dollar, &(amount as u128));
            let got = out.ok().and_then(Result::ok).unwrap_or(0) as i128;
            (got * price / 100_000_000, 200)
        }
    };
    Reading {
        price,
        agreed: close_to(price, check, bps),
    }
}

/// Every asset's price now. `since` is the oldest time a copied price may have.
fn read(e: &Env, since: u64) -> Vec<(i128, bool)> {
    let now = e.ledger().timestamp();
    let assets = registry(e).assets();
    let mut out = Vec::new(e);
    let s = e.storage().instance();
    let mirror: Option<Mirror> = s.get(&Key::Mirror);
    for (i, a) in assets.iter().enumerate() {
        let i = i as u32;
        let r = match s.get::<_, Source>(&Key::Source(i)) {
            Some(source) => read_source(e, &a, source, now),
            None => match &mirror {
                Some(m) if m.time >= since && m.time + MIRROR_FRESH >= now => {
                    let (price, check) = (m.prices.get_unchecked(i), m.checks.get_unchecked(i));
                    let pool = matches!(i, 1 | 2 | 3 | 5);
                    Reading {
                        price,
                        agreed: price > 0 && close_to(price, check, if pool { 200 } else { 100 }),
                    }
                }
                _ => Reading {
                    price: 0,
                    agreed: false,
                },
            },
        };
        out.push_back((r.price, r.agreed));
    }
    out
}

fn frozen(e: &Env) -> u32 {
    registry(e)
        .assets()
        .iter()
        .enumerate()
        .fold(0, |m, (i, a)| if a.frozen { m | 1 << i } else { m })
}

#[contractimpl]
impl PricesContract {
    /// `wait` is how long a new source waits in public. `sources` is empty on the test network.
    pub fn __constructor(
        e: Env,
        admin: Address,
        registry: Address,
        wait: u64,
        sources: Vec<Source>,
    ) {
        let s = e.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Registry, &registry);
        s.set(&Key::Wait, &wait);
        for (i, source) in sources.iter().enumerate() {
            s.set(&Key::Source(i as u32), &source);
        }
    }

    /// Current prices. An asset whose price is old, disputed or frozen has its bit in `ok` off
    /// and its last known price.
    pub fn guard_prices(e: Env) -> PriceSet {
        let ledger = e.ledger().sequence();
        let set = match e.storage().temporary().get::<_, (u32, PriceSet)>(&Key::Now) {
            Some((at, set)) if at == ledger => set,
            _ => Self::fresh_prices(&e),
        };
        // Written even when nothing is new, so the entries a transaction names in advance are the
        // same whether or not somebody else read the prices first in this ledger.
        e.storage()
            .temporary()
            .set(&Key::Now, &(ledger, set.clone()));
        e.storage().instance().set(&Key::Last, &set.prices);
        set
    }

    fn fresh_prices(e: &Env) -> PriceSet {
        let last = Self::last_prices(e.clone());
        let frozen = frozen(e);
        let mut set = PriceSet {
            prices: Vec::new(e),
            ok: 0,
        };
        for (i, (price, agreed)) in read(e, 0).iter().enumerate() {
            let i = i as u32;
            if agreed && frozen & (1 << i) == 0 {
                set.ok |= 1 << i;
            }
            set.prices.push_back(if price > 0 {
                price
            } else {
                last.get(i).unwrap_or(0)
            });
        }
        set
    }

    /// One asset's current price, or an error if it's old or disputed.
    pub fn guard_price(e: Env, asset: u32) -> Result<i128, Error> {
        let (price, agreed) = read(&e, 0).get(asset).ok_or(Error::NotFound)?;
        match (price, agreed) {
            (0, _) => Err(Error::StalePrice),
            (_, false) => Err(Error::PriceDisputed),
            _ => Ok(price),
        }
    }

    /// The last prices seen. Never fails, so leaving never depends on a price source.
    pub fn last_prices(e: Env) -> Vec<i128> {
        let none = || Vec::from_array(&e, [0i128; ASSETS as usize]);
        e.storage().instance().get(&Key::Last).unwrap_or_else(none)
    }

    /// Records every asset's price for a deadline, once. Anyone can call it.
    pub fn snapshot(e: Env, gameweek: u32) -> PriceSet {
        let key = Key::Snapshot(gameweek);
        if e.storage().persistent().has(&key) {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        let clock = registry(&e).clock();
        let (now, deadline) = (e.ledger().timestamp(), clock.deadline(gameweek));
        if now < deadline {
            panic_with_error!(&e, Error::TooEarly);
        }
        let waited = now >= deadline + DISPUTE_WAIT.min(clock.length / 10);
        let frozen = frozen(&e);
        let mut set = PriceSet {
            prices: Vec::new(&e),
            ok: 0,
        };
        let mut one_source = false;
        let last = Self::last_prices(e.clone());
        for (i, (price, agreed)) in read(&e, if waited { 0 } else { deadline })
            .iter()
            .enumerate()
        {
            // A source still down half an hour after the deadline: the last price seen stands in,
            // so the asset plays the week instead of going to the bench for good.
            let price = if price == 0 && waited { last.get(i as u32).unwrap_or(0) } else { price };
            if !agreed {
                if !waited {
                    panic_with_error!(
                        &e,
                        if price == 0 {
                            Error::StalePrice
                        } else {
                            Error::PriceDisputed
                        }
                    );
                }
                one_source = true;
                PriceDisputed {
                    asset: i as u32,
                    price,
                    check: 0,
                }
                .publish(&e);
            }
            if price > 0 && frozen & (1 << i) == 0 {
                set.ok |= 1 << i;
            }
            set.prices.push_back(price);
        }
        let snapshot = Snapshot {
            set: set.clone(),
            one_source,
            ledger: e.ledger().sequence(),
        };
        e.storage().persistent().set(&key, &snapshot);
        e.storage().persistent().extend_ttl(&key, TTL_LOW, TTL_HIGH);
        SnapshotTaken {
            gameweek,
            set: set.clone(),
            one_source,
        }
        .publish(&e);
        set
    }

    pub fn price_at(e: Env, gameweek: u32) -> Option<PriceSet> {
        Self::snapshot_at(e, gameweek).map(|s| s.set)
    }
    pub fn snapshot_at(e: Env, gameweek: u32) -> Option<Snapshot> {
        e.storage().persistent().get(&Key::Snapshot(gameweek))
    }
    pub fn mirror(e: Env) -> Option<Mirror> {
        e.storage().instance().get(&Key::Mirror)
    }

    /// Test network only: copies the main network's prices, with their second checks.
    pub fn push_mirror(e: Env, prices: Vec<i128>, checks: Vec<i128>, ledger: u32) {
        registry(&e).address(&Role::Mirror).require_auth();
        if e.storage().instance().has(&Key::Source(0))
            || prices.len() != ASSETS
            || checks.len() != ASSETS
        {
            panic_with_error!(&e, Error::BadInput);
        }
        let time = e.ledger().timestamp();
        e.storage().instance().set(
            &Key::Mirror,
            &Mirror {
                prices,
                checks,
                ledger,
                time,
            },
        );
        e.storage().instance().extend_ttl(TTL_LOW, TTL_HIGH);
    }

    /// Proposes a price source. It counts once it has waited in public and `use_source` is called.
    pub fn set_source(e: Env, asset: u32, source: Source) {
        let s = e.storage().instance();
        s.get::<_, Address>(&Key::Admin).unwrap().require_auth();
        let from = e.ledger().timestamp() + s.get::<_, u64>(&Key::Wait).unwrap();
        s.set(&Key::NextSource(asset), &(source.clone(), from));
        SourceProposed {
            asset,
            source,
            from,
        }
        .publish(&e);
    }
    pub fn use_source(e: Env, asset: u32) -> Result<(), Error> {
        let s = e.storage().instance();
        let (source, from): (Source, u64) =
            s.get(&Key::NextSource(asset)).ok_or(Error::NotFound)?;
        if e.ledger().timestamp() < from {
            return Err(Error::TooEarly);
        }
        s.remove(&Key::NextSource(asset));
        s.set(&Key::Source(asset), &source);
        Ok(())
    }
}
