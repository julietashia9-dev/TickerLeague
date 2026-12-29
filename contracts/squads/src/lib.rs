#![no_std]
//! Seals, reveals, squad rules, transfers and chips.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error, xdr::ToXdr, Address,
    Bytes, BytesN, Env, Vec,
};
use types::*;

/// Gameweeks of history kept to answer "what played then".
const HISTORY: u32 = 8;
const MAX_LOCKED: u32 = 1_024;
/// The longest a sealed squad may wait to be opened. The service opens honest ones within minutes,
/// so a longer wait would only give a player who sealed an unreadable copy time to watch prices.
const MAX_REVEAL: u64 = 3_600;

fn reveal_wait(r: &RegistryClient) -> u64 {
    (r.setting(&Setting::RevealWait) as u64).min(MAX_REVEAL)
}

#[contracttype]
enum Key {
    Registry,
    /// Signs squads carried over from the other network.
    Signer,
    Book(Address),
    Seal(Address, u32),
}

/// A sealed squad: its fingerprint, and a copy that a public clock unlocks at the deadline.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Seal {
    pub fingerprint: BytesN<32>,
    pub locked_copy: Bytes,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Book {
    /// The season the counters below belong to. None until a first squad is opened.
    pub season: Option<u32>,
    pub free: u32,
    pub counted: u32,
    /// One bit per chip already played this season.
    pub chips: u32,
    pub history: Vec<Played>,
}

#[contractevent]
pub struct Sealed {
    #[topic]
    pub player: Address,
    #[topic]
    pub gameweek: u32,
}
#[contractevent]
pub struct Revealed {
    #[topic]
    pub player: Address,
    #[topic]
    pub gameweek: u32,
    pub played: Played,
}
#[contractevent]
pub struct Rejected {
    #[topic]
    pub player: Address,
    #[topic]
    pub gameweek: u32,
    pub rule: Rule,
}
#[contractevent]
pub struct ChipPlayed {
    #[topic]
    pub player: Address,
    #[topic]
    pub gameweek: u32,
    pub chip: Chip,
}

#[contract]
pub struct SquadsContract;

fn registry(e: &Env) -> RegistryClient<'_> {
    RegistryClient::new(e, &e.storage().instance().get(&Key::Registry).unwrap())
}

fn book(e: &Env, player: &Address) -> Book {
    let empty = || Book {
        season: None,
        free: 0,
        counted: 0,
        chips: 0,
        history: Vec::new(e),
    };
    e.storage()
        .persistent()
        .get(&Key::Book(player.clone()))
        .unwrap_or_else(empty)
}

fn save(e: &Env, player: &Address, b: &Book) {
    let key = Key::Book(player.clone());
    e.storage().persistent().set(&key, b);
    e.storage().persistent().extend_ttl(&key, TTL_LOW, TTL_HIGH);
}

fn remember(b: &mut Book, played: Played) {
    if b.history.len() == HISTORY {
        b.history.pop_front();
    }
    b.history.push_back(played);
}

/// The squad that keeps playing: the latest one that wasn't a Free Hit, up to a gameweek.
fn standing(b: &Book, gameweek: u32) -> Option<Played> {
    b.history
        .iter()
        .rev()
        .find(|p| p.gameweek <= gameweek && p.squad.chip != Chip::FreeHit)
}

#[contractimpl]
impl SquadsContract {
    pub fn __constructor(e: Env, registry: Address, signer: BytesN<32>) {
        e.storage().instance().set(&Key::Registry, &registry);
        e.storage().instance().set(&Key::Signer, &signer);
    }

