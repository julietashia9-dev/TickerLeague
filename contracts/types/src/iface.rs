//! What contracts ask of each other.
use crate::{Chip, Clock, Error, Squad};
use soroban_sdk::{contractclient, contracttype, Address, BytesN, Env, String, Symbol, Vec};

/// The contract or account that fills each role, looked up in the registry.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Role {
    League = 1,
    Squads = 2,
    Prices = 3,
    Kickoff = 4,
    Market = 5,
    /// The service account that copies prices to the test network.
    Mirror = 6,
}

/// Numbers fixed per network. Money is in USDC units, shares in basis points, time in seconds.
/// Zero means no limit.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Setting {
    /// Smallest amount to play for or follow with.
    MinAmount = 1,
    /// What every squad starts a season with. Zero where players bring their own money.
    SeasonStake = 2,
    /// A manager's own money before followers are accepted.
    OwnMoney = 3,
    /// The least a manager's own money may be of all money behind the squad.
    OwnShare = 4,
    RatePremier = 5,
    RateChampionship = 6,
    RateDivision2 = 7,
    BehindPremier = 8,
    BehindChampionship = 9,
    BehindDivision2 = 10,
    AccountLimit = 11,
    LossGuard = 12,
    LossGuardBitcoin = 13,
    /// Seconds between entry windows. Zero keeps trading open all week.
    WindowEvery = 14,
    WindowLength = 15,
    /// How long a sealed squad may stay unopened before last gameweek's plays instead.
    RevealWait = 16,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Asset {
    pub code: String,
    pub token: Address,
    pub decimals: u32,
    /// Set by the guardian when the issuer has frozen the token.
    pub frozen: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Player {
    pub name: String,
    pub club: u32,
    pub vault: Option<Address>,
    pub accepting: bool,
    /// Followers' money behind this player's squad.
    pub behind: i128,
}

/// Prices in USD with 14 decimals. `ok` has a bit for every asset that can be traded and scored.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceSet {
    pub prices: Vec<i128>,
    pub ok: u32,
}

/// A squad that played a gameweek.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Played {
    pub gameweek: u32,
    pub squad: Squad,
    /// Transfers made for it.
    pub transfers: u32,
    /// Transfers beyond the free ones.
    pub extra: u32,
}

impl Played {
    /// The chip only counts in the gameweek it was played.
    pub fn chip_in(&self, gameweek: u32) -> Chip {
        if self.gameweek == gameweek {
            self.squad.chip
        } else {
            Chip::None
        }
    }
}

#[contractclient(name = "RegistryClient")]
pub trait Registry {
    fn clock(e: Env) -> Clock;
    fn address(e: Env, role: Role) -> Address;
    fn settings(e: Env, keys: Vec<Setting>) -> Vec<i128>;
    fn assets(e: Env) -> Vec<Asset>;
    fn player(e: Env, player: Address) -> Player;
    fn vault_of(e: Env, owner: Address) -> Option<Address>;
    fn paused(e: Env) -> bool;
    fn back(
        e: Env,
        owner: Address,
        manager: Address,
        change: i128,
        own: i128,
    ) -> Result<i128, Error>;
    fn rate(e: Env, manager: Address) -> i128;
    fn version(e: Env, tag: String) -> Option<BytesN<32>>;
    fn setting(e: Env, key: Setting) -> i128;
}

#[contractclient(name = "PricesClient")]
pub trait Prices {
    fn guard_prices(e: Env) -> PriceSet;
    fn last_prices(e: Env) -> Vec<i128>;
    fn price_at(e: Env, gameweek: u32) -> Option<PriceSet>;
}

#[contractclient(name = "SquadsClient")]
pub trait Squads {
    fn squad_at(e: Env, player: Address, gameweek: u32) -> Result<Played, Error>;
    fn squads_at(e: Env, players: Vec<Address>, gameweek: u32) -> Vec<Option<Played>>;
}

#[contractclient(name = "LeagueClient")]
pub trait League {
    /// The division a player is in, or None if they never joined.
    fn division(e: Env, player: Address) -> Option<u32>;
    fn is_house(e: Env, player: Address) -> bool;
}

#[contractclient(name = "MarketClient")]
pub trait Market {
    fn swap(
        e: Env,
        token_in: Address,
        token_out: Address,
        amount_in: i128,
        min_out: i128,
    ) -> Result<i128, Error>;
    fn room(e: Env, token_in: Address, token_out: Address) -> i128;
    fn quote(e: Env, token_in: Address, token_out: Address, amount_in: i128) -> i128;
}

/// What the kickoff needs to know about a pot.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PotView {
    pub manager: Address,
    /// Amount of each asset, in roster order.
    pub holdings: Vec<i128>,
    /// The gameweek this pot last matched its manager's squad.
    pub matched: Option<u32>,
    /// False while the owner hasn't approved this gameweek's squad.
    pub approved: bool,
    /// True when the pot has to be sold: leaving, or down to its floor.
    pub exit: bool,
    /// True where USDY isn't offered: its share goes into TESOURO.
    pub no_usdy: bool,
}

#[contractclient(name = "VaultClient")]
pub trait Vault {
    fn pot_view(e: Env, pot: u32) -> PotView;
    fn level(e: Env, stake: i128);
    fn trade(e: Env, pot: u32, sells: Vec<i128>);
    fn receive(e: Env, pot: u32, buys: Vec<i128>) -> Result<(), Error>;
    fn mark(e: Env, pot: u32, gameweek: u32);
    fn close(e: Env, pot: u32);
    fn value(e: Env, pot: u32) -> i128;
}

pub fn symbol(e: &Env, s: &str) -> Symbol {
    Symbol::new(e, s)
}

/// Value of an amount in USDC units (7 decimals), rounded down.
pub fn value_of(amount: i128, price: i128, decimals: u32) -> i128 {
    amount * price / 10i128.pow(decimals + 7)
}

/// Amount worth a value in USDC units, rounded down.
pub fn amount_for(value: i128, price: i128, decimals: u32) -> i128 {
    value * 10i128.pow(decimals + 7) / price
}

/// Keep an entry alive for about four months once it has less than two left.
pub const TTL_LOW: u32 = 60 * 17_280;
pub const TTL_HIGH: u32 = 120 * 17_280;
