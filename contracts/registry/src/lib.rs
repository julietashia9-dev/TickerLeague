#![no_std]
//! Roster, settings, names and addresses, and the owner of the shared vault code.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error, Address, BytesN,
    ContractExecutable, ContractExecutableRef, Env, String, Vec,
};
use types::*;

#[contracttype]
enum Key {
    Admin,
    Guardian,
    /// Seconds a change waits in public before it can be used.
    Wait,
    Clock,
    Assets,
    Paused,
    Latest,
    Role(Role),
    Setting(Setting),
    Player(Address),
    Name(String),
    Change(u32),
    Changes,
    /// The change waiting for each thing, so a newer proposal replaces it.
    Waiting(Target),
}

/// What a change is to. Two changes to the same thing can't wait at once.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
enum Target {
    Asset(u32),
    Setting(Setting),
    Role(Role),
    Version(String),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Change {
    Asset(u32, Asset),
    Setting(Setting, i128),
    Address(Role, Address),
    /// A new version of the vault code, by tag and hash.
    Version(String, BytesN<32>),
}

/// A waiting change that nobody applies in this long after it's ready is dropped.
const EXPIRES: u64 = 7 * 24 * 3_600;

fn target(change: &Change) -> Target {
    match change {
        Change::Asset(id, _) => Target::Asset(*id),
        Change::Setting(k, _) => Target::Setting(*k),
        Change::Address(r, _) => Target::Role(*r),
        Change::Version(t, _) => Target::Version(t.clone()),
    }
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pending {
    pub change: Change,
    pub from: u64,
}

#[contractevent]
pub struct PlayerRegistered {
    #[topic]
    pub player: Address,
    pub name: String,
    pub club: u32,
}
#[contractevent]
pub struct VaultOpened {
    #[topic]
    pub owner: Address,
    pub vault: Address,
}
/// `from` is when the change starts to count.
#[contractevent]
pub struct SettingChanged {
    #[topic]
    pub id: u32,
    pub change: Change,
    pub from: u64,
}
#[contractevent]
pub struct VersionPublished {
    pub tag: String,
    pub hash: BytesN<32>,
}
#[contractevent]
pub struct PauseSet {
    pub on: bool,
}
#[contractevent]
pub struct Accepting {
    #[topic]
    pub player: Address,
    pub on: bool,
}

#[contract]
pub struct RegistryContract;

fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(e: &Env, key: &Key) -> T {
    match e.storage().instance().get(key) {
        Some(v) => v,
        None => panic_with_error!(e, Error::NotFound),
    }
}

fn load(e: &Env, player: &Address) -> Player {
    let key = Key::Player(player.clone());
    match e.storage().persistent().get(&key) {
        Some(p) => {
            e.storage().persistent().extend_ttl(&key, TTL_LOW, TTL_HIGH);
            p
        }
        None => panic_with_error!(e, Error::NotFound),
    }
}

fn save(e: &Env, player: &Address, value: &Player) {
    e.storage()
        .persistent()
        .set(&Key::Player(player.clone()), value);
}

fn check_name(e: &Env, name: &String) -> String {
    let n = name.len() as usize;
    if !(3..=16).contains(&n) {
        panic_with_error!(e, Error::BadName);
    }
    let mut buf = [0u8; 16];
    name.copy_into_slice(&mut buf[..n]);
    if !buf[..n].iter().all(u8::is_ascii_alphanumeric) {
        panic_with_error!(e, Error::BadName);
    }
    buf.make_ascii_lowercase();
    String::from_bytes(e, &buf[..n])
}

fn put(e: &Env, change: Change) {
    let s = e.storage().instance();
    match change {
        Change::Asset(id, asset) => {
            let mut all: Vec<Asset> = s.get(&Key::Assets).unwrap_or(Vec::new(e));
            if id == all.len() {
                all.push_back(asset)
            } else {
                all.set(id, asset)
            }
            s.set(&Key::Assets, &all);
        }
        Change::Setting(key, value) => s.set(&Key::Setting(key), &value),
        Change::Address(role, a) => s.set(&Key::Role(role), &a),
        Change::Version(tag, hash) => {
            let refs = e.executable_refs();
            if refs.has(&tag) {
                panic_with_error!(e, Error::VersionLocked);
            }
            refs.set(&tag, &hash);
            refs.extend_ttl(&tag, TTL_LOW, TTL_HIGH);
            s.set(&Key::Latest, &tag);
            VersionPublished { tag, hash }.publish(e);
        }
    }
}

fn drop_change(e: &Env, id: u32, change: &Change) {
    let s = e.storage().instance();
    s.remove(&Key::Change(id));
    let waiting = Key::Waiting(target(change));
    if s.get::<_, u32>(&waiting) == Some(id) {
        s.remove(&waiting);
    }
}

/// Applies a change at once where there's no waiting time, or puts it in the queue.
fn propose(e: &Env, change: Change) -> u32 {
    get::<Address>(e, &Key::Admin).require_auth();
    let s = e.storage().instance();
    let id: u32 = s.get(&Key::Changes).unwrap_or(0);
    s.set(&Key::Changes, &(id + 1));
    let wait: u64 = get(e, &Key::Wait);
    let from = e.ledger().timestamp() + wait;
    if wait == 0 {
        put(e, change.clone());
    } else {
        // A newer proposal for the same thing replaces the older one, so they can't land out of order.
        let waiting = Key::Waiting(target(&change));
        if let Some(old) = s.get::<_, u32>(&waiting) {
            s.remove(&Key::Change(old));
        }
        s.set(&waiting, &id);
        s.set(
            &Key::Change(id),
            &Pending {
                change: change.clone(),
                from,
            },
        );
    }
    SettingChanged { id, change, from }.publish(e);
    id
}

#[contractimpl]
impl RegistryContract {
    /// `first` is applied without waiting, since nobody can be using the contract yet.
    pub fn __constructor(
        e: Env,
        admin: Address,
        guardian: Address,
        wait: u64,
        clock: Clock,
        first: Vec<Change>,
    ) {
        let s = e.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Guardian, &guardian);
        s.set(&Key::Wait, &wait);
        s.set(&Key::Clock, &clock);
        for c in first {
            put(&e, c);
        }
    }

    /// Fills a role nobody holds yet, without waiting. A filled role only changes in public.
    pub fn fill_role(e: Env, role: Role, address: Address) {
        get::<Address>(&e, &Key::Admin).require_auth();
        if e.storage().instance().has(&Key::Role(role)) {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        put(&e, Change::Address(role, address));
    }

    pub fn register_player(e: Env, player: Address, name: String, club: u32) {
        player.require_auth();
        let lower = Key::Name(check_name(&e, &name));
        let p = e.storage().persistent();
        if p.has(&lower) {
            panic_with_error!(&e, Error::NameTaken);
        }
        if p.has(&Key::Player(player.clone())) {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        p.set(&lower, &player);
        save(
            &e,
            &player,
            &Player {
                name: name.clone(),
                club,
                vault: None,
                accepting: true,
                behind: 0,
            },
        );
        PlayerRegistered { player, name, club }.publish(&e);
    }

    pub fn open_vault(e: Env, owner: Address) -> Address {
        owner.require_auth();
        let mut p = load(&e, &owner);
        if p.vault.is_some() {
            panic_with_error!(&e, Error::AlreadyDone);
        }
        let me = e.current_contract_address();
        let salt = e.crypto().sha256(&owner.clone().to_string().to_bytes());
        let kickoff: Address = get(&e, &Key::Role(Role::Kickoff));
        let vault = e.deployer().with_current_contract(salt).deploy_contract(
            ContractExecutable::ExternalRef(ContractExecutableRef {
                owner: me.clone(),
                tag: get(&e, &Key::Latest),
            }),
            (owner.clone(), me, kickoff),
        );
        p.vault = Some(vault.clone());
        save(&e, &owner, &p);
        VaultOpened {
            owner,
            vault: vault.clone(),
        }
        .publish(&e);
        vault
    }

    /// Changes a player's club.
    pub fn set_club(e: Env, player: Address, club: u32) {
        player.require_auth();
        let mut p = load(&e, &player);
        p.club = club;
        save(&e, &player, &p);
    }

    pub fn accept_followers(e: Env, player: Address, on: bool) {
        player.require_auth();
        let mut p = load(&e, &player);
        p.accepting = on;
        save(&e, &player, &p);
        Accepting { player, on }.publish(&e);
    }

    /// Counts followers' money behind a manager. Only the follower's own vault can call it.
    /// `own` is the manager's own money, read by the vault. Returns the manager's cut in basis points.
    pub fn back(
        e: Env,
        owner: Address,
        manager: Address,
        change: i128,
        own: i128,
    ) -> Result<i128, Error> {
        load(&e, &owner)
            .vault
            .ok_or(Error::NotFound)?
            .require_auth();
        // Nobody backs, or stops backing, themselves.
        if owner == manager {
            return Err(Error::SameOwner);
        }
        let mut p = load(&e, &manager);
        let league = LeagueClient::new(&e, &get(&e, &Key::Role(Role::League)));
        let division = league.division(&manager).unwrap_or(DIVISION_4);
        let house = league.is_house(&manager);
        if change > 0 {
            if division > DIVISION_2 && !house {
                return Err(Error::NotFound);
            }
            let after = p.behind + change;
            let limit = Self::by_division(
                &e,
                division,
                [
                    Setting::BehindPremier,
                    Setting::BehindChampionship,
                    Setting::BehindDivision2,
                ],
            );
            if !p.accepting || (limit > 0 && after > limit) {
                return Err(Error::ManagerFull);
            }
            let own_min = Self::setting(e.clone(), Setting::OwnMoney);
            let own_share = Self::setting(e.clone(), Setting::OwnShare);
            if own_min > 0
                && division < DIVISION_2
                && (own < own_min || own * BPS < (own + after) * own_share)
            {
                return Err(Error::ManagerFull);
            }
        }
        p.behind = (p.behind + change).max(0);
        save(&e, &manager, &p);
        Ok(Self::rate(e, manager))
    }

    /// The manager's cut of new profit in the division they're in now, in basis points.
    pub fn rate(e: Env, manager: Address) -> i128 {
        let league = LeagueClient::new(&e, &get(&e, &Key::Role(Role::League)));
        let division = league.division(&manager).unwrap_or(DIVISION_4);
        Self::by_division(
            &e,
            division,
            [
                Setting::RatePremier,
                Setting::RateChampionship,
                Setting::RateDivision2,
            ],
        )
    }

    fn by_division(e: &Env, division: u32, keys: [Setting; 3]) -> i128 {
        Self::setting(e.clone(), keys[division.min(DIVISION_2) as usize])
    }

    pub fn player(e: Env, player: Address) -> Player {
        load(&e, &player)
    }
    pub fn by_name(e: Env, name: String) -> Option<Address> {
        let key = Key::Name(check_name(&e, &name));
        e.storage().persistent().get(&key)
    }
    pub fn vault_of(e: Env, owner: Address) -> Option<Address> {
        let p: Option<Player> = e.storage().persistent().get(&Key::Player(owner));
        p.and_then(|p| p.vault)
    }
    pub fn asset(e: Env, id: u32) -> Asset {
        get::<Vec<Asset>>(&e, &Key::Assets)
            .get(id)
            .unwrap_or_else(|| panic_with_error!(&e, Error::NotFound))
    }
    pub fn assets(e: Env) -> Vec<Asset> {
        get(&e, &Key::Assets)
    }
    pub fn setting(e: Env, key: Setting) -> i128 {
        e.storage().instance().get(&Key::Setting(key)).unwrap_or(0)
    }
    pub fn settings(e: Env, keys: Vec<Setting>) -> Vec<i128> {
        let mut out = Vec::new(&e);
        for k in keys {
            out.push_back(Self::setting(e.clone(), k));
        }
        out
    }
    pub fn address(e: Env, role: Role) -> Address {
        get(&e, &Key::Role(role))
    }
    pub fn clock(e: Env) -> Clock {
        get(&e, &Key::Clock)
    }
    pub fn paused(e: Env) -> bool {
        e.storage().instance().get(&Key::Paused).unwrap_or(false)
    }

    pub fn set_asset(e: Env, id: u32, asset: Asset) -> u32 {
        if id > Self::assets(e.clone()).len() {
            panic_with_error!(&e, Error::BadInput);
        }
        propose(&e, Change::Asset(id, asset))
    }
    pub fn set_setting(e: Env, key: Setting, value: i128) -> u32 {
        propose(&e, Change::Setting(key, value))
    }
    pub fn set_address(e: Env, role: Role, address: Address) -> u32 {
        propose(&e, Change::Address(role, address))
    }
    pub fn pending(e: Env, id: u32) -> Option<Pending> {
        e.storage().instance().get(&Key::Change(id))
    }
    /// Anyone can apply a change once it has waited in public, for a week after that.
    pub fn apply(e: Env, id: u32) {
        let p: Pending = get(&e, &Key::Change(id));
        let now = e.ledger().timestamp();
        if now < p.from {
            panic_with_error!(&e, Error::TooEarly);
        }
        drop_change(&e, id, &p.change);
        if now > p.from + EXPIRES {
            panic_with_error!(&e, Error::NotFound);
        }
        put(&e, p.change);
    }
    /// The admin can withdraw a change that's still waiting.
    pub fn cancel(e: Env, id: u32) {
        get::<Address>(&e, &Key::Admin).require_auth();
        let p: Pending = get(&e, &Key::Change(id));
        drop_change(&e, id, &p.change);
    }

    /// Marks a token its issuer has frozen, so it's left out of trades and the bench comes on.
    pub fn set_frozen(e: Env, id: u32, on: bool) {
        get::<Address>(&e, &Key::Guardian).require_auth();
        let mut a = Self::asset(e.clone(), id);
        a.frozen = on;
        put(&e, Change::Asset(id, a));
    }
    /// Stops trades and new deposits. Never withdrawals.
    pub fn set_pause(e: Env, on: bool) {
        get::<Address>(&e, &Key::Guardian).require_auth();
        e.storage().instance().set(&Key::Paused, &on);
        PauseSet { on }.publish(&e);
    }

    /// Puts out a new version of the vault code, after the same public wait as any change.
    /// A published version can never change: the network itself refuses to remove the entry,
    /// and this refuses to overwrite it.
    pub fn publish_version(e: Env, tag: String, hash: BytesN<32>) -> u32 {
        if e.executable_refs().has(&tag) {
            panic_with_error!(&e, Error::VersionLocked);
        }
        // The first version goes in at once: no vault can be running anything yet.
        if !e.storage().instance().has(&Key::Latest) {
            get::<Address>(&e, &Key::Admin).require_auth();
            put(&e, Change::Version(tag, hash));
            return 0;
        }
        propose(&e, Change::Version(tag, hash))
    }
    pub fn version(e: Env, tag: String) -> Option<BytesN<32>> {
        e.executable_refs().get(&tag)
    }
    pub fn latest(e: Env) -> String {
        get(&e, &Key::Latest)
    }

    /// Keeps the registry, a player and the current vault code alive. Anyone can call it.
    pub fn extend(e: Env, player: Option<Address>) {
        e.storage().instance().extend_ttl(TTL_LOW, TTL_HIGH);
        e.executable_refs()
            .extend_ttl(&get(&e, &Key::Latest), TTL_LOW, TTL_HIGH);
        if let Some(p) = player {
            if let Some(v) = load(&e, &p).vault {
                e.deployer().extend_ttl(v, TTL_LOW, TTL_HIGH);
            }
        }
    }
}
