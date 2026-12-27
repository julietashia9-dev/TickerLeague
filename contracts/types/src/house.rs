//! Made by scripts/build-replay.py. Don't edit by hand.
use crate::{Chip, Squad};
use soroban_sdk::{Env, Vec};

pub const HOUSE: u32 = 19;

/// Starters, shares in tenths, bench, captain and vice-captain.
type Recipe = ([u32; 5], [u32; 5], [u32; 2], u32, u32);
#[rustfmt::skip]
const RECIPES: [Recipe; HOUSE as usize] = [
    ([0, 2, 3, 4, 5], [2, 1, 1, 2, 4], [1, 7], 5, 4),
    ([1, 2, 3, 4, 5], [1, 1, 2, 3, 3], [0, 7], 5, 4),
    ([0, 2, 3, 4, 5], [3, 2, 2, 2, 1], [7, 1], 5, 4),
    ([0, 2, 3, 4, 5], [1, 2, 2, 2, 3], [7, 1], 5, 4),
    ([0, 3, 4, 5, 6], [1, 2, 2, 2, 3], [2, 7], 6, 5),
    ([1, 2, 4, 5, 6], [1, 1, 2, 3, 3], [0, 3], 6, 5),
    ([1, 2, 3, 4, 6], [2, 2, 2, 2, 2], [0, 7], 6, 4),
    ([0, 2, 4, 5, 6], [2, 1, 1, 2, 4], [7, 3], 6, 5),
    ([0, 2, 3, 4, 7], [1, 1, 2, 3, 3], [6, 1], 7, 4),
    ([0, 2, 3, 4, 6], [3, 2, 2, 2, 1], [1, 7], 6, 4),
    ([0, 3, 4, 5, 7], [3, 2, 2, 2, 1], [6, 1], 7, 5),
    ([1, 2, 3, 4, 7], [3, 2, 2, 2, 1], [5, 0], 7, 4),
    ([0, 2, 5, 6, 7], [1, 1, 2, 3, 3], [3, 4], 7, 6),
    ([1, 2, 3, 6, 7], [1, 1, 2, 3, 3], [0, 4], 7, 6),
    ([0, 3, 5, 6, 7], [1, 1, 2, 3, 3], [4, 1], 7, 6),
    ([0, 4, 5, 6, 7], [2, 1, 1, 2, 4], [3, 2], 7, 6),
    ([0, 2, 4, 6, 7], [1, 2, 2, 2, 3], [1, 5], 7, 6),
    ([0, 3, 4, 6, 7], [2, 1, 1, 2, 4], [5, 2], 7, 6),
    ([0, 3, 5, 6, 7], [1, 2, 2, 2, 3], [1, 2], 7, 6),
];

/// The fixed, public squad of a house player.
pub fn house_squad(e: &Env, player: u32) -> Squad {
    let (starters, shares, bench, captain, vice) = RECIPES[player as usize];
    Squad {
        starters: Vec::from_array(e, starters),
        shares: Vec::from_array(e, shares),
        bench: Vec::from_array(e, bench),
        captain,
        vice,
        chip: Chip::None,
    }
}
