#![no_std]
//! Lets a new player in with one approval instead of four. It holds nothing and can do nothing the
//! player couldn't do alone: every call below still asks for the player's own signature.
use soroban_sdk::{contract, contractclient, contractimpl, contracttype, Address, Env, String};
use types::Squad;

#[contractclient(name = "RegistryDoor")]
pub trait Registry {
    fn register_player(e: Env, player: Address, name: String, club: u32);
    fn open_vault(e: Env, owner: Address) -> Address;
    fn vault_of(e: Env, owner: Address) -> Option<Address>;
}
#[contractclient(name = "MarketDoor")]
pub trait Market {
    fn claim_test_funds(e: Env, player: Address) -> i128;
}
#[contractclient(name = "LeagueDoor")]
pub trait League {
    fn join(e: Env, player: Address);
}
#[contractclient(name = "SquadsDoor")]
pub trait Squads {
    fn first(e: Env, player: Address, squad: Squad);
}
#[contractclient(name = "VaultDoor")]
pub trait Vault {
    fn assign(e: Env, pot: u32, amount: i128);
}

#[contracttype]
#[derive(Clone)]
pub struct Rooms {
    pub registry: Address,
    pub market: Address,
    pub league: Address,
    pub squads: Address,
}
#[contracttype]
enum Key {
    Rooms,
}

#[contract]
pub struct DoorContract;

fn rooms(e: &Env) -> Rooms {
    e.storage().instance().get(&Key::Rooms).unwrap()
}

#[contractimpl]
impl DoorContract {
    pub fn __constructor(e: Env, rooms: Rooms) {
        e.storage().instance().set(&Key::Rooms, &rooms);
    }

    /// Takes a name, opens a vault, puts the test funds in it and joins Division 4.
    pub fn enter(e: Env, player: Address, name: String, club: u32) -> Address {
        player.require_auth();
        let r = rooms(&e);
        let registry = RegistryDoor::new(&e, &r.registry);
        registry.register_player(&player, &name, &club);
        let vault = registry.open_vault(&player);
        MarketDoor::new(&e, &r.market).claim_test_funds(&player);
        LeagueDoor::new(&e, &r.league).join(&player);
        vault
    }

    /// Sets the first squad and puts money behind it.
    pub fn first_squad(e: Env, player: Address, squad: Squad, amount: i128) {
        player.require_auth();
        let r = rooms(&e);
        SquadsDoor::new(&e, &r.squads).first(&player, &squad);
        let vault = RegistryDoor::new(&e, &r.registry)
            .vault_of(&player)
            .unwrap();
        VaultDoor::new(&e, &vault).assign(&0, &amount);
    }
}
