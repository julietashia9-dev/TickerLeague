#![no_std]
//! The market for the Championship and Premier Division: real assets, through Aquarius's router.
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contractevent, contractimpl, contracttype, panic_with_error, vec,
    Address, BytesN, Env, IntoVal, Symbol, Vec,
};
use types::*;

/// One trade may use this much of the pool's side it pays into: 0.5%.
const POOL_SHARE: i128 = 200;

/// One pool on the way from an asset to USDC.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Hop {
    pub pool: Address,
    pub index: BytesN<32>,
    /// The pool's tokens in its own order.
    pub tokens: Vec<Address>,
}

#[contracttype]
enum Key {
    Registry,
    Router,
    /// Pools from an asset to USDC, in order. SolvBTC goes through XLM.
    Route(Address),
}

type Step = (Vec<Address>, BytesN<32>, Address);

#[contractclient(name = "RouterClient")]
pub trait Router {
    fn swap_chained(
        e: Env,
        user: Address,
        swaps_chain: Vec<Step>,
        token_in: Address,
        in_amount: u128,
        out_min: u128,
    ) -> u128;
}
#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn estimate_swap(e: Env, in_idx: u32, out_idx: u32, in_amount: u128) -> u128;
    fn get_reserves(e: Env) -> Vec<u128>;
}

#[contractevent]
pub struct Swapped {
    pub token_in: Address,
    pub token_out: Address,
    pub amount_in: i128,
    pub amount_out: i128,
}

#[contract]
pub struct MarketContract;

struct Leg {
    hop: Hop,
    from: u32,
    to: u32,
}

fn registry(e: &Env) -> RegistryClient<'_> {
    RegistryClient::new(e, &e.storage().instance().get(&Key::Registry).unwrap())
}

fn other(hop: &Hop, token: &Address) -> (u32, u32) {
    let from = hop.tokens.first_index_of(token).unwrap();
    (from, 1 - from)
}

/// The pools to use, in order. One side of every trade is USDC.
fn legs(e: &Env, token_in: &Address, token_out: &Address) -> Vec<(Hop, u32, u32)> {
    let s = e.storage().instance();
    let route = |t: &Address| s.get::<_, Vec<Hop>>(&Key::Route(t.clone()));
    let mut out = Vec::new(e);
    let mut token = token_in.clone();
    let mut push = |hop: Hop| {
        let (from, to) = other(&hop, &token);
        token = hop.tokens.get_unchecked(to);
        out.push_back((hop, from, to));
    };
    if let Some(hops) = route(token_in) {
        hops.iter().for_each(&mut push);
    } else if let Some(hops) = route(token_out) {
        hops.iter().rev().for_each(&mut push);
    }
    if token != *token_out {
        panic_with_error!(e, Error::NotFound);
    }
    out
}

fn each(e: &Env, a: &Address, b: &Address) -> impl Iterator<Item = Leg> {
    legs(e, a, b)
        .into_iter()
        .map(|(hop, from, to)| Leg { hop, from, to })
}

#[contractimpl]
impl MarketContract {
    pub fn __constructor(
        e: Env,
        registry: Address,
        router: Address,
        routes: Vec<(Address, Vec<Hop>)>,
    ) {
        let s = e.storage().instance();
        s.set(&Key::Registry, &registry);
        s.set(&Key::Router, &router);
        for (token, hops) in routes {
            s.set(&Key::Route(token), &hops);
        }
    }

    pub fn quote(e: Env, token_in: Address, token_out: Address, amount_in: i128) -> i128 {
        each(&e, &token_in, &token_out).fold(amount_in, |amount, l| {
            PoolClient::new(&e, &l.hop.pool).estimate_swap(&l.from, &l.to, &(amount as u128))
                as i128
        })
    }

    /// The largest trade allowed now: 0.5% of the side being paid into, in the smallest pool on the way.
    pub fn room(e: Env, token_in: Address, token_out: Address) -> i128 {
        let mut least = i128::MAX;
        // What one unit of `token_in` has become by this pool, as a ratio of reserves.
        let (mut top, mut bottom) = (1i128, 1i128);
        for l in each(&e, &token_in, &token_out) {
            let r = PoolClient::new(&e, &l.hop.pool).get_reserves();
            let (paid, got) = (
                r.get_unchecked(l.from) as i128,
                r.get_unchecked(l.to) as i128,
            );
            least = least.min(paid / POOL_SHARE * bottom / top);
            (top, bottom) = (got.max(1), paid.max(1));
        }
        least
    }

    /// The kickoff sends `amount_in` here first, then calls this.
    pub fn swap(
        e: Env,
        token_in: Address,
        token_out: Address,
        amount_in: i128,
        min_out: i128,
    ) -> i128 {
        let kickoff = registry(&e).address(&Role::Kickoff);
        kickoff.require_auth();
        let me = e.current_contract_address();
        let router: Address = e.storage().instance().get(&Key::Router).unwrap();
        let mut chain = Vec::new(&e);
        for l in each(&e, &token_in, &token_out) {
            chain.push_back((
                l.hop.tokens.clone(),
                l.hop.index,
                l.hop.tokens.get_unchecked(l.to),
            ));
        }
        e.authorize_as_current_contract(vec![
            &e,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: token_in.clone(),
                    fn_name: Symbol::new(&e, "transfer"),
                    args: (me.clone(), router.clone(), amount_in).into_val(&e),
                },
                sub_invocations: Vec::new(&e),
            }),
        ]);
        let out = RouterClient::new(&e, &router).swap_chained(
            &me,
            &chain,
            &token_in,
            &(amount_in as u128),
            &(min_out as u128),
        ) as i128;
        soroban_sdk::token::TokenClient::new(&e, &token_out).transfer(&me, &kickoff, &out);
        Swapped {
            token_in,
            token_out,
            amount_in,
            amount_out: out,
        }
        .publish(&e);
        out
    }
}
