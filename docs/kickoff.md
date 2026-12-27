# kickoff

Trades a batch of pots to the same squad at the same price. Buys and sells cancel out inside the batch first, and only the difference goes to the market, once per asset. This contract has no admin and can't be changed.

## Who can do what

Anyone can run it. It only ever trades a pot towards the squad its owner sealed or chose to follow.

## Functions

- `run(manager: Address, gameweek: u32, pots: Vec<PotId>) -> bool`  
  Matches up to eight pots to a manager's squad for the gameweek that's playing. Anyone can call it.
- `sell(pots: Vec<PotId>) -> bool`  
  Sells pots that are leaving or down to their floor. Anyone can call it, and pots that aren't due are left alone.

## Events

`KickedOff`, `Sold`, `HeldBack`