    /// Stores a squad's fingerprint and its time-locked copy. The last one before the deadline counts.
    pub fn seal(
        e: Env,
        player: Address,
        gameweek: u32,
        fingerprint: BytesN<32>,
        locked_copy: Bytes,
    ) {
        player.require_auth();
        let clock = registry(&e).clock();
        let now = e.ledger().timestamp();
        if now >= clock.deadline(gameweek) {
            panic_with_error!(&e, Error::DeadlinePassed);
        }
        if gameweek != clock.next(now) || locked_copy.len() > MAX_LOCKED {
            panic_with_error!(&e, Error::BadInput);
        }
        let key = Key::Seal(player.clone(), gameweek);
        let t = e.storage().temporary();
        t.set(
            &key,
            &Seal {
                fingerprint,
                locked_copy,
            },
        );
        // Kept to the end of the season, then allowed to lapse.
        let ledgers =
            (clock.length * (clock.weeks as u64 + 2) / 5).min(e.storage().max_ttl() as u64) as u32;
        t.extend_ttl(&key, ledgers, ledgers);
        Sealed { player, gameweek }.publish(&e);
    }

    /// Fingerprint of a squad, bound to this contract, the player and the gameweek.
    pub fn fingerprint(
        e: Env,
        player: Address,
        gameweek: u32,
        squad: Squad,
        salt: BytesN<32>,
    ) -> BytesN<32> {
        e.crypto()
            .sha256(&(e.current_contract_address(), player, gameweek, squad, salt).to_xdr(&e))
            .into()
    }

    /// Opens a sealed squad after the deadline. Anyone can call it.
    /// Returns false when the squad broke a rule, so last gameweek's plays again.
    pub fn reveal(e: Env, player: Address, gameweek: u32, squad: Squad, salt: BytesN<32>) -> bool {
        let r = registry(&e);
        let clock = r.clock();
        let now = e.ledger().timestamp();
        let deadline = clock.deadline(gameweek);
        if now < deadline {
            panic_with_error!(&e, Error::TooEarly);
        }
        if now >= deadline + reveal_wait(&r) {
            panic_with_error!(&e, Error::DeadlinePassed);
        }
        let key = Key::Seal(player.clone(), gameweek);
        let seal: Seal = match e.storage().temporary().get(&key) {
            Some(s) => s,
            None => panic_with_error!(&e, Error::NotFound),
        };
        if Self::fingerprint(e.clone(), player.clone(), gameweek, squad.clone(), salt)
            != seal.fingerprint
        {
            panic_with_error!(&e, Error::BadSeal);
        }
        e.storage().temporary().remove(&key);

        let mut b = book(&e, &player);
        let season = clock.week(gameweek).season;
        let first = b.season != Some(season);
        if first {
            b = Book {
                season: Some(season),
                free: 0,
                counted: gameweek,
                chips: 0,
                history: b.history,
            };
        }
        let division = LeagueClient::new(&e, &r.address(&Role::League))
            .division(&player)
            .unwrap_or(DIVISION_4);
        let bit = 1 << squad.chip as u32;
        let checked = squad.check().and(match squad.chip {
            Chip::None => Ok(()),
            c if !c.open_in(division) => Err(Rule::ChipClosed),
            _ if b.chips & bit != 0 => Err(Rule::ChipUsed),
            _ => Ok(()),
        });
        if let Err(rule) = checked {
            Rejected {
                player,
                gameweek,
                rule,
            }
            .publish(&e);
            return false;
        }
        b.free += gameweek - b.counted;
        b.counted = gameweek;
        let transfers = standing(&b, gameweek).map_or(0, |p| squad.transfers_from(&p.squad));
        let waived = first || matches!(squad.chip, Chip::Wildcard | Chip::FreeHit);
        let used = if waived { 0 } else { transfers.min(b.free) };
        b.free -= used;
        let extra = if waived { 0 } else { transfers - used };
        if squad.chip != Chip::None {
            b.chips |= bit;
            ChipPlayed {
                player: player.clone(),
                gameweek,
                chip: squad.chip,
            }
            .publish(&e);
        }
        let played = Played {
            gameweek,
            squad,
            transfers: if waived { 0 } else { transfers },
            extra,
        };
        remember(&mut b, played.clone());
        save(&e, &player, &b);
        Revealed {
            player,
            gameweek,
            played,
        }
        .publish(&e);
        true
    }

