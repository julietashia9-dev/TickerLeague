use soroban_sdk::contracterror;

/// One list for every contract, so the app needs one translation table.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    DeadlinePassed = 1,
    BadSquad = 2,
    NotEnoughTransfers = 3,
    ChipUsed = 4,
    StalePrice = 5,
    PriceDisputed = 6,
    TradeTooLarge = 7,
    BelowMinimum = 8,
    OverLimit = 9,
    ManagerFull = 10,
    NotOwner = 11,
    PassUsed = 12,
    NotInCountry = 13,
    Paused = 14,
    NotFound = 20,
    AlreadyDone = 21,
    TooEarly = 22,
    NameTaken = 23,
    BadName = 24,
    BadSeal = 25,
    BadPass = 26,
    LossGuard = 27,
    SameOwner = 28,
    NotApproved = 29,
    LeagueFull = 30,
    VersionLocked = 31,
    BadInput = 32,
}
