# squads

Seals, reveals, squad rules, transfers and chips.

## Who can do what

Only a player can seal their squad. Once the deadline has passed, anyone can open any seal.

## Functions

- `seal(player: Address, gameweek: u32, fingerprint: BytesN<32>, locked_copy: Bytes)`  
  Stores a squad's fingerprint and its time-locked copy. The last one before the deadline counts.
- `fingerprint(player: Address, gameweek: u32, squad: Squad, salt: BytesN<32>) -> BytesN<32>`  
  Fingerprint of a squad, bound to this contract, the player and the gameweek.
- `reveal(player: Address, gameweek: u32, squad: Squad, salt: BytesN<32>) -> bool`  
  Opens a sealed squad after the deadline, within the hour at most. Anyone can call it. Returns false when the squad broke a rule, so last gameweek's plays again.
- `first(player: Address, squad: Squad)`  
  A new player's first squad, bought at once. It plays from now but scores from the next deadline.
- `carry(player: Address, gameweek: u32, squad: Squad, signature: BytesN<64>)`  
  A squad carried from the other network, signed by the pass service. Only for the gameweek playing now, while its squads are still being opened, and never with a chip.
- `squad_at(player: Address, gameweek: u32) -> Result<Played, Error>`  
  The squad that plays a gameweek. While a seal is still waiting to be opened it's too early to say.
- `squads_at(players: Vec<Address>, gameweek: u32) -> Vec<Option<Played>>`
- `sealed(player: Address, gameweek: u32) -> Option<Seal>`
- `transfers(player: Address) -> Option<u32>`  
  Free transfers for the next gameweek. None means the next squad is free.
- `chips(player: Address) -> u32`  
  Chips already played this season, one bit each.
- `history(player: Address) -> Vec<Played>`

## Events

`Sealed`, `Revealed`, `Rejected`, `ChipPlayed`
