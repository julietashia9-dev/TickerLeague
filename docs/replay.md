# replay

Five past seasons on real past prices, one in each division, scored by the same rules as the live leagues. Nothing here touches a player's real division or record.

## Who can do what

Each player runs their own replay.

## Functions

- `start(player: Address)`  
  Starts again from Division 4.
- `play_week(player: Address, squad: Squad) -> Run`
- `play(player: Address, squads: Vec<Squad>) -> Run`  
  Plays one or more gameweeks in one go. Starts a first season, or the next one, when it's time.
- `next_season(player: Address) -> Run`  
  Goes up, down, or plays the season again, once its four gameweeks are done.
- `run(player: Address) -> Option<Run>`
- `table(player: Address) -> Vec<Line>`

## Events

`WeekPlayed`, `SeasonPlayed`
