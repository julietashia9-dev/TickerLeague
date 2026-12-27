#![no_std]
//! Types and rules shared by every contract.
mod clock;
mod errors;
mod house;
mod iface;
mod score;
mod squad;

#[cfg(test)]
mod test;

pub use clock::*;
pub use errors::*;
pub use house::*;
pub use iface::*;
pub use score::*;
pub use squad::*;

/// Prices are US dollars with 14 decimals.
pub const PRICE_ONE: i128 = 100_000_000_000_000;
/// Basis points in a whole.
pub const BPS: i128 = 10_000;
/// The dollar every trade goes through.
pub const USDC: u32 = 0;
pub const ASSETS: u32 = 8;

/// Division numbers, best first.
pub const PREMIER: u32 = 0;
pub const CHAMPIONSHIP: u32 = 1;
pub const DIVISION_2: u32 = 2;
pub const DIVISION_3: u32 = 3;
pub const DIVISION_4: u32 = 4;
