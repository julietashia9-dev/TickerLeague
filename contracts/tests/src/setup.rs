use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
    token::StellarAssetClient,
    vec, Address, BytesN, Env, String, Vec,
};
use types::*;

pub const WEEK: u64 = 604_800;
pub const BASE: u64 = 1_000_000_000;
pub const D: i128 = 10_000_000; // one dollar
/// Built by `stellar contract build`, which has to run before these tests.
pub const VAULT: &[u8] = include_bytes!("../../target/wasm32v1-none/release/vault.wasm");
/// Dollar side of each asset's Aquarius pool, December 2026.
pub const DEPTHS: [i128; 8] = [
    0, 4_014_000, 1_022_000, 1_100_000, 263_000, 1_115_000, 1_632_000, 2_478_000,
];

pub struct World<'a> {
    pub e: Env,
    pub admin: Address,
    pub tokens: std::vec::Vec<Address>,
    pub registry: registry::RegistryContractClient<'a>,
    pub prices: prices::PricesContractClient<'a>,
    pub squads: squads::SquadsContractClient<'a>,
    pub kickoff: kickoff::KickoffContractClient<'a>,
    pub league: league::LeagueContractClient<'a>,
    pub market: market::MarketContractClient<'a>,
    pub now: [i128; 8],
    pub signer: ed25519::Key,
}

pub mod ed25519 {
    use soroban_sdk::{BytesN, Env};
    /// A signing key for passes.
    pub struct Key(pub ed25519_dalek::SigningKey);
    impl Key {
        pub fn new() -> Self {
            Key(ed25519_dalek::SigningKey::from_bytes(&[7; 32]))
        }
        pub fn public(&self, e: &Env) -> BytesN<32> {
            BytesN::from_array(e, &self.0.verifying_key().to_bytes())
        }
        pub fn sign(&self, e: &Env, message: &soroban_sdk::Bytes) -> BytesN<64> {
            use ed25519_dalek::Signer;
            BytesN::from_array(
                e,
                &self
                    .0
                    .sign(&message.iter().collect::<std::vec::Vec<u8>>())
                    .to_bytes(),
            )
        }
    }
}

pub fn low_rules(e: &Env) -> league::Rules {
    rules(e, 2, 4, vec![e, 4, 8, 0])
}
pub fn high_rules(e: &Env) -> league::Rules {
    rules(e, 0, 1, vec![e, 1, 2])
}
fn rules(_e: &Env, top: u32, bottom: u32, leagues: Vec<u32>) -> league::Rules {
    league::Rules {
        top,
        bottom,
        leagues,
        size: 20,
        up: 3,
        down: 6,
        min_weeks: 3,
        lowest: 10,
        offer_time: 3 * 86_400,
    }
}

