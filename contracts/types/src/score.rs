use crate::{is_defender, is_keeper, Chip, LineUp, BPS, PRICE_ONE, SHARES};

/// Moves are fractions with 12 decimals.
const MOVE_ONE: i128 = 1_000_000_000_000;
/// One tenth of a point, in the units moves are added up in: 1% at a 20% share, times ten.
const TENTH: i128 = MOVE_ONE / 100 * 2 / 10;
/// How far a keeper may end from $1 and keep a clean sheet, in basis points.
const CLEAN_SHEET_BPS: i128 = 50;
/// The fall in a squad's money that earns a red card, in basis points.
const RED_CARD_BPS: i128 = 500;
/// Points a transfer costs beyond the free ones.
pub const TRANSFER_COST: i64 = 4;

/// One gameweek's result. Points are in tenths, the return is a fraction with 12 decimals.
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub struct Score {
    pub points: i64,
    pub ret: i128,
    pub clean_sheet: bool,
    pub solid_defence: bool,
    pub red_card: bool,
}

/// Score a line-up from the prices at two deadlines. A missing price counts as no move.
pub fn score(
    line: &LineUp,
    chip: Chip,
    open: &[i128; 8],
    close: &[i128; 8],
    extra_transfers: u32,
) -> Score {
    let moved = |a: u32| {
        let (o, c) = (open[a as usize], close[a as usize]);
        if o > 0 && c > 0 {
            (c - o) * MOVE_ONE / o
        } else {
            0
        }
    };
    let (mut sum, mut ret) = (0i128, 0i128);
    let (mut clean_sheet, mut defenders, mut fell) = (false, false, false);
    for (asset, share) in line.asset.iter().zip(line.share) {
        let Some(a) = *asset else { continue };
        let m = moved(a) * share as i128;
        ret += m;
        sum += m * match (line.captain == Some(a), chip) {
            (true, Chip::TripleCaptain) => 3,
            (true, _) => 2,
            _ => 1,
        };
        if is_keeper(a) {
            let c = close[a as usize];
            clean_sheet = c > 0 && (c - PRICE_ONE).abs() * BPS <= PRICE_ONE * CLEAN_SHEET_BPS;
        }
        if is_defender(a) {
            defenders = true;
            fell |= m < 0;
        }
    }
    if chip == Chip::BenchBoost {
        sum += line
            .bench
            .iter()
            .flatten()
            .map(|a| moved(*a) * 2)
            .sum::<i128>();
    }
    ret /= SHARES as i128;
    let solid_defence = defenders && !fell;
    let red_card = ret * BPS < -MOVE_ONE * RED_CARD_BPS;
    let bonus = 4 * (clean_sheet as i64 + solid_defence as i64)
        - 10 * red_card as i64
        - TRANSFER_COST * extra_transfers as i64;
    // Rounded once, here, half away from zero.
    let total = sum + bonus as i128 * 10 * TENTH;
    let points = ((total.abs() + TENTH / 2) / TENTH * total.signum()) as i64;
    Score {
        points,
        ret,
        clean_sheet,
        solid_defence,
        red_card,
    }
}
