//! The real-money contracts against a saved copy of the main network: Aquarius's own router and
//! pools, RedStone, Reflector and the real tokens. `worker/scripts/copy-mainnet.ts` makes the copy.
use crate::setup::{ed25519, high_rules, D, VAULT, WEEK};
use soroban_sdk::{
    testutils::{
        Address as _, EnvTestConfig, HostError, Ledger, LedgerInfo, SnapshotSource,
        SnapshotSourceInput,
    },
    token::TokenClient,
    vec,
    xdr::{LedgerEntry, LedgerEntryData, LedgerEntryExt, LedgerKey, Limits, ReadXdr, ToXdr},
    Address, BytesN, Env, String, Symbol, Vec,
};
use std::{collections::BTreeMap, rc::Rc};
use types::*;

type Hop = (&'static str, &'static str, [&'static str; 2]);
/// Code, token, decimals, RedStone feed, second check (a pool, or a Reflector symbol) and route.
type Listed = (
    &'static str,
    &'static str,
    u32,
    &'static str,
    Result<&'static str, &'static str>,
    &'static [Hop],
);
/// As in `web/src/config/mainnet.json`.
#[rustfmt::skip]
const ASSETS: [Listed; 8] = [
    ("USDC", "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", 7, "USDC", Err("USDC"), &[]),
    ("PYUSD", "CCCRWH6Q3FNP3I2I57BDLM5AFAT7O6OF6GKQOC6SSJNDAVRZ57SPHGU2", 7, "PYUSD", Ok("CDMH535JSD224YXPET3B4SJOLXTQQ24GRSCWACGYBKSH2DKFJYWI7SUW"), &[("CDMH535JSD224YXPET3B4SJOLXTQQ24GRSCWACGYBKSH2DKFJYWI7SUW", "766a7450f7311b888ad3ae2f3bbe455d5507c308a9ed6353cc1b9b80e9372924", ["CCCRWH6Q3FNP3I2I57BDLM5AFAT7O6OF6GKQOC6SSJNDAVRZ57SPHGU2", "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"])]),
    ("USDY", "CB3YA656OYIHU57657I5KGSBRHE5I3OZU4VFC22PYAOANFZHEWNYGAGP", 7, "USDY_FUNDAMENTAL/USD", Ok("CAFHLHGZXOVNCGFJ7DOXL7JDNMBCEZKDI3LS5NRQH3GXC7CSIMQZHUSM"), &[("CAFHLHGZXOVNCGFJ7DOXL7JDNMBCEZKDI3LS5NRQH3GXC7CSIMQZHUSM", "b2e02fcfca6c96f8ad5cbd84e7784a777b36d9c96a2459402c4f458462aab7f0", ["CB3YA656OYIHU57657I5KGSBRHE5I3OZU4VFC22PYAOANFZHEWNYGAGP", "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"])]),
    ("TESOURO", "CD6M4R2322BYCY2LNWM74PEBQAQ63SA3DUJLI3L4225U4ZVCLMSCBCIS", 7, "TESOURO", Ok("CDPF7GMA3OLVUBLEVKNKXKEFSS3EQAXN75RHT7DR4SYIHFS5LH5JOTD7"), &[("CDPF7GMA3OLVUBLEVKNKXKEFSS3EQAXN75RHT7DR4SYIHFS5LH5JOTD7", "9ac7a9cde23ac2ada11105eeaa42e43c2ea8332ca0aa8f41f58d7160274d718e", ["CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", "CD6M4R2322BYCY2LNWM74PEBQAQ63SA3DUJLI3L4225U4ZVCLMSCBCIS"])]),
    ("EURC", "CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV", 7, "EUROC", Err("EURC"), &[("CB37QM6EHVBDDNK7MAVQESV7WPLKV6G36TR7MHAOYWPZXLPQUWSDOK4E", "9ac7a9cde23ac2ada11105eeaa42e43c2ea8332ca0aa8f41f58d7160274d718e", ["CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", "CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV"])]),
    ("CETES", "CAL6ER2TI6CTRAY6BFXWNWA7WTYXUXTQCHUBCIBU5O6KM3HJFG6Z6VXV", 7, "CETES", Ok("CCKGQSQG5JLZBMYMB4HT6M4H7FUC3NK5C75MIHN6627LRAY5B2SYL2AD"), &[("CCKGQSQG5JLZBMYMB4HT6M4H7FUC3NK5C75MIHN6627LRAY5B2SYL2AD", "b2e02fcfca6c96f8ad5cbd84e7784a777b36d9c96a2459402c4f458462aab7f0", ["CAL6ER2TI6CTRAY6BFXWNWA7WTYXUXTQCHUBCIBU5O6KM3HJFG6Z6VXV", "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"])]),
    ("XLM", "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", 7, "XLM", Err("XLM"), &[("CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE", "b2e02fcfca6c96f8ad5cbd84e7784a777b36d9c96a2459402c4f458462aab7f0", ["CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"])]),
    ("SolvBTC", "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN", 8, "SolvBTC_FUNDAMENTAL/USD", Err("BTC"), &[("CD2O2B6PWKXDVFXMHXHQMF25C4TWOSQAENA7DNFR5G27F5CHJ7AJP5F6", "b2e02fcfca6c96f8ad5cbd84e7784a777b36d9c96a2459402c4f458462aab7f0", ["CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN"]), ("CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE", "b2e02fcfca6c96f8ad5cbd84e7784a777b36d9c96a2459402c4f458462aab7f0", ["CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"])]),
];
const REDSTONE: &str = "CA526Y2NQWGWVVQ7RFFPGAZMU66PSYJ3UC2MTVAV4ZU7OM5BOPHDXUSG";
const REFLECTOR: &str = "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN";
const ROUTER: &str = "CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK";

struct Saved(BTreeMap<LedgerKey, (Rc<LedgerEntry>, Option<u32>)>);
impl SnapshotSource for Saved {
    fn get(
        &self,
        key: &Rc<LedgerKey>,
    ) -> Result<Option<(Rc<LedgerEntry>, Option<u32>)>, HostError> {
        Ok(self.0.get(key).cloned())
    }
}

fn mainnet() -> Env {
    let mut lines = include_str!("../data/mainnet.txt").lines();
    let (ledger, time) = lines.next().unwrap().split_once(' ').unwrap();
    let entries = lines.map(|l| {
        let (until, data) = l.split_once(' ').unwrap();
        let data = LedgerEntryData::from_xdr_base64(data, Limits::none()).unwrap();
        let entry = LedgerEntry {
            last_modified_ledger_seq: 1,
            data,
            ext: LedgerEntryExt::V0,
        };
        (
            entry.to_key(),
            (Rc::new(entry), until.parse().ok().filter(|u| *u > 0)),
        )
    });
    let mut e = Env::from_ledger_snapshot(SnapshotSourceInput {
        source: Rc::new(Saved(entries.collect())),
        ledger_info: Some(LedgerInfo {
            protocol_version: Env::default().ledger().get().protocol_version,
            sequence_number: ledger.parse().unwrap(),
            timestamp: time.parse().unwrap(),
            network_id: Env::default().ledger().get().network_id,
            base_reserve: 5_000_000,
            min_persistent_entry_ttl: 2_000_000,
            min_temp_entry_ttl: 17_280,
            max_entry_ttl: 3_110_400,
        }),
        snapshot: None,
    });
    e.set_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.mock_all_auths();
    e.cost_estimate().budget().reset_unlimited();
    e
}

fn at(e: &Env, a: &str) -> Address {
    Address::from_str(e, a)
}
fn hex(e: &Env, s: &str) -> BytesN<32> {
    BytesN::from_array(
        e,
        &core::array::from_fn(|i| u8::from_str_radix(&s[2 * i..2 * i + 2], 16).unwrap()),
    )
}

struct Real {
    e: Env,
    registry: Address,
    prices: Address,
    squads: Address,
    kickoff: Address,
    market: Address,
    league: Address,
    signer: ed25519::Key,
}

/// Puts the real-money contracts up beside the saved ones. `week` is a gameweek's length in seconds.
fn real(week: u64) -> Real {
    let e = mainnet();
    let admin = Address::generate(&e);
    let mut first = Vec::new(&e);
    let mut sources = Vec::new(&e);
    let mut routes = Vec::new(&e);
    for (i, (code, token, decimals, feed, check, route)) in ASSETS.into_iter().enumerate() {
        let (name, token) = (token, at(&e, token));
        first.push_back(registry::Change::Asset(
            i as u32,
            Asset {
                code: String::from_str(&e, code),
                token: token.clone(),
                decimals,
                frozen: false,
            },
        ));
        let check = match check {
            Ok(pool) => {
                // Which side of its pool the asset is on, and the dollar on the other.
                let mine = u32::from(route[0].2[1] == name);
                prices::Check::Pool(at(&e, pool), mine, 1 - mine)
            }
            Err(symbol) => prices::Check::Reflector(at(&e, REFLECTOR), Symbol::new(&e, symbol)),
        };
        sources.push_back(prices::Source {
            redstone: at(&e, REDSTONE),
            feed: String::from_str(&e, feed),
            check,
        });
        let mut hops = Vec::new(&e);
        for (pool, index, tokens) in route {
            hops.push_back(market_main::Hop {
                pool: at(&e, pool),
                index: hex(&e, index),
                tokens: Vec::from_array(&e, tokens.map(|t| at(&e, t))),
            });
        }
        if !hops.is_empty() {
            routes.push_back((token, hops));
        }
    }
    for (k, v) in [
        (Setting::MinAmount, 10 * D),
        (Setting::SeasonStake, 0),
        (Setting::OwnMoney, 50 * D),
        (Setting::OwnShare, 500),
        (Setting::RatePremier, 2_000),
        (Setting::RateChampionship, 1_000),
        (Setting::RateDivision2, 500),
        (Setting::BehindPremier, 10_000 * D),
        (Setting::BehindChampionship, 5_000 * D),
        (Setting::BehindDivision2, 2_500 * D),
        (Setting::AccountLimit, 500 * D),
        (Setting::LossGuard, 100),
        (Setting::LossGuardBitcoin, 200),
        (Setting::WindowEvery, 21_600),
        (Setting::WindowLength, 3_600),
        (Setting::RevealWait, 86_400),
    ] {
        first.push_back(registry::Change::Setting(k, v));
    }
    let clock = Clock {
        base: e.ledger().timestamp() - 10,
        length: week,
        preseason: 1,
        weeks: 4,
    };
    let r = e.register(
        registry::RegistryContract,
        (admin.clone(), admin.clone(), 172_800u64, clock, first),
    );
    let signer = ed25519::Key::new();
    let key = signer.public(&e);
    let prices = e.register(
        prices::PricesContract,
        (admin.clone(), r.clone(), 172_800u64, sources),
    );
    let squads = e.register(squads::SquadsContract, (r.clone(), key.clone()));
    let kickoff = e.register(kickoff::KickoffContract, (r.clone(),));
    let market = e.register(
        market_main::MarketContract,
        (r.clone(), at(&e, ROUTER), routes),
    );
    let league = e.register(
        league::LeagueContract,
        (admin.clone(), admin.clone(), r.clone(), key, high_rules(&e)),
    );
    let registry = registry::RegistryContractClient::new(&e, &r);
    for (role, a) in [
        (Role::League, &league),
        (Role::Squads, &squads),
        (Role::Prices, &prices),
        (Role::Kickoff, &kickoff),
        (Role::Market, &market),
        (Role::Mirror, &admin),
    ] {
        registry.fill_role(&role, a);
    }
    registry.publish_version(
        &String::from_str(&e, "v1"),
        &e.deployer().upload_contract_wasm(VAULT),
    );
    Real {
        registry: r,
        prices,
        squads,
        kickoff,
        market,
        league,
        signer,
        e,
    }
}

#[test]
fn every_real_price_reads_and_agrees() {
    let w = real(WEEK);
    let set = prices::PricesContractClient::new(&w.e, &w.prices).guard_prices();
    for (i, a) in ASSETS.iter().enumerate() {
        assert!(
            set.prices.get_unchecked(i as u32) > 0,
            "{} has no price",
            a.0
        );
        assert!(set.ok & (1 << i) != 0, "{} is disputed", a.0);
    }
}

#[test]
fn a_real_squad_is_bought_and_sold_through_aquarius() {
    let w = real(WEEK);
    let e = &w.e;
    let registry = registry::RegistryContractClient::new(e, &w.registry);
    let market = market_main::MarketContractClient::new(e, &w.market);
    let usdc = TokenClient::new(e, &at(e, ASSETS[0].1));
    // Every asset both ways, so no route is left untried. The money comes from a pool, in this copy only.
    let bank = at(e, ASSETS[3].5[0].0);
    let kickoff = &w.kickoff;
    for a in &ASSETS[1..] {
        let token = TokenClient::new(e, &at(e, a.1));
        assert!(
            market.room(&usdc.address, &token.address) > 100 * D,
            "{}",
            a.0
        );
        usdc.transfer(&bank, &w.market, &(100 * D));
        let got = market.swap(&usdc.address, &token.address, &(100 * D), &0);
        assert_eq!(token.balance(kickoff), got);
        token.transfer(kickoff, &w.market, &got);
        let back = market.swap(&token.address, &usdc.address, &got, &0);
        assert!(
            back > 97 * D && back < 100 * D,
            "{} came back as {back}",
            a.0
        );
        usdc.transfer(kickoff, &bank, &back);
    }
    // And a whole squad through a vault, the way a player's money goes.
    let p = Address::generate(e);
    registry.register_player(&p, &String::from_str(e, "Player1"), &1);
    registry.open_vault(&p);
    let vault = vault::VaultContractClient::new(e, &registry.vault_of(&p).unwrap());
    usdc.transfer(&bank, &vault.address, &(500 * D));
    vault.assign(&0, &(500 * D));
    let squad = Squad {
        starters: vec![e, 0, 3, 4, 5, 7],
        shares: vec![e, 2, 2, 1, 2, 3],
        bench: vec![e, 2, 6],
        captain: 7,
        vice: 3,
        chip: Chip::None,
    };
    squads::SquadsContractClient::new(e, &w.squads).first(&p, &squad);
    let kick = kickoff::KickoffContractClient::new(e, kickoff);
    let pots = vec![
        e,
        kickoff::PotId {
            owner: p.clone(),
            pot: 0,
        },
    ];
    for _ in 0..6 {
        if kick.run(&p, &0, &pots) {
            break;
        }
        e.ledger().with_mut(|l| l.sequence_number += 1);
    }
    assert_eq!(vault.pot(&0).unwrap().matched, Some(0));
    let value = vault.value(&0);
    // Pools and feeds may differ by up to 1%, so a squad can be worth a little more than it cost.
    assert!(
        value > 495 * D && value < 505 * D,
        "500 dollars became {value}"
    );
}

impl Real {
    fn registry(&self) -> registry::RegistryContractClient<'_> {
        registry::RegistryContractClient::new(&self.e, &self.registry)
    }
    /// A player with real USDC in their vault. It comes from a pool, in this copy only.
    fn funded(&self, name: &str, dollars: i128) -> (Address, vault::VaultContractClient<'_>) {
        let p = Address::generate(&self.e);
        self.registry()
            .register_player(&p, &String::from_str(&self.e, name), &1);
        self.registry().open_vault(&p);
        let v = vault::VaultContractClient::new(&self.e, &self.registry().vault_of(&p).unwrap());
        self.usdc()
            .transfer(&at(&self.e, ASSETS[3].5[0].0), &v.address, &(dollars * D));
        (p, v)
    }
    fn usdc(&self) -> TokenClient<'_> {
        TokenClient::new(&self.e, &at(&self.e, ASSETS[0].1))
    }
    /// Runs the kickoff until every pot matches the manager's squad.
    fn kick(&self, manager: &Address, gameweek: u32, pots: &[(&Address, u32)]) {
        let k = kickoff::KickoffContractClient::new(&self.e, &self.kickoff);
        let mut all = Vec::new(&self.e);
        for (owner, pot) in pots {
            all.push_back(kickoff::PotId {
                owner: (*owner).clone(),
                pot: *pot,
            });
        }
        for _ in 0..8 {
            if k.run(manager, &gameweek, &all) {
                return;
            }
            self.e.ledger().with_mut(|l| l.sequence_number += 1);
        }
        panic!("the kickoff never finished");
    }
}

