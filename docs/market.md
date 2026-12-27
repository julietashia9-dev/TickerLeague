# market

The market for Divisions 4, 3 and 2: test versions of the eight tokens, traded at the guard price and worsened by a curve set to the pool sizes measured on the main network.

## Who can do what

Anyone can swap test tokens. Each player can claim test funds once a day, into their own vault.

## Functions

- `quote(token_in: Address, token_out: Address, amount_in: i128) -> i128`
- `room(token_in: Address, token_out: Address) -> i128`
- `swap(token_in: Address, token_out: Address, amount_in: i128, min_out: i128) -> Result<i128, Error>`  
  The kickoff sends `amount_in` here first, then calls this.
- `claim_test_funds(player: Address) -> Result<i128, Error>`  
  Puts $1,000 of test money into the player's own vault.

## Events

`Swapped`, `FundsClaimed`
