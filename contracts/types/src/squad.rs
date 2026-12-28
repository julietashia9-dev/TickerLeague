use crate::{ASSETS, BPS, DIVISION_3, USDC};
use soroban_sdk::{contracttype, Vec};

pub const SQUAD: u32 = 7;
pub const STARTERS: u32 = 5;
pub const BENCH: u32 = SQUAD - STARTERS;
/// Shares are counted in tenths of the squad's money.
pub const SHARES: u32 = 10;
pub const MAX_SHARE: u32 = 4;

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Chip {
    None = 0,
    BenchBoost = 1,
    FreeHit = 2,
    TripleCaptain = 3,
    Wildcard = 4,
}

impl Chip {
    /// Bench Boost and Free Hit open in Division 4, the other two in Division 3.
    pub fn open_in(self, division: u32) -> bool {
        !matches!(self, Chip::TripleCaptain | Chip::Wildcard) || division <= DIVISION_3
    }
}

/// A squad as its manager seals it. `shares` lines up with `starters`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Squad {
    pub starters: Vec<u32>,
    pub shares: Vec<u32>,
    pub bench: Vec<u32>,
    pub captain: u32,
    pub vice: u32,
    pub chip: Chip,
}

/// The rule a squad broke.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Rule {
    Size = 1,
    UnknownAsset = 2,
    Repeated = 3,
    OneKeeper = 4,
    Shares = 5,
    Captain = 6,
    ChipClosed = 7,
    ChipUsed = 8,
    NoDefender = 9,
}

pub fn is_keeper(asset: u32) -> bool {
    asset < 2
}

pub fn is_defender(asset: u32) -> bool {
    asset == 2 || asset == 3
}

impl Squad {
    pub fn check(&self) -> Result<(), Rule> {
        if self.starters.len() != STARTERS
            || self.bench.len() != BENCH
            || self.shares.len() != STARTERS
        {
            return Err(Rule::Size);
        }
        let mut seen = 0u32;
        for a in self.starters.iter().chain(self.bench.iter()) {
            if a >= ASSETS {
                return Err(Rule::UnknownAsset);
            }
            if seen & (1 << a) != 0 {
                return Err(Rule::Repeated);
            }
            seen |= 1 << a;
        }
        if self.starters.iter().filter(|a| is_keeper(*a)).count() != 1 {
            return Err(Rule::OneKeeper);
        }
        // With one keeper and only two defenders to pick, at least two others always start.
        if !self.starters.iter().any(is_defender) {
            return Err(Rule::NoDefender);
        }
        if self.shares.iter().any(|s| s == 0 || s > MAX_SHARE)
            || self.shares.iter().sum::<u32>() != SHARES
        {
            return Err(Rule::Shares);
        }
        if self.captain == self.vice
            || !self.starters.contains(self.captain)
            || !self.starters.contains(self.vice)
        {
            return Err(Rule::Captain);
        }
        Ok(())
    }

    /// New assets in the starting five compared with an earlier squad.
    pub fn transfers_from(&self, before: &Squad) -> u32 {
        self.starters
            .iter()
            .filter(|a| !before.starters.contains(*a))
            .count() as u32
    }

    /// The five that really play, once assets that can't are replaced from the bench.
    /// `playable` has one bit per asset.
    pub fn line_up(&self, playable: u32) -> LineUp {
        let ok = |a: u32| playable & (1 << a) != 0;
        let mut out = LineUp {
            asset: [None; 5],
            share: [0; 5],
            bench: [None; 2],
            captain: None,
        };
        let mut used = [false; 2];
        for i in 0..STARTERS {
            let starter = self.starters.get_unchecked(i);
            out.share[i as usize] = self.shares.get_unchecked(i);
            out.asset[i as usize] = if ok(starter) {
                Some(starter)
            } else {
                // A keeper is only replaced by the other keeper, and a keeper never plays outfield.
                (0..BENCH).find_map(|b| {
                    let a = self.bench.get_unchecked(b);
                    (!used[b as usize] && ok(a) && is_keeper(a) == is_keeper(starter)).then(|| {
                        used[b as usize] = true;
                        a
                    })
                })
            };
        }
        for b in 0..BENCH {
            let a = self.bench.get_unchecked(b);
            if !used[b as usize] && ok(a) {
                out.bench[b as usize] = Some(a);
            }
        }
        out.captain = [self.captain, self.vice].into_iter().find(|a| ok(*a));
        out
    }
}

/// A squad after bench replacements. An empty place holds its share in USDC and scores nothing.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LineUp {
    pub asset: [Option<u32>; 5],
    pub share: [u32; 5],
    pub bench: [Option<u32>; 2],
    pub captain: Option<u32>,
}

impl LineUp {
    /// How the money is split, in basis points per asset.
    pub fn split(&self) -> [i128; ASSETS as usize] {
        let mut out = [0; ASSETS as usize];
        for (a, s) in self.asset.iter().zip(self.share) {
            out[a.unwrap_or(USDC) as usize] += s as i128 * BPS / SHARES as i128;
        }
        out
    }
}