    /// A new player's first squad, bought at once. It plays from now but scores from the next deadline.
    pub fn first(e: Env, player: Address, squad: Squad) {
        player.require_auth();
        let clock = registry(&e).clock();
        let mut b = book(&e, &player);
        if !b.history.is_empty() {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        if squad.check().is_err() || squad.chip != Chip::None {
            panic_with_error!(&e, Error::BadSquad);
        }
        let gameweek = clock.current(e.ledger().timestamp()).unwrap_or(0);
        let played = Played {
            gameweek,
            squad,
            transfers: 0,
            extra: 0,
        };
        remember(&mut b, played.clone());
        save(&e, &player, &b);
        Revealed {
            player,
            gameweek,
            played,
        }
        .publish(&e);
    }

    /// A squad carried from the other network, signed by the pass service.
    pub fn carry(e: Env, player: Address, gameweek: u32, squad: Squad, signature: BytesN<64>) {
        let signer: BytesN<32> = e.storage().instance().get(&Key::Signer).unwrap();
        let message = (
            e.current_contract_address(),
            player.clone(),
            gameweek,
            squad.clone(),
        )
            .to_xdr(&e);
        e.crypto().ed25519_verify(&signer, &message, &signature);
        // Only for the gameweek playing now, while its squads are still being opened, and with no chip:
        // a leaked pass key can't write squads for weeks ahead or spend chips.
        let r = registry(&e);
        let clock = r.clock();
        let now = e.ledger().timestamp();
        if clock.current(now) != Some(gameweek) || now >= clock.deadline(gameweek) + reveal_wait(&r) {
            panic_with_error!(&e, Error::DeadlinePassed);
        }
        if squad.chip != Chip::None {
            panic_with_error!(&e, Error::BadSquad);
        }
        let mut b = book(&e, &player);
        if b.history.last().is_some_and(|p| p.gameweek >= gameweek) {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        if squad.check().is_err() {
            panic_with_error!(&e, Error::BadSquad);
        }
        let played = Played {
            gameweek,
            squad,
            transfers: 0,
            extra: 0,
        };
        remember(&mut b, played.clone());
        save(&e, &player, &b);
        Revealed {
            player,
            gameweek,
            played,
        }
        .publish(&e);
    }

    /// The squad that plays a gameweek. While a seal is still waiting to be opened it's too early to say.
    pub fn squad_at(e: Env, player: Address, gameweek: u32) -> Result<Played, Error> {
        if e.storage()
            .temporary()
            .has(&Key::Seal(player.clone(), gameweek))
        {
            let r = registry(&e);
            let until = r.clock().deadline(gameweek) + reveal_wait(&r);
            if e.ledger().timestamp() < until {
                return Err(Error::TooEarly);
            }
        }
        let b = book(&e, &player);
        let exact = b.history.iter().rev().find(|p| p.gameweek == gameweek);
        exact
            .or_else(|| standing(&b, gameweek))
            .ok_or(Error::NotFound)
    }

    pub fn squads_at(e: Env, players: Vec<Address>, gameweek: u32) -> Vec<Option<Played>> {
        let mut out = Vec::new(&e);
        for p in players {
            let b = book(&e, &p);
            let exact = b.history.iter().rev().find(|p| p.gameweek == gameweek);
            out.push_back(exact.or_else(|| standing(&b, gameweek)));
        }
        out
    }

    pub fn sealed(e: Env, player: Address, gameweek: u32) -> Option<Seal> {
        e.storage().temporary().get(&Key::Seal(player, gameweek))
    }
    /// Free transfers for the next gameweek. None means the next squad is free.
    pub fn transfers(e: Env, player: Address) -> Option<u32> {
        let clock = registry(&e).clock();
        let b = book(&e, &player);
        let next = clock.next(e.ledger().timestamp());
        (b.season == Some(clock.week(next).season)).then(|| b.free + next - b.counted)
    }
    /// Chips already played this season, one bit each.
    pub fn chips(e: Env, player: Address) -> u32 {
        let clock = registry(&e).clock();
        let b = book(&e, &player);
        let next = clock.next(e.ledger().timestamp());
        if b.season == Some(clock.week(next).season) {
            b.chips
        } else {
            0
        }
    }
    pub fn history(e: Env, player: Address) -> Vec<Played> {
        book(&e, &player).history
    }
}
