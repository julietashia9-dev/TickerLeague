# registry

Roster, settings, names and addresses, and the owner of the shared vault code.

## Who can do what

Roster, settings and new vault code change through the admin, after a wait in public. A player registers their own name and vault. The guardian can pause trading or freeze an asset, and can't touch money.

## Functions

- `fill_role(role: Role, address: Address)`  
  Fills a role nobody holds yet, without waiting. A filled role only changes in public.
- `register_player(player: Address, name: String, club: u32)`
- `open_vault(owner: Address) -> Address`
- `set_club(player: Address, club: u32)`  
  Changes a player's club.
- `accept_followers(player: Address, on: bool)`
- `back(owner: Address, manager: Address, change: i128, own: i128) -> Result<i128, Error>`  
  Counts followers' money behind a manager. Only the follower's own vault can call it. `own` is the manager's own money, read by the vault. Returns the manager's cut in basis points.
- `rate(manager: Address) -> i128`  
  The manager's cut of new profit in the division they're in now, in basis points.
- `player(player: Address) -> Player`
- `by_name(name: String) -> Option<Address>`
- `vault_of(owner: Address) -> Option<Address>`
- `asset(id: u32) -> Asset`
- `assets() -> Vec<Asset>`
- `setting(key: Setting) -> i128`
- `settings(keys: Vec<Setting>) -> Vec<i128>`
- `address(role: Role) -> Address`
- `clock() -> Clock`
- `paused() -> bool`
- `set_asset(id: u32, asset: Asset) -> u32`
- `set_setting(key: Setting, value: i128) -> u32`
- `set_address(role: Role, address: Address) -> u32`
- `pending(id: u32) -> Option<Pending>`
- `apply(id: u32)`  
  Anyone can apply a change once it has waited in public, for a week after that. A newer proposal for the same thing replaces an older one.
- `cancel(id: u32)`  
  The admin withdraws a change that's still waiting.
- `set_frozen(id: u32, on: bool)`  
  Marks a token its issuer has frozen, so it's left out of trades and the bench comes on.
- `set_pause(on: bool)`  
  Stops trades and new deposits. Never withdrawals.
- `publish_version(tag: String, hash: BytesN<32>) -> u32`  
  Puts out a new version of the vault code, after the same public wait as any change. The first version goes in at once, since no vault exists yet. A published version can never change: the network itself refuses to remove the entry, and this refuses to overwrite it.
- `version(tag: String) -> Option<BytesN<32>>`
- `latest() -> String`
- `extend(player: Option<Address>)`  
  Keeps the registry, a player and the current vault code alive. Anyone can call it.

## Events

`PlayerRegistered`, `VaultOpened`, `SettingChanged`, `VersionPublished`, `PauseSet`, `Accepting`
