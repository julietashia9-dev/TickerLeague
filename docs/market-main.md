# market-main

The market for the Championship and Premier Division: real assets, through Aquarius's router.

## Who can do what

Only the kickoff can swap. It has no admin and holds no money between calls.

## Functions

- `quote(token_in: Address, token_out: Address, amount_in: i128) -> i128`
- `room(token_in: Address, token_out: Address) -> i128`  
  The largest trade allowed now: 0.5% of the side being paid into, in the smallest pool on the way.
- `swap(token_in: Address, token_out: Address, amount_in: i128, min_out: i128) -> i128`  
  The kickoff sends `amount_in` here first, then calls this.

## Events

`Swapped`
