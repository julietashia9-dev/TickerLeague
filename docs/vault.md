# vault

One player's money: USDC cash, their own squad (pot 0), and a pot for each manager they follow. Only the owner can take money out. The kickoff can only swap one roster asset for another.

## Who can do what

Only the owner can deposit from their wallet, assign, follow, leave, withdraw or change version. The kickoff can swap one roster asset for another, to match a squad, and nothing else.

## Functions

- `deposit(amount: i128)`
- `assign(pot: u32, amount: i128)`  
  Puts cash behind the owner's own squad, or tops up a pot.
- `follow(manager: Address, amount: i128, mode: Mode, floor: i128) -> u32`
- `top_up(pot: u32, amount: i128)`
- `leave(pot: u32)`  
  Asks for a pot to be sold at the next window. Pot 0 sells the owner's own squad.
- `sell_some(share: i128) -> u32`  
  Sells part of the owner's squad: `share` basis points of every asset, so the split stays as it was locked. The slice becomes a pot of its own that the next window sells into cash. A real-money manager with followers can't go below the stake those followers rely on.
- `set_mode(pot: u32, mode: Mode)`
- `set_floor(pot: u32, floor: i128)`
- `approve_gameweek(pot: u32, gameweek: u32)`
- `set_no_usdy(on: bool)`  
  Where USDY isn't offered, its share goes into TESOURO.
- `withdraw(to: Address, amount: i128)`
- `withdraw_assets(pot: u32, to: Address)`  
  Takes a pot's assets as they are, without selling them.
- `withdraw_token(token: Address, to: Address, amount: i128)`  
  Takes any token that isn't in a pot, such as one sent here by mistake.
- `use_version(tag: String)`  
  Moves this vault to a newer published version, never an older one. Nobody else can.
- `settle_fee(pot: u32)`  
  Pays the manager's cut once the season it was earned in has ended.
- `owner() -> Address`
- `cash() -> i128`
- `pot(id: u32) -> Option<Pot>`
- `pots() -> Vec<u32>`
- `value(pot: u32) -> i128`
- `unit_price(pot: u32) -> i128`  
  A pot's record, like a fund's. Adding or removing money doesn't move it.
- `pot_view(pot: u32) -> PotView`
- `level(stake: i128)`  
  Brings the owner's squad to the season's starting stake, using this vault's cash.
- `trade(pot: u32, sells: Vec<i128>)`  
  First half of a trade: hands over what's being sold, and the dollars to spend.
- `receive(pot: u32, buys: Vec<i128>) -> Result<(), Error>`  
  Second half: checks what came back. If the pot lost more than the guard allows, the whole transaction fails and nothing has moved.
- `mark(pot: u32, gameweek: u32)`  
  Records that a pot now matches its manager's squad.
- `close(pot: u32)`  
  Finishes a sold pot: settles the cut and turns what's left into cash.

## Events

`Deposited`, `Assigned`, `SellingSome`, `Followed`, `Approved`, `Traded`, `FeePaid`, `Left`, `Withdrawn`
