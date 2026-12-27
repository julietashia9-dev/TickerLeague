# door

Lets a new player in with one approval instead of four. It holds nothing and can do nothing the player couldn't do alone: every call below still asks for the player's own signature.

## Who can do what

Each player opens their own door.

## Functions

- `enter(player: Address, name: String, club: u32) -> Address`  
  Takes a name, opens a vault, puts the test funds in it and joins Division 4.
- `first_squad(player: Address, squad: Squad, amount: i128)`  
  Sets the first squad and puts money behind it.
