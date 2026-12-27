#![no_std]
//! The market for Divisions 4, 3 and 2: test versions of the eight tokens, traded at the guard
//! price and worsened by a curve set to the pool sizes measured on the main network.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error,
    token::{StellarAssetClient, TokenClient},
    Address, Env, Vec,
};
use types::*;

/// One press gives $1,000, once a day.
const TEST_FUNDS: i128 = 10_000_000_000;
const DAY: u64 = 86_400;

#[contracttype]
enum Key {
    Registry,
    Depths,
    Claimed(Address),
}

#[contractevent]
pub struct Swapped {
    pub token_in: Address,
    pub token_out: Address,
    pub amount_in: i128,
    pub amount_out: i128,
}
#[contractevent]
pub struct FundsClaimed {
    #[topic]
    pub player: Address,
    pub amount: i128,
}

#[contract]
pub struct MarketContract;

fn registry(e: &Env) -> RegistryClient<'_> {
    RegistryClient::new(e, &e.storage().instance().get(&Key::Registry).unwrap())
}

fn find(e: &Env, assets: &Vec<Asset>, token: &Address) -> (u32, Asset) {
    for (i, a) in assets.iter().enumerate() {
        if a.token == *token {
            return (i as u32, a);
        }
    }
    panic_with_error!(e, Error::NotFound)
}

#[contractimpl]
impl MarketContract {
    /// `depths` is the dollar side of each asset's pool on the main network, in USDC units.
    pub fn __constructor(e: Env, registry: Address, depths: Vec<i128>) {
        e.storage().instance().set(&Key::Registry, &registry);
        e.storage().instance().set(&Key::Depths, &depths);
    }

    pub fn quote(e: Env, token_in: Address, token_out: Address, amount_in: i128) -> i128 {
        let r = registry(&e);
        let assets = r.assets();
        let (i, a) = find(&e, &assets, &token_in);
        let (o, b) = find(&e, &assets, &token_out);
        let set = PricesClient::new(&e, &r.address(&Role::Prices)).guard_prices();
        if set.ok & (1 << i) == 0 || set.ok & (1 << o) == 0 {
            panic_with_error!(&e, Error::StalePrice);
        }
        let mut value = value_of(amount_in, set.prices.get_unchecked(i), a.decimals);
        let depths: Vec<i128> = e.storage().instance().get(&Key::Depths).unwrap();
        for side in [i, o] {
            if side != USDC {
                let depth = depths.get_unchecked(side);
                value = value * depth / (depth + value);
            }
        }
        amount_for(value, set.prices.get_unchecked(o), b.decimals)
    }

    pub fn room(e: Env, token_in: Address, token_out: Address) -> i128 {
        let r = registry(&e);
        let assets = r.assets();
        let (i, a) = find(&e, &assets, &token_in);
        let (o, _) = find(&e, &assets, &token_out);
        let depths: Vec<i128> = e.storage().instance().get(&Key::Depths).unwrap();
        let depth = if i == USDC {
            depths.get_unchecked(o)
        } else {
            depths.get_unchecked(i)
        };
        let price = PricesClient::new(&e, &r.address(&Role::Prices))
            .last_prices()
            .get_unchecked(i);
        if price == 0 {
            0
        } else {
            amount_for(depth / 200, price, a.decimals)
        }
    }

    /// The kickoff sends `amount_in` here first, then calls this.
    pub fn swap(
        e: Env,
        token_in: Address,
        token_out: Address,
        amount_in: i128,
        min_out: i128,
    ) -> Result<i128, Error> {
        let kickoff = registry(&e).address(&Role::Kickoff);
        kickoff.require_auth();
        let out = Self::quote(e.clone(), token_in.clone(), token_out.clone(), amount_in);
        if out < min_out {
            return Err(Error::LossGuard);
        }
        TokenClient::new(&e, &token_in).burn(&e.current_contract_address(), &amount_in);
        StellarAssetClient::new(&e, &token_out).mint(&kickoff, &out);
        Swapped {
            token_in,
            token_out,
            amount_in,
            amount_out: out,
        }
        .publish(&e);
        Ok(out)
    }

    /// Puts $1,000 of test money into the player's own vault.
    pub fn claim_test_funds(e: Env, player: Address) -> Result<i128, Error> {
        player.require_auth();
        let r = registry(&e);
        let vault = r.vault_of(&player).ok_or(Error::NotFound)?;
        let key = Key::Claimed(player.clone());
        let now = e.ledger().timestamp();
        let last: Option<u64> = e.storage().persistent().get(&key);
        if last.is_some_and(|t| now < t + DAY) {
            return Err(Error::TooEarly);
        }
        e.storage().persistent().set(&key, &now);
        StellarAssetClient::new(&e, &r.assets().get_unchecked(USDC).token)
            .mint(&vault, &TEST_FUNDS);
        FundsClaimed {
            player,
            amount: TEST_FUNDS,
        }
        .publish(&e);
        Ok(TEST_FUNDS)
    }
}
