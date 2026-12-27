# minis

Mini-leagues: a name, an owner, a code to share, the members and the gameweek scoring starts from. They hold no money and score nothing: their tables come from the points the league already keeps.  A league keeps the code it was made with as its id. Players' lists hold ids, so a new code is one write however many members there are, and the old code stops working at once.

## Who can do what

Anyone can make a mini-league and join one by its code, and leave it. Only its owner can rename it, remove a member, change when scoring starts or give it a new code. The admin could copy in the leagues made before this contract, once, and that is now sealed.

## Functions

- `create(player: Address, name: String, starts: u32) -> Symbol`
- `join(player: Address, code: Symbol)`
- `leave(player: Address, code: Symbol)`
- `rename(owner: Address, code: Symbol, name: String)`
- `remove(owner: Address, code: Symbol, member: Address)`
- `new_code(owner: Address, code: Symbol) -> Symbol`  
  Gives the league a new code. The old one stops working; members stay in.
- `set_start(owner: Address, code: Symbol, starts: u32)`
- `import(code: Symbol, name: String, owner: Address, members: Vec<Address>)`
- `seal()`
- `mini(code: Symbol) -> Option<Mini>`
- `minis(player: Address) -> Vec<Symbol>`  
  The codes that open each of the player's leagues now.
