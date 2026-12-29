# Who you have to trust

What each key and service can do, what stops it, and what isn't defended. "Real money" means the Championship and Premier Division contracts, which aren't deployed yet. The live league runs Divisions 4 to 2 on the test network.

## Keys and services

| Who | Can | Can't | What stops it |
|---|---|---|---|
| **Admin** | Change settings, assets and addresses, and publish new vault code | Take money from a vault, or move a vault to new code | Every change waits 48 hours in public on real money, and can be cancelled while it waits. Each owner chooses whether to move their vault to new code, and never to an older version |
| **Guardian** | Pause trading, and mark a frozen asset | Pause withdrawals, or move money | Pausing changes line-ups (a frozen asset goes to the bench) but never stops money leaving |
| **Keeper** | Snapshot prices, run the deadline jobs, and send Championship offers with an `open` count it reports | Choose prices on real money, or move money | Every job is a public transaction; the `open` count is taken on trust |
| **Mirror (test network only)** | Copy prices and their second check to the test network | Exist on real money | On the test network one key pushes both sources, so the two-source check compares the service's own copies |
| **Pass signer** | Carry a squad or a league result between the two networks | Carry a squad for a week ahead, or with a chip | Carries only into the week playing, before its squads finish opening. The key can't be rotated yet |
| **Relay (fee accounts)** | Pay fees for players' own signed calls | Sign anything for a player | Only our contracts, the USDC token, and contracts running the player account code are paid for. Limits are per account and per connection, in memory |
| **The web app** | Ask the player's passkey to sign a call | See or keep the passkey | The passkey prompt doesn't show what's being signed, so a changed app could ask for something else |

## Defended

- Only a vault's owner can take money out. Managers, the service and the admin can't.
- A trade that loses more than 1%, or 2% with Bitcoin, doesn't happen, and a bad trade moves nothing.
- Everyone behind one squad trades in one transaction at one price.
- A manager's cut comes only from new profit.
- Two price sources must agree before anything trades.
- A sealed squad opens within the hour after the deadline, so a player can't watch a day of prices before choosing.

## Not defended

- **A leaked pass key** can write a squad for any player for the week playing.
- **A manager can choose when their cut is settled** in the week off, at the spot price of that moment.
- **A determined pool push** on a thin asset that both price sources follow.
- **A changed web app** can ask a passkey to sign a different call.
- **The contracts haven't had an outside audit.**
