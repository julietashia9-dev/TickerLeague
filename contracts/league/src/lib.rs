#![no_std]
//! Seasons, leagues and tables, and who goes up and down. Long jobs run in batches: call them
//! again until they return true.
use soroban_sdk::{
    contract, contractevent, contractimpl, contracttype, panic_with_error, xdr::ToXdr, Address,
    BytesN, Env, String, Symbol, Vec,
};
use types::*;

const BATCH: u32 = 20;
const MINI_MEMBERS: u32 = 100;
const MINIS_EACH: u32 = 10;
const INDEX_ONE: i128 = 1_000_000_000_000;
/// Season 1 shares out the seats above Division 4 once, by percentage of its managers.
const FIRST_SEASON: [u32; 3] = [15, 25, 30];
const FIRST_CHAMPIONSHIP: u32 = 40;

/// Fixed when the contract is deployed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Rules {
    /// Best and lowest division this network holds.
    pub top: u32,
    pub bottom: u32,
    /// Leagues in each division from the top. Zero means as many as needed.
    pub leagues: Vec<u32>,
    pub size: u32,
    pub up: u32,
    pub down: u32,
    pub min_weeks: u32,
    /// Lowest finishing place an empty seat above is offered to.
    pub lowest: u32,
    pub offer_time: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LeagueId {
    pub season: u32,
    pub division: u32,
    pub number: u32,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Fate {
    Stay = 0,
    Up = 1,
    Down = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Member {
    pub division: u32,
    pub season: u32,
    pub league: Option<u32>,
    pub joined: u32,
    pub fate: Fate,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Row {
    pub player: Address,
    /// Tenths of a point.
    pub points: i64,
    /// Money return since the season began, 1 with 12 decimals.
    pub index: i128,
    pub weeks: u32,
    pub transfers: u32,
    pub joined: u32,
    /// First gameweek that counts.
    pub from: u32,
    pub house: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Table {
    pub rows: Vec<Row>,
    /// Gameweeks scored so far.
    pub scored: u32,
    pub finished: bool,
}

/// How far a season's end has got.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Progress {
    pub finished: u32,
    pub division: u32,
    pub filling: bool,
    pub at: u32,
    pub moved: bool,
    pub draw_division: u32,
    pub draw_at: u32,
    pub drawn: bool,
    pub offers: u32,
}

/// Tier (zero for the places that go up, then the finishing place), player, points, money return,
/// transfers and join number. Unnamed fields keep a list of 320 under the ledger's 64 KB limit.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Candidate(pub u32, pub Address, pub i64, pub i128, pub u32, pub u32);

/// Who a league's Championship places can be offered to, best first.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pool {
    pub players: Vec<Address>,
    pub first: u32,
    pub next: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Offer {
    pub season: u32,
    pub pool: u32,
    pub until: u64,
}

/// Lets one manager move from the other network, once.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pass {
    pub player: Address,
    /// The season they start in.
    pub season: u32,
    pub division: u32,
    pub from: LeagueId,
    pub place: u32,
    /// Transaction on the other network that proves it.
    pub proof: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Mini {
    pub name: String,
    pub owner: Address,
    pub members: Vec<Address>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GameweekInfo {
    pub gameweek: u32,
    pub opens: u64,
    pub closes: u64,
    pub priced: bool,
}

#[contracttype]
enum Key {
    Admin,
    /// The service account that opens offers.
    Keeper,
    Registry,
    /// Signs passes.
    Signer,
    Rules,
    House,
    Joined,
    Member(Address),
    Count(u32, u32),
    Slot(u32, u32, u32),
    Table(LeagueId),
    Progress(u32),
    Candidates(u32, u32),
    Pool(u32, u32),
    Offer(Address),
    Used(BytesN<32>),
    Mini(Symbol),
    Minis(Address),
    /// The seed a season's draw uses, fixed by its first batch.
    Seed(u32),
}

#[contractevent]
pub struct Joined {
    #[topic]
    pub player: Address,
    pub season: u32,
}
#[contractevent]
pub struct SeasonStarted {
    #[topic]
    pub season: u32,
}
#[contractevent]
pub struct LeagueScored {
    #[topic]
    pub league: LeagueId,
    pub gameweek: u32,
    /// Everyone's points for this gameweek, in tenths.
    pub points: Vec<(Address, i64)>,
}
#[contractevent]
pub struct LeagueFinished {
    #[topic]
    pub league: LeagueId,
}
#[contractevent]
pub struct Offered {
    #[topic]
    pub player: Address,
    pub season: u32,
    pub until: u64,
}
#[contractevent]
pub struct Answered {
    #[topic]
    pub player: Address,
    pub yes: bool,
}
#[contractevent]
pub struct Promoted {
    #[topic]
    pub player: Address,
    pub season: u32,
    pub division: u32,
}
#[contractevent]
pub struct Relegated {
    #[topic]
    pub player: Address,
    pub season: u32,
    pub division: u32,
}
#[contractevent]
pub struct Admitted {
    #[topic]
    pub player: Address,
    pub pass: Pass,
}

#[contract]
pub struct LeagueContract;

fn inst<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(e: &Env, key: &Key) -> T {
    e.storage().instance().get(key).unwrap()
}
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
fn registry(e: &Env) -> RegistryClient<'_> {
    RegistryClient::new(e, &inst(e, &Key::Registry))
}
fn now(e: &Env) -> u64 {
    e.ledger().timestamp()
}
fn count(e: &Env, season: u32, division: u32) -> u32 {
    get(e, &Key::Count(season, division)).unwrap_or(0)
}
fn progress(e: &Env, rules: &Rules, season: u32) -> Progress {
    get(e, &Key::Progress(season)).unwrap_or(Progress {
        finished: 0,
        division: rules.top,
        filling: false,
        at: 0,
        moved: false,
        draw_division: rules.top,
        draw_at: 0,
        drawn: season == 0,
        offers: 0,
    })
}
fn seats(rules: &Rules, division: u32) -> u32 {
    match rules.leagues.get(division - rules.top) {
        Some(0) | None => u32::MAX,
        Some(n) => n * rules.size,
    }
}
fn percent(n: u32, share: u32) -> u32 {
    (n * share).div_ceil(100)
}
/// Table order: points, then money return, then fewer transfers, then the earlier join.
fn ahead(a: &Row, b: &Row) -> bool {
    (b.points, b.index, a.transfers, a.joined) < (a.points, a.index, b.transfers, b.joined)
}
fn better(a: &Candidate, b: &Candidate) -> bool {
    (a.0, b.2, b.3, a.4, a.5) < (b.0, a.2, a.3, b.4, b.5)
}
fn insert<T>(list: &mut Vec<T>, item: T, before: impl Fn(&T, &T) -> bool)
where
    T: Clone
        + soroban_sdk::IntoVal<Env, soroban_sdk::Val>
        + soroban_sdk::TryFromVal<Env, soroban_sdk::Val>,
{
    let (mut lo, mut hi) = (0, list.len());
    while lo < hi {
        let mid = (lo + hi) / 2;
        if before(&item, &list.get_unchecked(mid)) {
            hi = mid
        } else {
            lo = mid + 1
        }
    }
    list.insert(lo, item);
}

/// Adds a player to a season's list. Before the draw they wait in it; after it they get a place.
fn enter(e: &Env, rules: &Rules, player: &Address, season: u32, division: u32, joined: u32) {
    let n = count(e, season, division);
    set(e, &Key::Slot(season, division, n), player);
    set(e, &Key::Count(season, division), &(n + 1));
    let mut m = Member {
        division,
        season,
        league: None,
        joined,
        fate: Fate::Stay,
    };
    if progress(e, rules, season).drawn {
        // Joining mid-season counts from the next deadline.
        let from = registry(e).clock().next(now(e));
        m.league = Some(place(e, rules, player, season, division, n, joined, from));
    }
    set(e, &Key::Member(player.clone()), &m);
}

fn new_row(player: Address, joined: u32, from: u32, house: bool) -> Row {
    Row {
        player,
        points: 0,
        index: INDEX_ONE,
        weeks: 0,
        transfers: 0,
        joined,
        from,
        house,
    }
}

#[allow(clippy::too_many_arguments)]
/// Puts a player in the league for their position. A house squad gives up its place.
fn place(
    e: &Env,
    rules: &Rules,
    player: &Address,
    season: u32,
    division: u32,
    at: u32,
    joined: u32,
    from: u32,
) -> u32 {
    let id = LeagueId {
        season,
        division,
        number: at / rules.size,
    };
    let key = Key::Table(id.clone());
    let clock = registry(e).clock();
    let mut t: Table = get(e, &key).unwrap_or_else(|| {
        let mut rows = Vec::new(e);
        if division >= DIVISION_2 {
            for h in inst::<Vec<Address>>(e, &Key::House)
                .iter()
                .take(rules.size as usize - 1)
            {
                rows.push_back(new_row(h, u32::MAX, clock.first(season), true));
            }
        }
        Table {
            rows,
            scored: 0,
            finished: false,
        }
    });
    let row = new_row(player.clone(), joined, from.max(clock.first(season)), false);
    match t.rows.iter().rposition(|r| r.house) {
        Some(i) if t.rows.len() == rules.size => t.rows.set(i as u32, row),
        _ => t.rows.push_front(row),
    }
    set(e, &key, &t);
    id.number
}

fn leagues_in(e: &Env, rules: &Rules, season: u32, division: u32) -> u32 {
    count(e, season, division).div_ceil(rules.size)
}
fn all_finished(e: &Env, rules: &Rules, season: u32, p: &Progress) -> bool {
    let clock = registry(e).clock();
    let end = clock.first(season) + clock.count(season);
    now(e) >= clock.deadline(end)
        && p.finished
            == (rules.top..=rules.bottom)
                .map(|d| leagues_in(e, rules, season, d))
                .sum::<u32>()
}

/// Gives the next offer in a pool, if anyone is left.
fn offer_next(e: &Env, rules: &Rules, season: u32, pool: u32) -> bool {
    let key = Key::Pool(season, pool);
    let Some(mut p) = get::<Pool>(e, &key) else {
        return false;
    };
    let Some(player) = p.players.get(p.next) else {
        return false;
    };
    p.next += 1;
    set(e, &key, &p);
    let until = now(e) + rules.offer_time;
    set(
        e,
        &Key::Offer(player.clone()),
        &Offer {
            season,
            pool,
            until,
        },
    );
    Offered {
        player,
        season,
        until,
    }
    .publish(e);
    true
}

fn add_to_mini(e: &Env, player: Address, code: Symbol) {
    let (key, mine) = (Key::Mini(code.clone()), Key::Minis(player.clone()));
    let mut m: Mini = get(e, &key).unwrap_or_else(|| fail(e, Error::NotFound));
    let mut list: Vec<Symbol> = get(e, &mine).unwrap_or(Vec::new(e));
    if m.members.contains(&player) {
        fail(e, Error::AlreadyDone);
    }
    if m.members.len() >= MINI_MEMBERS || list.len() >= MINIS_EACH {
        fail(e, Error::LeagueFull);
    }
    m.members.push_back(player);
    list.push_back(code);
    set(e, &key, &m);
    set(e, &mine, &list);
}

#[contractimpl]
impl LeagueContract {
    pub fn __constructor(
        e: Env,
        admin: Address,
        keeper: Address,
        registry: Address,
        signer: BytesN<32>,
        rules: Rules,
    ) {
        let s = e.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Keeper, &keeper);
        s.set(&Key::Registry, &registry);
        s.set(&Key::Signer, &signer);
        s.set(&Key::Rules, &rules);
        s.set(&Key::House, &Vec::<Address>::new(&e));
    }

    /// Names the house squads that fill empty seats, once.
    pub fn set_house(e: Env, players: Vec<Address>) {
        inst::<Address>(&e, &Key::Admin).require_auth();
        if !inst::<Vec<Address>>(&e, &Key::House).is_empty() {
            fail(&e, Error::AlreadyDone);
        }
        e.storage().instance().set(&Key::House, &players);
    }

    /// Joins Division 4, the only open door.
    pub fn join(e: Env, player: Address) {
        player.require_auth();
        let rules: Rules = inst(&e, &Key::Rules);
        if rules.bottom != DIVISION_4 {
            fail(&e, Error::BadInput);
        }
        if get::<Member>(&e, &Key::Member(player.clone())).is_some() {
            fail(&e, Error::AlreadyDone);
        }
        let r = registry(&e);
        r.player(&player);
        let clock = r.clock();
        let season = clock.week(clock.next(now(&e))).season;
        let joined: u32 = e.storage().instance().get(&Key::Joined).unwrap_or(0);
        e.storage().instance().set(&Key::Joined, &(joined + 1));
        enter(&e, &rules, &player, season, DIVISION_4, joined);
        Joined { player, season }.publish(&e);
    }

    /// Scores one league for a gameweek, from the prices at its two deadlines. Anyone can call it.
    pub fn score_league(e: Env, league: LeagueId, gameweek: u32) {
        let r = registry(&e);
        let clock = r.clock();
        let key = Key::Table(league.clone());
        let mut t: Table = get(&e, &key).unwrap_or_else(|| fail(&e, Error::NotFound));
        let week = clock.week(gameweek);
        if week.season != league.season || !week.playing || t.scored != week.week {
            fail(&e, Error::AlreadyDone);
        }
        let prices = PricesClient::new(&e, &r.address(&Role::Prices));
        let (Some(open), Some(close)) =
            (prices.price_at(&gameweek), prices.price_at(&(gameweek + 1)))
        else {
            fail(&e, Error::TooEarly)
        };
        let array = |v: &Vec<i128>| core::array::from_fn(|i| v.get_unchecked(i as u32));
        let (from, to) = (array(&open.prices), array(&close.prices));
        let mut players = Vec::new(&e);
        for row in t.rows.iter() {
            players.push_back(row.player);
        }
        let squads =
            SquadsClient::new(&e, &r.address(&Role::Squads)).squads_at(&players, &gameweek);
        let real = league.division < DIVISION_2;
        let mut points = Vec::new(&e);
        for i in 0..t.rows.len() {
            let mut row = t.rows.get_unchecked(i);
            let mut got = 0;
            let played = squads.get_unchecked(i).filter(|_| {
                // With real money, a manager who took it all out scores nothing.
                gameweek >= row.from
                    && (!real
                        || r.vault_of(&row.player)
                            .is_some_and(|v| VaultClient::new(&e, &v).value(&0) > 0))
            });
            if let Some(p) = played {
                // Extra transfers cost points only in the gameweek they were made.
                let (extra, made) = if p.gameweek == gameweek {
                    (p.extra, p.transfers)
                } else {
                    (0, 0)
                };
                let s = score(
                    &p.squad.line_up(open.ok),
                    p.chip_in(gameweek),
                    &from,
                    &to,
                    extra,
                );
                got = s.points;
                row.points += s.points;
                row.index = row.index * (INDEX_ONE + s.ret) / INDEX_ONE;
                row.transfers += made;
                row.weeks += 1;
                t.rows.set(i, row);
            }
            points.push_back((players.get_unchecked(i), got));
        }
        t.scored += 1;
        set(&e, &key, &t);
        LeagueScored {
            league,
            gameweek,
            points,
        }
        .publish(&e);
    }

    /// Settles a league's places after its last gameweek. Anyone can call it.
    pub fn finish_league(e: Env, league: LeagueId) {
        let rules: Rules = inst(&e, &Key::Rules);
        let key = Key::Table(league.clone());
        let mut t: Table = get(&e, &key).unwrap_or_else(|| fail(&e, Error::NotFound));
        let LeagueId {
            season,
            division,
            number,
        } = league.clone();
        if t.finished {
            fail(&e, Error::AlreadyDone);
        }
        if t.scored != registry(&e).clock().count(season) {
            fail(&e, Error::TooEarly);
        }
        let mut rows = Vec::new(&e);
        for row in t.rows.iter() {
            insert(&mut rows, row, ahead);
        }
        let mut pool = Pool {
            players: Vec::new(&e),
            first: 0,
            next: 0,
        };
        // Only as many as could ever get a seat are kept.
        let limit = match (season, division) {
            (1, DIVISION_4) => {
                2 * FIRST_CHAMPIONSHIP + seats(&rules, DIVISION_2) + seats(&rules, DIVISION_3)
            }
            (_, d) if d > rules.top => seats(&rules, d - 1),
            _ => 0,
        };
        let ckey = Key::Candidates(season, division);
        let mut candidates: Vec<Candidate> = get(&e, &ckey).unwrap_or(Vec::new(&e));
        for (i, row) in rows
            .iter()
            .enumerate()
            .filter(|(_, r)| season > 0 && !r.house)
        {
            let i = i as u32;
            if division < DIVISION_4 && i >= rules.size - rules.down {
                let mkey = Key::Member(row.player.clone());
                let mut m: Member = get(&e, &mkey).unwrap();
                m.fate = Fate::Down;
                set(&e, &mkey, &m);
                Relegated {
                    player: row.player,
                    season,
                    division: division + 1,
                }
                .publish(&e);
                continue;
            }
            let share_out = season == 1 && division == DIVISION_4;
            if row.weeks < rules.min_weeks || (i >= rules.lowest && !share_out) {
                continue;
            }
            if division == DIVISION_2 {
                pool.first += (i < rules.up) as u32;
                pool.players.push_back(row.player);
            } else if limit > 0 {
                let tier = if i < rules.up || share_out { 0 } else { i };
                let c = Candidate(
                    tier,
                    row.player,
                    row.points,
                    row.index,
                    row.transfers,
                    row.joined,
                );
                insert(&mut candidates, c, better);
                if candidates.len() > limit {
                    candidates.pop_back();
                }
            }
        }
        set(&e, &ckey, &candidates);
        if division == DIVISION_2 {
            set(&e, &Key::Pool(season, number), &pool);
        }
        t.rows = rows;
        t.finished = true;
        set(&e, &key, &t);
        let mut p = progress(&e, &rules, season);
        p.finished += 1;
        set(&e, &Key::Progress(season), &p);
        LeagueFinished { league }.publish(&e);
    }

    /// Sends the Championship offers a season earned. `open` is how many seats are empty up there.
    pub fn send_offers(e: Env, season: u32, open: u32) {
        inst::<Address>(&e, &Key::Keeper).require_auth();
        let rules: Rules = inst(&e, &Key::Rules);
        let mut p = progress(&e, &rules, season);
        if p.offers > 0 || !all_finished(&e, &rules, season, &p) {
            fail(&e, Error::TooEarly);
        }
        let mut pools = leagues_in(&e, &rules, season, DIVISION_2);
        if season == 1 {
            let all: Vec<Candidate> =
                get(&e, &Key::Candidates(1, DIVISION_4)).unwrap_or(Vec::new(&e));
            let first = percent(count(&e, 1, DIVISION_4), FIRST_SEASON[0]).min(FIRST_CHAMPIONSHIP);
            let mut players = Vec::new(&e);
            for c in all.iter().take((first * 2) as usize) {
                players.push_back(c.1);
            }
            set(
                &e,
                &Key::Pool(1, 0),
                &Pool {
                    players,
                    first,
                    next: 0,
                },
            );
            pools = 1;
        }
        // The places that go up first, then lower ones while seats are left.
        let mut left = open;
        for extra in [false, true] {
            loop {
                let before = left;
                for n in 0..pools {
                    let Some(pool) = get::<Pool>(&e, &Key::Pool(season, n)) else {
                        continue;
                    };
                    if left > 0
                        && (pool.next < pool.first || (extra && season > 1))
                        && offer_next(&e, &rules, season, n)
                    {
                        left -= 1;
                        p.offers += 1;
                    }
                }
                if left == before {
                    break;
                }
            }
        }
        set(&e, &Key::Progress(season), &p);
    }

    pub fn answer_offer(e: Env, player: Address, yes: bool) {
        player.require_auth();
        let key = Key::Offer(player.clone());
        let offer: Offer = get(&e, &key).unwrap_or_else(|| fail(&e, Error::NotFound));
        if now(&e) >= offer.until {
            fail(&e, Error::DeadlinePassed);
        }
        Self::settle_offer(&e, &player, offer, yes);
    }
    /// Passes on an offer nobody answered in time. Anyone can call it.
    pub fn expire_offer(e: Env, player: Address) {
        let offer: Offer =
            get(&e, &Key::Offer(player.clone())).unwrap_or_else(|| fail(&e, Error::NotFound));
        if now(&e) < offer.until {
            fail(&e, Error::TooEarly);
        }
        Self::settle_offer(&e, &player, offer, false);
    }
    fn settle_offer(e: &Env, player: &Address, offer: Offer, yes: bool) {
        let rules: Rules = inst(e, &Key::Rules);
        e.storage().persistent().remove(&Key::Offer(player.clone()));
        Answered {
            player: player.clone(),
            yes,
        }
        .publish(e);
        if yes {
            let key = Key::Member(player.clone());
            let mut m: Member = get(e, &key).unwrap();
            m.fate = Fate::Up;
            m.division = CHAMPIONSHIP;
            set(e, &key, &m);
            Promoted {
                player: player.clone(),
                season: offer.season,
                division: CHAMPIONSHIP,
            }
            .publish(e);
        }
        if yes || !offer_next(e, &rules, offer.season, offer.pool) {
            let mut p = progress(e, &rules, offer.season);
            p.offers -= 1;
            set(e, &Key::Progress(offer.season), &p);
        }
    }

    /// Builds the next season's divisions, top down. Returns true when everyone has a place.
    pub fn move_managers(e: Env, season: u32) -> bool {
        let rules: Rules = inst(&e, &Key::Rules);
        let mut p = progress(&e, &rules, season);
        if p.moved {
            return true;
        }
        let clock = registry(&e).clock();
        // Open offers get until a day before the next season.
        let late = now(&e) + clock.length / 7 >= clock.deadline(clock.first(season + 1));
        if !all_finished(&e, &rules, season, &p) || (p.offers > 0 && !late) {
            fail(&e, Error::TooEarly);
        }
        let mut left = BATCH;
        while left > 0 && p.division <= rules.bottom {
            let d = p.division;
            if !p.filling {
                if p.at == count(&e, season, d) {
                    (p.filling, p.at) = (true, 0);
                    continue;
                }
                let player: Address = get(&e, &Key::Slot(season, d, p.at)).unwrap();
                p.at += 1;
                left -= 1;
                let m: Member = get(&e, &Key::Member(player.clone())).unwrap();
                // Already moved up, or gone to the other network.
                if m.season != season || m.division != d || m.fate == Fate::Up {
                    continue;
                }
                let to = if m.fate == Fate::Down { d + 1 } else { d };
                if to > rules.bottom {
                    set(
                        &e,
                        &Key::Member(player),
                        &Member {
                            division: to,
                            season: season + 1,
                            league: None,
                            ..m
                        },
                    );
                } else {
                    enter(&e, &rules, &player, season + 1, to, m.joined);
                }
            } else {
                // Seats still empty here go to the best finishers below.
                let first = season == 1 && rules.bottom == DIVISION_4;
                let from = if first { DIVISION_4 } else { d + 1 };
                let list: Vec<Candidate> = if d == rules.bottom {
                    Vec::new(&e)
                } else {
                    get(&e, &Key::Candidates(season, from)).unwrap_or(Vec::new(&e))
                };
                let n = count(&e, season, DIVISION_4);
                let high = percent(n, FIRST_SEASON[0]).min(FIRST_CHAMPIONSHIP)
                    + percent(n, FIRST_SEASON[1]);
                let end = match (first, d) {
                    (true, DIVISION_2) => high,
                    (true, DIVISION_3) => high + percent(n, FIRST_SEASON[2]),
                    _ => u32::MAX,
                };
                let free = seats(&rules, d) > count(&e, season + 1, d);
                if !free || p.at >= list.len().min(end) {
                    (p.division, p.filling, p.at) = (d + 1, false, 0);
                    continue;
                }
                let player = list.get_unchecked(p.at).1;
                p.at += 1;
                left -= 1;
                let m: Member = get(&e, &Key::Member(player.clone())).unwrap();
                if m.season == season && m.fate != Fate::Up {
                    enter(&e, &rules, &player, season + 1, d, m.joined);
                    Promoted {
                        player,
                        season,
                        division: d,
                    }
                    .publish(&e);
                }
            }
        }
        p.moved = p.division > rules.bottom;
        set(&e, &Key::Progress(season), &p);
        p.moved
    }

    /// Draws a season's leagues at random, from the prices that ended the one before.
    pub fn draw_leagues(e: Env, season: u32) -> bool {
        let rules: Rules = inst(&e, &Key::Rules);
        let mut p = progress(&e, &rules, season);
        if p.drawn {
            return true;
        }
        if !progress(&e, &rules, season - 1).moved {
            fail(&e, Error::TooEarly);
        }
        let r = registry(&e);
        let clock = r.clock();
        let end = clock.first(season - 1) + clock.count(season - 1);
        // The closing prices alone could be steered by whoever takes the snapshot, so the network's
        // own randomness at the first batch is mixed in, and kept for every batch after.
        let key = Key::Seed(season);
        let seed: BytesN<32> = match e.storage().persistent().get(&key) {
            Some(s) => s,
            None => {
                let prices = PricesClient::new(&e, &r.address(&Role::Prices)).price_at(&end);
                let mixed: BytesN<32> = e.crypto().sha256(&(prices, e.prng().gen::<u64>()).to_xdr(&e)).into();
                e.storage().persistent().set(&key, &mixed);
                e.storage().persistent().extend_ttl(&key, TTL_LOW, TTL_HIGH);
                mixed
            }
        };
        let mut left = BATCH;
        while left > 0 && p.draw_division <= rules.bottom {
            let (d, i) = (p.draw_division, p.draw_at);
            let n = count(&e, season, d);
            if i == n {
                (p.draw_division, p.draw_at) = (d + 1, 0);
                continue;
            }
            let hash = e
                .crypto()
                .sha256(&(seed.clone(), season, d, i).to_xdr(&e))
                .to_array();
            let j =
                i + (u64::from_be_bytes(core::array::from_fn(|k| hash[k])) % (n - i) as u64) as u32;
            let (a, b) = (Key::Slot(season, d, i), Key::Slot(season, d, j));
            let (x, y): (Address, Address) = (get(&e, &a).unwrap(), get(&e, &b).unwrap());
            set(&e, &a, &y);
            set(&e, &b, &x);
            let key = Key::Member(y.clone());
            let mut m: Member = get(&e, &key).unwrap();
            m.league = Some(place(&e, &rules, &y, season, d, i, m.joined, 0));
            set(&e, &key, &m);
            p.draw_at += 1;
            left -= 1;
        }
        p.drawn = p.draw_division > rules.bottom;
        set(&e, &Key::Progress(season), &p);
        if p.drawn {
            SeasonStarted { season }.publish(&e);
        }
        p.drawn
    }

    /// Takes in a manager from the other network. One pass moves one manager, once.
    pub fn admit(e: Env, pass: Pass, signature: BytesN<64>) {
        let rules: Rules = inst(&e, &Key::Rules);
        let message = (e.current_contract_address(), pass.clone()).to_xdr(&e);
        e.crypto()
            .ed25519_verify(&inst(&e, &Key::Signer), &message, &signature);
        let used = Key::Used(e.crypto().sha256(&message).into());
        if get::<bool>(&e, &used).is_some() {
            fail(&e, Error::PassUsed);
        }
        let Pass {
            player,
            season,
            division,
            ..
        } = pass.clone();
        if division != CHAMPIONSHIP.max(rules.top) || progress(&e, &rules, season).drawn {
            fail(&e, Error::BadPass);
        }
        let mut to = division;
        while count(&e, season, to) >= seats(&rules, to) {
            to += 1;
            if to > rules.bottom {
                fail(&e, Error::LeagueFull);
            }
        }
        set(&e, &used, &true);
        let before: Option<Member> = get(&e, &Key::Member(player.clone()));
        let joined = before.map_or_else(
            || e.storage().instance().get(&Key::Joined).unwrap_or(0),
            |m| m.joined,
        );
        e.storage().instance().set(
            &Key::Joined,
            &(joined + 1).max(e.storage().instance().get(&Key::Joined).unwrap_or(0)),
        );
        enter(&e, &rules, &player, season, to, joined);
        Admitted { player, pass }.publish(&e);
    }

    // Mini-leagues.

    pub fn create_mini(e: Env, player: Address, name: String) -> Symbol {
        player.require_auth();
        if !(3..=24).contains(&name.len()) {
            fail(&e, Error::BadName);
        }
        let mut letters = [0u8; 6];
        // Not random: a transaction has to name the entry it will write before it runs.
        let seed = e
            .crypto()
            .sha256(&(player.clone(), name.clone()).to_xdr(&e))
            .to_array();
        for (l, n) in letters.iter_mut().zip(seed) {
            // No I or O, which look like 1 and 0.
            *l = b"ABCDEFGHJKLMNPQRSTUVWXYZ"[n as usize % 24];
        }
        let code = Symbol::new(&e, core::str::from_utf8(&letters).unwrap());
        let key = Key::Mini(code.clone());
        if get::<Mini>(&e, &key).is_some() {
            fail(&e, Error::AlreadyDone);
        }
        set(
            &e,
            &key,
            &Mini {
                name,
                owner: player.clone(),
                members: Vec::new(&e),
            },
        );
        add_to_mini(&e, player, code.clone());
        code
    }
    pub fn join_mini(e: Env, player: Address, code: Symbol) {
        player.require_auth();
        add_to_mini(&e, player, code);
    }
    pub fn leave_mini(e: Env, player: Address, code: Symbol) {
        player.require_auth();
        let (key, mine) = (Key::Mini(code.clone()), Key::Minis(player.clone()));
        let mut m: Mini = get(&e, &key).unwrap_or_else(|| fail(&e, Error::NotFound));
        let mut list: Vec<Symbol> = get(&e, &mine).unwrap_or(Vec::new(&e));
        if let (Some(i), Some(j)) = (
            m.members.first_index_of(&player),
            list.first_index_of(&code),
        ) {
            m.members.remove(i);
            list.remove(j);
            set(&e, &key, &m);
            set(&e, &mine, &list);
        }
    }
    pub fn mini(e: Env, code: Symbol) -> Option<Mini> {
        get(&e, &Key::Mini(code))
    }
    pub fn minis(e: Env, player: Address) -> Vec<Symbol> {
        get(&e, &Key::Minis(player)).unwrap_or(Vec::new(&e))
    }

    // Reading.

    pub fn rules(e: Env) -> Rules {
        inst(&e, &Key::Rules)
    }
    pub fn standing(e: Env, league: LeagueId) -> Option<Table> {
        get(&e, &Key::Table(league))
    }
    pub fn player_state(e: Env, player: Address) -> Option<Member> {
        get(&e, &Key::Member(player))
    }
    pub fn offer(e: Env, player: Address) -> Option<Offer> {
        get(&e, &Key::Offer(player))
    }
    pub fn season_state(e: Env, season: u32) -> Progress {
        progress(&e, &inst(&e, &Key::Rules), season)
    }
    /// Managers in a division for a season.
    pub fn managers(e: Env, season: u32, division: u32) -> u32 {
        count(&e, season, division)
    }
    pub fn division(e: Env, player: Address) -> Option<u32> {
        get::<Member>(&e, &Key::Member(player)).map(|m| m.division)
    }
    pub fn house(e: Env) -> Vec<Address> {
        inst(&e, &Key::House)
    }
    pub fn is_house(e: Env, player: Address) -> bool {
        inst::<Vec<Address>>(&e, &Key::House).contains(&player)
    }
    pub fn gameweek_info(e: Env, season: u32, gameweek: u32) -> GameweekInfo {
        let r = registry(&e);
        let clock = r.clock();
        let g = clock.first(season) + gameweek;
        let priced = PricesClient::new(&e, &r.address(&Role::Prices))
            .price_at(&g)
            .is_some();
        GameweekInfo {
            gameweek: g,
            opens: clock.deadline(g),
            closes: clock.deadline(g + 1),
            priced,
        }
    }
}