impl World<'_> {
    pub fn new(real: bool) -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.mock_all_auths();
        e.cost_estimate().budget().reset_unlimited();
        e.ledger().with_mut(|l| {
            l.timestamp = BASE + 60;
            l.sequence_number = 1_000;
            l.min_persistent_entry_ttl = 1_000_000;
            l.min_temp_entry_ttl = 1_000_000;
            l.max_entry_ttl = 10_000_000;
        });
        Self::on(e, real)
    }

    /// Puts up a full set of contracts. `real` uses the main network's settings.
    pub fn on(e: Env, real: bool) -> Self {
        let admin = Address::generate(&e);
        let signer = ed25519::Key::new();
        let clock = Clock {
            base: BASE,
            length: WEEK,
            preseason: 1,
            weeks: 4,
        };
        let mut first = Vec::new(&e);
        let mut tokens = std::vec::Vec::new();
        for (i, code) in [
            "USDC", "PYUSD", "USDY", "TESOURO", "EURC", "CETES", "XLM", "SolvBTC",
        ]
        .iter()
        .enumerate()
        {
            let token = e
                .register_stellar_asset_contract_v2(Address::generate(&e))
                .address();
            let asset = Asset {
                code: String::from_str(&e, code),
                token: token.clone(),
                decimals: 7,
                frozen: false,
            };
            first.push_back(registry::Change::Asset(i as u32, asset));
            tokens.push(token);
        }
        let real_only = |x: i128| if real { x } else { 0 };
        for (k, v) in [
            (Setting::MinAmount, 10 * D),
            (Setting::SeasonStake, if real { 0 } else { 1_000 * D }),
            (Setting::OwnMoney, real_only(50 * D)),
            (Setting::OwnShare, real_only(500)),
            (Setting::RatePremier, 2_000),
            (Setting::RateChampionship, 1_000),
            (Setting::RateDivision2, 500),
            (Setting::BehindPremier, real_only(10_000 * D)),
            (Setting::BehindChampionship, real_only(5_000 * D)),
            (Setting::BehindDivision2, real_only(2_500 * D)),
            (Setting::AccountLimit, real_only(500 * D)),
            (Setting::LossGuard, 100),
            (Setting::LossGuardBitcoin, 200),
            (Setting::RevealWait, 86_400),
        ] {
            first.push_back(registry::Change::Setting(k, v));
        }
        let wait = if real { 172_800u64 } else { 0 };
        let r = e.register(
            registry::RegistryContract,
            (admin.clone(), admin.clone(), wait, clock, first),
        );
        let p = e.register(
            prices::PricesContract,
            (
                admin.clone(),
                r.clone(),
                wait,
                Vec::<prices::Source>::new(&e),
            ),
        );
        let s = e.register(squads::SquadsContract, (r.clone(), signer.public(&e)));
        let k = e.register(kickoff::KickoffContract, (r.clone(),));
        let depths = Vec::from_array(&e, DEPTHS.map(|x| x * D));
        let m = e.register(market::MarketContract, (r.clone(), depths));
        let rules = if real { high_rules(&e) } else { low_rules(&e) };
        let l = e.register(
            league::LeagueContract,
            (
                admin.clone(),
                admin.clone(),
                r.clone(),
                signer.public(&e),
                rules,
            ),
        );
        let registry = registry::RegistryContractClient::new(&e, &r);
        for (role, a) in [
            (Role::League, &l),
            (Role::Squads, &s),
            (Role::Prices, &p),
            (Role::Kickoff, &k),
            (Role::Market, &m),
            (Role::Mirror, &admin),
        ] {
            registry.fill_role(&role, a);
        }
        for t in &tokens {
            StellarAssetClient::new(&e, t).set_admin(&m);
        }
        registry.publish_version(
            &String::from_str(&e, "v1"),
            &e.deployer().upload_contract_wasm(VAULT),
        );
        let one = PRICE_ONE;
        let w = World {
            admin,
            tokens,
            registry,
            prices: prices::PricesContractClient::new(&e, &p),
            squads: squads::SquadsContractClient::new(&e, &s),
            kickoff: kickoff::KickoffContractClient::new(&e, &k),
            league: league::LeagueContractClient::new(&e, &l),
            market: market::MarketContractClient::new(&e, &m),
            now: [
                one,
                one,
                one * 11 / 10,
                one * 105 / 100,
                one * 117 / 100,
                one * 6 / 100,
                one * 11 / 100,
                one * 50_000,
            ],
            signer,
            e,
        };
        w.push();
        w
    }

    pub fn push(&self) {
        let v = Vec::from_array(&self.e, self.now);
        self.prices.push_mirror(&v, &v, &1);
    }
    pub fn set_time(&self, t: u64) {
        self.e.ledger().with_mut(|l| {
            l.sequence_number += 1;
            l.timestamp = t;
        });
    }
    /// Goes to a gameweek's deadline with prices moved by some hundredths of a percent.
    pub fn deadline(&mut self, gameweek: u32, moves: [i128; 8]) {
        self.set_time(BASE + gameweek as u64 * WEEK + 5);
        self.move_prices(moves);
        self.prices.snapshot(&gameweek);
    }
    pub fn move_prices(&mut self, moves: [i128; 8]) {
        for (p, m) in self.now.iter_mut().zip(moves) {
            *p += *p * m / BPS;
        }
        self.e.ledger().with_mut(|l| l.sequence_number += 1);
        self.push();
    }
    pub fn player(&self, n: u32) -> Address {
        let p = Address::generate(&self.e);
        let name = std::format!("Player{n}");
        self.registry
            .register_player(&p, &String::from_str(&self.e, &name), &1);
        p
    }
    pub fn vault(&self, owner: &Address) -> vault::VaultContractClient<'static> {
        // The client only borrows the environment, which the world keeps alive.
        let e: &'static Env = std::boxed::Box::leak(std::boxed::Box::new(self.e.clone()));
        vault::VaultContractClient::new(e, &self.registry.vault_of(owner).unwrap())
    }
    /// A player with a vault holding cash.
    pub fn funded(&self, n: u32, dollars: i128) -> (Address, vault::VaultContractClient<'static>) {
        let p = self.player(n);
        self.registry.open_vault(&p);
        let v = self.vault(&p);
        self.mint(0, &v.address, dollars * D);
        (p, v)
    }
    pub fn mint(&self, asset: usize, to: &Address, amount: i128) {
        self.e.mock_all_auths();
        StellarAssetClient::new(&self.e, &self.tokens[asset]).mint(to, &amount);
    }
    pub fn squad(&self, five: [(u32, u32); 5], bench: [u32; 2], captain: u32, vice: u32) -> Squad {
        Squad {
            starters: Vec::from_array(&self.e, five.map(|x| x.0)),
            shares: Vec::from_array(&self.e, five.map(|x| x.1)),
            bench: Vec::from_array(&self.e, bench),
            captain,
            vice,
            chip: Chip::None,
        }
    }
    pub fn balanced(&self) -> Squad {
        self.squad([(0, 2), (3, 2), (4, 1), (5, 2), (7, 3)], [2, 6], 7, 3)
    }
    pub fn salt(&self) -> BytesN<32> {
        BytesN::from_array(&self.e, &[9; 32])
    }
    pub fn seal(&self, p: &Address, gameweek: u32, s: &Squad) {
        let f = self.squads.fingerprint(p, &gameweek, s, &self.salt());
        self.squads
            .seal(p, &gameweek, &f, &soroban_sdk::Bytes::new(&self.e));
    }
    pub fn pot(&self, owner: &Address, pot: u32) -> kickoff::PotId {
        kickoff::PotId {
            owner: owner.clone(),
            pot,
        }
    }
}
