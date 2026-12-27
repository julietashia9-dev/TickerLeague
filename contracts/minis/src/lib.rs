#![no_std]
//! Mini-leagues: a name, an owner, a code to share, the members and the gameweek scoring starts from.
//! They hold no money and score nothing: their tables come from the points the league already keeps.
//!
//! A league keeps the code it was made with as its id. Players' lists hold ids, so a new code is one
//! write however many members there are, and the old code stops working at once.
use soroban_sdk::{
    contract, contractimpl, contracttype, panic_with_error, xdr::ToXdr, Address, Env, String,
    Symbol, Vec,
};
use types::{Error, TTL_HIGH, TTL_LOW};

const MEMBERS: u32 = 100;
const EACH: u32 = 10;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mini {
    pub code: Symbol,
    pub name: String,
    pub owner: Address,
    pub members: Vec<Address>,
    /// The first gameweek whose points count.
    pub starts: u32,
    /// How many new codes it has had, so the next one differs.
    pub codes: u32,
}

#[contracttype]
enum Key {
    Admin,
    /// Set once the old leagues are copied in; import is refused after.
    Sealed,
    Mini(Symbol),
    /// A code that works now, and the id it opens.
    Code(Symbol),
    Minis(Address),
    /// How many leagues a player has made, so the same name twice gets two codes.
    Made(Address),
}

#[contract]
pub struct MinisContract;

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(e: &Env, key: &Key) -> Option<T> {
    e.storage().persistent().get(key)
}
fn set<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(e: &Env, key: &Key, value: &T) {
    e.storage().persistent().set(key, value);
    e.storage().persistent().extend_ttl(key, TTL_LOW, TTL_HIGH);
}
fn fail(e: &Env, error: Error) -> ! {
    panic_with_error!(e, error)
}
fn check_name(e: &Env, name: &String) {
    if !(3..=24).contains(&name.len()) {
        fail(e, Error::BadName);
    }
}
/// Six letters from a hash, without I or O, which look like 1 and 0. Not random: a transaction has to
/// name the entries it will write before it runs.
fn code_from(e: &Env, seed: impl ToXdr) -> Symbol {
    let hash = e.crypto().sha256(&seed.to_xdr(e)).to_array();
    let mut letters = [0u8; 6];
    for (l, n) in letters.iter_mut().zip(hash) {
        *l = b"ABCDEFGHJKLMNPQRSTUVWXYZ"[n as usize % 24];
    }
    Symbol::new(e, core::str::from_utf8(&letters).unwrap())
}
fn id_of(e: &Env, code: &Symbol) -> Symbol {
    get(e, &Key::Code(code.clone())).unwrap_or_else(|| fail(e, Error::NotFound))
}
fn load(e: &Env, code: &Symbol) -> (Symbol, Mini) {
    let id = id_of(e, code);
    let m = get(e, &Key::Mini(id.clone())).unwrap();
    (id, m)
}
fn owned(e: &Env, owner: &Address, code: &Symbol) -> (Symbol, Mini) {
    owner.require_auth();
    let (id, m) = load(e, code);
    if m.owner != *owner {
        fail(e, Error::NotOwner);
    }
    (id, m)
}
fn add(e: &Env, id: &Symbol, m: &mut Mini, player: Address) {
    let key = Key::Minis(player.clone());
    let mut list: Vec<Symbol> = get(e, &key).unwrap_or(Vec::new(e));
    if m.members.contains(&player) {
        fail(e, Error::AlreadyDone);
    }
    if m.members.len() >= MEMBERS || list.len() >= EACH {
        fail(e, Error::LeagueFull);
    }
    m.members.push_back(player);
    list.push_back(id.clone());
    set(e, &key, &list);
}
fn drop_member(e: &Env, id: &Symbol, m: &mut Mini, player: &Address) {
    let key = Key::Minis(player.clone());
    let mut list: Vec<Symbol> = get(e, &key).unwrap_or(Vec::new(e));
    let Some(i) = m.members.first_index_of(player) else {
        fail(e, Error::NotFound)
    };
    m.members.remove(i);
    if let Some(j) = list.first_index_of(id) {
        list.remove(j);
    }
    set(e, &key, &list);
}
/// Makes a league under `code` and lets that code open it.
fn open(e: &Env, code: Symbol, name: String, owner: Address, starts: u32) -> (Symbol, Mini) {
    if get::<Symbol>(e, &Key::Code(code.clone())).is_some()
        || get::<Mini>(e, &Key::Mini(code.clone())).is_some()
    {
        fail(e, Error::AlreadyDone);
    }
    let m = Mini {
        code: code.clone(),
        name,
        owner,
        members: Vec::new(e),
        starts,
        codes: 0,
    };
    set(e, &Key::Code(code.clone()), &code);
    (code, m)
}