/// The whole real-money story: a promoted manager comes in on a pass, adds money, buys squads that
/// use all eight assets, is followed, plays a season, is paid, and everybody takes their money out.
#[test]
fn a_promoted_manager_plays_a_real_season() {
    // Short gameweeks, so the saved prices stay fresh to the end.
    let w = real(60);
    let e = &w.e;
    let league = league::LeagueContractClient::new(e, &w.league);
    let prices = prices::PricesContractClient::new(e, &w.prices);
    let squads = squads::SquadsContractClient::new(e, &w.squads);
    let clock = w.registry().clock();
    let later = |g: u32| {
        e.ledger().with_mut(|l| {
            l.timestamp = clock.deadline(g) + 5;
            l.sequence_number += 1;
        });
        prices.snapshot(&g);
    };
    prices.snapshot(&0);

    let (m, mv) = w.funded("Manager", 500);
    let ticket = league::Pass {
        player: m.clone(),
        season: 1,
        division: CHAMPIONSHIP,
        from: league::LeagueId {
            season: 0,
            division: 2,
            number: 0,
        },
        place: 1,
        proof: BytesN::from_array(e, &[1; 32]),
    };
    let sig = w
        .signer
        .sign(e, &(w.league.clone(), ticket.clone()).to_xdr(e));
    league.admit(&ticket, &sig);
    let squad = |starters: [u32; 5], bench: [u32; 2]| Squad {
        starters: Vec::from_array(e, starters),
        shares: vec![e, 2, 2, 2, 2, 2],
        bench: Vec::from_array(e, bench),
        captain: starters[4],
        vice: starters[3],
        chip: Chip::None,
    };
    squads.first(&m, &squad([0, 3, 4, 5, 7], [1, 6]));
    mv.assign(&0, &(400 * D));
    w.kick(&m, 0, &[(&m, 0)]);

    let (f, fv) = w.funded("Follower", 200);
    let pot = fv.follow(&m, &(200 * D), &vault::Mode::Auto, &0);
    w.kick(&m, 0, &[(&f, pot)]);

    // The other three assets come in with the second squad, which is sealed and opened.
    let salt = BytesN::from_array(e, &[9; 32]);
    let next = squad([1, 2, 5, 6, 7], [0, 4]);
    squads.seal(
        &m,
        &1,
        &squads.fingerprint(&m, &1, &next, &salt),
        &soroban_sdk::Bytes::new(e),
    );
    later(1);
    assert!(squads.reveal(&m, &1, &next, &salt));
    while !league.move_managers(&0) {}
    while !league.draw_leagues(&1) {}
    w.kick(&m, 1, &[(&m, 0), (&f, pot)]);
    for (v, id) in [(&mv, 0), (&fv, pot)] {
        let held = v.pot(&id).unwrap().holdings;
        assert!([1, 2, 5, 6, 7].iter().all(|i| held.get_unchecked(*i) > 0));
        assert!(v.value(&id) > v.pot(&id).unwrap().put_in * 98 / 100);
    }

    let id = league::LeagueId {
        season: 1,
        division: CHAMPIONSHIP,
        number: 0,
    };
    for g in 1..=4 {
        later(g + 1);
        league.score_league(&id, &g);
    }
    league.finish_league(&id);
    let row = league.standing(&id).unwrap().rows.get_unchecked(0);
    assert_eq!((row.player, row.weeks), (m.clone(), 4));

    // The cut is 10% of whatever the follower made, and nothing if they made nothing.
    // It comes from the pot's dollars first, then as a slice of everything else it holds.
    let set = prices.guard_prices().prices;
    let everything = || -> i128 {
        (0..8u32)
            .map(|i| {
                let a = &ASSETS[i as usize];
                let held = TokenClient::new(e, &at(e, a.1)).balance(&mv.address);
                value_of(held, set.get_unchecked(i), a.2)
            })
            .sum()
    };
    let (had, before) = (everything(), fv.pot(&pot).unwrap());
    let profit = (fv.value(&pot) - before.put_in).max(0);
    fv.settle_fee(&pot);
    let cut = everything() - had;
    assert!(
        (cut - profit / 10).abs() <= D / 100,
        "{cut} of a profit of {profit}"
    );

    fv.leave(&pot);
    mv.leave(&0);
    let k = kickoff::KickoffContractClient::new(e, &w.kickoff);
    // One at a time: two pots this full log more than one transaction may.
    for (owner, pot) in [(&f, pot), (&m, 0)] {
        let one = kickoff::PotId {
            owner: owner.clone(),
            pot,
        };
        while !k.sell(&vec![e, one.clone()]) {
            e.ledger().with_mut(|l| l.sequence_number += 1);
        }
    }
    for (v, put_in) in [(&fv, 200), (&mv, 500)] {
        let out = v.cash();
        assert!(
            out > put_in * D * 97 / 100,
            "{put_in} dollars came back as {out}"
        );
        let wallet = Address::generate(e);
        v.withdraw(&wallet, &out);
        assert_eq!((w.usdc().balance(&wallet), v.cash()), (out, 0));
    }
}
