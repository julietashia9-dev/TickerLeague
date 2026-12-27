# league

Seasons, leagues and tables, and who goes up and down. Long jobs run in batches: call them again until they return true.

## Who can do what

A player joins and answers offers for themselves. Every scoring, ranking and drawing step can be run by anyone. A pass from the other network needs the pass service's signature.

## Functions

- `set_house(players: Vec<Address>)`  
  Names the house squads that fill empty seats, once.
- `join(player: Address)`  
  Joins Division 4, the only open door.
- `score_league(league: LeagueId, gameweek: u32)`  
  Scores one league for a gameweek, from the prices at its two deadlines. Anyone can call it.
- `finish_league(league: LeagueId)`  
  Settles a league's places after its last gameweek. Anyone can call it.
- `send_offers(season: u32, open: u32)`  
  Sends the Championship offers a season earned. `open` is how many seats are empty up there.
- `answer_offer(player: Address, yes: bool)`
- `expire_offer(player: Address)`  
  Passes on an offer nobody answered in time. Anyone can call it.
- `move_managers(season: u32) -> bool`  
  Builds the next season's divisions, top down. Returns true when everyone has a place.
- `draw_leagues(season: u32) -> bool`  
  Draws a season's leagues at random, from the prices that ended the one before.
- `admit(pass: Pass, signature: BytesN<64>)`  
  Takes in a manager from the other network. One pass moves one manager, once.
- `create_mini(player: Address, name: String) -> Symbol`
- `join_mini(player: Address, code: Symbol)`
- `leave_mini(player: Address, code: Symbol)`
- `mini(code: Symbol) -> Option<Mini>`
- `minis(player: Address) -> Vec<Symbol>`
- `rules() -> Rules`
- `standing(league: LeagueId) -> Option<Table>`
- `player_state(player: Address) -> Option<Member>`
- `offer(player: Address) -> Option<Offer>`
- `season_state(season: u32) -> Progress`
- `managers(season: u32, division: u32) -> u32`  
  Managers in a division for a season.
- `division(player: Address) -> Option<u32>`
- `house() -> Vec<Address>`
- `is_house(player: Address) -> bool`
- `gameweek_info(season: u32, gameweek: u32) -> GameweekInfo`

## Events

`Joined`, `SeasonStarted`, `LeagueScored`, `LeagueFinished`, `Offered`, `Answered`, `Promoted`, `Relegated`, `Admitted`