#[contractimpl]
impl MinisContract {
    pub fn __constructor(e: Env, admin: Address) {
        e.storage().instance().set(&Key::Admin, &admin);
    }

    pub fn create(e: Env, player: Address, name: String, starts: u32) -> Symbol {
        player.require_auth();
        check_name(&e, &name);
        let made: u32 = get(&e, &Key::Made(player.clone())).unwrap_or(0);
        let code = code_from(&e, (player.clone(), name.clone(), made));
        let (id, mut m) = open(&e, code.clone(), name, player.clone(), starts);
        add(&e, &id, &mut m, player.clone());
        set(&e, &Key::Mini(id), &m);
        set(&e, &Key::Made(player), &(made + 1));
        code
    }
    pub fn join(e: Env, player: Address, code: Symbol) {
        player.require_auth();
        let (id, mut m) = load(&e, &code);
        add(&e, &id, &mut m, player);
        set(&e, &Key::Mini(id), &m);
    }
    pub fn leave(e: Env, player: Address, code: Symbol) {
        player.require_auth();
        let (id, mut m) = load(&e, &code);
        drop_member(&e, &id, &mut m, &player);
        set(&e, &Key::Mini(id), &m);
    }

    // The owner's controls.

    pub fn rename(e: Env, owner: Address, code: Symbol, name: String) {
        let (id, mut m) = owned(&e, &owner, &code);
        check_name(&e, &name);
        m.name = name;
        set(&e, &Key::Mini(id), &m);
    }
    pub fn remove(e: Env, owner: Address, code: Symbol, member: Address) {
        let (id, mut m) = owned(&e, &owner, &code);
        if member == owner {
            fail(&e, Error::SameOwner);
        }
        drop_member(&e, &id, &mut m, &member);
        set(&e, &Key::Mini(id), &m);
    }
    /// Gives the league a new code. The old one stops working; members stay in.
    pub fn new_code(e: Env, owner: Address, code: Symbol) -> Symbol {
        let (id, mut m) = owned(&e, &owner, &code);
        m.codes += 1;
        let next = code_from(&e, (id.clone(), m.codes));
        if get::<Symbol>(&e, &Key::Code(next.clone())).is_some() {
            fail(&e, Error::AlreadyDone);
        }
        e.storage().persistent().remove(&Key::Code(m.code.clone()));
        set(&e, &Key::Code(next.clone()), &id);
        m.code = next.clone();
        set(&e, &Key::Mini(id), &m);
        next
    }
    pub fn set_start(e: Env, owner: Address, code: Symbol, starts: u32) {
        let (id, mut m) = owned(&e, &owner, &code);
        m.starts = starts;
        set(&e, &Key::Mini(id), &m);
    }

    // Copying in the leagues made before this contract, once.

    pub fn import(e: Env, code: Symbol, name: String, owner: Address, members: Vec<Address>) {
        let admin: Address = e.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        if e.storage().instance().has(&Key::Sealed) {
            fail(&e, Error::VersionLocked);
        }
        let (id, mut m) = open(&e, code, name, owner, 0);
        for p in members.iter() {
            add(&e, &id, &mut m, p);
        }
        set(&e, &Key::Mini(id), &m);
    }
    pub fn seal(e: Env) {
        let admin: Address = e.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        e.storage().instance().set(&Key::Sealed, &true);
    }

    // Reading.

    pub fn mini(e: Env, code: Symbol) -> Option<Mini> {
        let id: Symbol = get(&e, &Key::Code(code))?;
        get(&e, &Key::Mini(id))
    }
    /// The codes that open each of the player's leagues now.
    pub fn minis(e: Env, player: Address) -> Vec<Symbol> {
        let ids: Vec<Symbol> = get(&e, &Key::Minis(player)).unwrap_or(Vec::new(&e));
        let mut out = Vec::new(&e);
        for id in ids.iter() {
            if let Some(m) = get::<Mini>(&e, &Key::Mini(id)) {
                out.push_back(m.code);
            }
        }
        out
    }
}
