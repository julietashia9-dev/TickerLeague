# prices

Prices for scoring and for the trade guard. On the main network they come from RedStone with a second check. On the test network a service copies the same eight prices over.

## Who can do what

Anyone can take a gameweek's snapshot. Only the keeper copies prices over, and only on the test network.

## Functions

- `guard_prices() -> PriceSet`  
  Current prices. An asset whose price is old, disputed or frozen has its bit in `ok` off and its last known price.
- `guard_price(asset: u32) -> Result<i128, Error>`  
  One asset's current price, or an error if it's old or disputed.
- `last_prices() -> Vec<i128>`  
  The last prices seen. Never fails, so leaving never depends on a price source.
- `snapshot(gameweek: u32) -> PriceSet`  
  Records every asset's price for a deadline, once. Anyone can call it. A source still down half an hour after the deadline is recorded at its last price seen.
- `price_at(gameweek: u32) -> Option<PriceSet>`
- `snapshot_at(gameweek: u32) -> Option<Snapshot>`
- `mirror() -> Option<Mirror>`
- `push_mirror(prices: Vec<i128>, checks: Vec<i128>, ledger: u32)`  
  Test network only: copies the main network's prices, with their second checks.
- `set_source(asset: u32, source: Source)`  
  Proposes a price source. It counts once it has waited in public and `use_source` is called.
- `use_source(asset: u32) -> Result<(), Error>`

## Events

`SnapshotTaken`, `PriceDisputed`, `SourceProposed`
