# TickerLeague

TickerLeague is a fantasy league where the players are real assets on Stellar: digital dollars in goal, government bonds in defence, the euro and Mexican bills in midfield, XLM and Bitcoin up front. You pick five of the provided assets to play live for you,, seal your squad before Sunday's deadline, back them all week and score when prices move. The best managers climb five divisions, and the top two are built for real money: your squad is a basket you own, in a vault only you can open.
![Match day: live points for a squad on the pitch, beside the league table](docs/screenshot.webp)

## Play it

Open **[tickerleague.vercel.app](https://tickerleague.vercel.app)** on your phone or computer.

- To pick a squad, press *Play now*, make a passkey, choose a name, tap five shirts and lock. It takes under two minutes. You don't need a wallet or any XLM.
- To play a whole career in ten minutes, open *Season replay* and play five past seasons, one in each division, on real past prices.

<p align="center"><img src="docs/images/phone.webp" alt="On a phone: the welcome screen and a season replay" width="560"></p>

![The welcome screen on a computer](docs/images/home.webp)

## How to run

The live app needs nothing installed: [tickerleague.vercel.app](https://tickerleague.vercel.app). To run your own copy you need Node 24, Rust 1.95 with the `wasm32v1-none` target, and Stellar CLI 30.1.

```bash
rustup target add wasm32v1-none
(cd web && npm ci) && (cd worker && npm ci)
cd worker
npm run deploy:test   # makes keys, contracts and house squads on the test network. Safe to run again
npm run keys          # writes worker/.dev.vars
cd .. && scripts/dev.sh
```

`scripts/dev.sh` starts the service on port 8787 and the app on [localhost:3000](http://localhost:3000).

Settings, with no values here because the keys are made on your machine:

| Where | Name | What it is |
|---|---|---|
| `web/.env.local` | `NEXT_PUBLIC_SERVICE_URL` | Where the app finds the service. Leave empty for the local one. See `.env.example` |
| `worker/.dev.vars` | `KEEPER` | Key that takes price snapshots and runs the deadline jobs |
| | `PASS_SIGNER` | Key that signs passes between the two networks |
| | `RUNNERS`, `SPONSORS` | Keys of the accounts that pay players' network fees |
| | `VAPID_PUBLIC`, `VAPID_PRIVATE` | Keys for deadline reminders |

`npm run keys` writes all of `worker/.dev.vars`. More detail is in [CONTRIBUTING.md](CONTRIBUTING.md).

## The divisions and the rules

| Division | Leagues of 20 | Played with |
|---|---|---|
| Premier Division | 1 | Real money |
| Championship | 2 | Real money |
| Division 2 | 4 | A demo balance |
| Division 3 | 8 | A demo balance |
| Division 4 | As many as it takes | A demo balance |

- Five starters and two on the bench, from eight assets. Exactly one keeper starts. Each starter gets 10% to 40% of the money.
- With 20% of the money on it, a starter gains 1 point per 1% its price rises and loses 1 per 1% it falls. The points scale with the share. The captain counts twice.
- A clean sheet and a solid defence are worth 4 points each. Losing more than 5% of your money costs 10.
- One free transfer a gameweek, and they carry over. Extra ones cost 4 points. Four chips, one use each per season.
- Squads are sealed until the deadline, Sunday 18:00 UTC. Nobody can read them early, including us.
- A season is four gameweeks and a week off. The top three of each league go up and the bottom six come down.
- From Division 2 up, you can put money behind another manager's squad. They earn a cut of new profit only.

![The five divisions](docs/images/divisions.webp)

| ![A league table](docs/images/table.webp) | ![Live prices for the eight assets](docs/images/stats.webp) |
|---|---|
| ![The rules](docs/images/rules.webp) | ![Playing a past season](docs/images/replay.webp) |

## What's live

Divisions 4, 3 and 2 run on Stellar's test network with live main-network prices.

| Contract | Address |
|---|---|
| [Registry](docs/registry.md) | [`CDABAMWOXRJ3AI4BCXOZLMULWKLTTD53IPUMZR3XVKFIQBCJ7YH4PAU5`](https://stellar.expert/explorer/testnet/contract/CDABAMWOXRJ3AI4BCXOZLMULWKLTTD53IPUMZR3XVKFIQBCJ7YH4PAU5) |
| [League](docs/league.md) | [`CAQNFNX3SAU6OI5Q5ZPEEPP2U63OPW4EGKRNGQ57RBV7KHLMRQBEAAIO`](https://stellar.expert/explorer/testnet/contract/CAQNFNX3SAU6OI5Q5ZPEEPP2U63OPW4EGKRNGQ57RBV7KHLMRQBEAAIO) |
| [Squads](docs/squads.md) | [`CBTVVZZHE47OWZFKOLVKIDQ4VDX6NLAC2FZDFD6QIILVIPXY2OM5QQ4W`](https://stellar.expert/explorer/testnet/contract/CBTVVZZHE47OWZFKOLVKIDQ4VDX6NLAC2FZDFD6QIILVIPXY2OM5QQ4W) |
| [Prices](docs/prices.md) | [`CCRWOGQ6EVWXOWGRPYU322GBOHHZEYQXPW7ZZGAGACNFNXKYCZXBIKBN`](https://stellar.expert/explorer/testnet/contract/CCRWOGQ6EVWXOWGRPYU322GBOHHZEYQXPW7ZZGAGACNFNXKYCZXBIKBN) |
| [Kickoff](docs/kickoff.md) | [`CBEUNQRVCV3BNYKWBZR6LP3FDI5KKGDJJM65NGUAQXJXTZDGV5ULJRFN`](https://stellar.expert/explorer/testnet/contract/CBEUNQRVCV3BNYKWBZR6LP3FDI5KKGDJJM65NGUAQXJXTZDGV5ULJRFN) |
| [Market](docs/market.md) | [`CAIMQ3GAYHCO2KPJAQN6VJFF5N2OVCTXB4O5MYDPHMQJOCJ47GWS2BMF`](https://stellar.expert/explorer/testnet/contract/CAIMQ3GAYHCO2KPJAQN6VJFF5N2OVCTXB4O5MYDPHMQJOCJ47GWS2BMF) |
| [Replay](docs/replay.md) | [`CAWOZHKPLLOXXTO7CRY2RR5FMUJTUPRZC6TKHJUYWNOHHE7MD5ODNAKI`](https://stellar.expert/explorer/testnet/contract/CAWOZHKPLLOXXTO7CRY2RR5FMUJTUPRZC6TKHJUYWNOHHE7MD5ODNAKI) |
| [Door](docs/door.md) | [`CCAWRWIFSIW2D75OEAZVYZWDARWYQNYZ74XKJGBJUPUOKPR4BNIKRDEJ`](https://stellar.expert/explorer/testnet/contract/CCAWRWIFSIW2D75OEAZVYZWDARWYQNYZ74XKJGBJUPUOKPR4BNIKRDEJ) |
| [Mini-leagues](docs/minis.md) | [`CA6ZVTOXF2GH2F745AG3X5PVDL3AKLLDRSIOKDPTDMQNLCTTCOOIZOZY`](https://stellar.expert/explorer/testnet/contract/CA6ZVTOXF2GH2F745AG3X5PVDL3AKLLDRSIOKDPTDMQNLCTTCOOIZOZY) |

Some of their transactions: [opening prices](https://stellar.expert/explorer/testnet/tx/9807a3ee961e6ca67521b3cdb2812940dcd1bfd579d0d3686e4232cc3c5eea9d), [Avalanche's first squad](https://stellar.expert/explorer/testnet/tx/caabfdc6a04d3f510a575607949cb80a4448b87df77273264b155043a2bb44f4), [Cobalt's first squad](https://stellar.expert/explorer/testnet/tx/bb31617df3c670ec419942e3f848802baa2019cde07d837a36d70ae266a9afec), [Comet's first squad](https://stellar.expert/explorer/testnet/tx/25389fc1000bd957811118b1a288e1efda4dcb066c93d33c1c094acdd02aaed5).

Every contract and recent trade is also listed in the app, on the [Proof page](https://tickerleague.vercel.app/proof).

![The Proof page, linking each contract](docs/images/proof.webp)

The Championship and Premier Division contracts are finished, and tested against a saved copy of the main network. They are not deployed. That waits for about 230 XLM of network fees, legal terms for each country, and each issuer's own country list. `worker/scripts/deploy-main.ts` prints the cost without sending anything.

## What we have integrated from Stellar all from the Year

| Launch | Its job here | Code |
|---|---|---|
| Smart accounts and passkeys | Sign-in with a fingerprint or face | `web/src/lib/wallet.ts` |
| Protocol 28 shared code | One stored copy of the vault for every player, with each version locked | `contracts/registry/src/lib.rs` |
| Protocol 30 tagged contract addresses | A deposit address that says which squad the money is for | `web/src/components/money.tsx`, `worker/src/index.ts` |
| Protocol 26 account opening | Withdrawing to an account that has never held USDC | `web/src/lib/wallet.ts` |
| Circle's cross-chain USDC | Adding money from another chain, once the real-money divisions open | `worker/src/crosschain.ts` |
| RedStone feeds | Scoring and the trade guard | `contracts/prices/src/lib.rs` |
| Tokenised Treasuries and government bills | Defence and part of midfield | `web/src/game/assets.ts` |
| PYUSD | One of the two keepers | `web/src/game/assets.ts` |

Fees are paid by the service's own accounts, in `worker/src/relay.ts`, so players never need XLM.

## How money is protected

| Claim | Test |
|---|---|
| Only the owner can take money out. Managers, the service and the admin can't | `only_the_owner_can_take_money_out` |
| Nobody can change a vault's code but its owner | `vault_code_is_locked` |
| Everybody behind one squad gets the same price | `eight_pots_get_one_price` |
| A trade that loses more than 1%, or 2% with Bitcoin, doesn't happen | `the_vault_refuses_a_loss_beyond_the_guard` |
| A bad trade moves nothing | `a_bad_trade_moves_nothing` |
| A manager's cut is taken only on new profit | `the_cut_is_only_on_new_profit` |
| A deposit is never treated as profit | `a_deposit_is_not_profit_and_does_not_move_the_record` |
| Trading stops when two price sources disagree | `prices_that_disagree_stop_trading_and_then_score_on_one` |
| Changes to the real-money settings wait 48 hours in public | `real_money_changes_wait_in_public` |
| New vault code waits 48 hours in public too | `new_vault_code_waits_in_public_too` |
| A vault only moves to a newer version | `a_vault_only_moves_to_a_newer_version` |
| Selling part of a squad keeps its split | `selling_some_keeps_the_split_and_frees_the_cash` |
| Real pools and feeds behave as expected | `a_real_squad_is_bought_and_sold_through_aquarius` |
| No money is made or lost over random play | `contracts/tests/src/random.rs` |

They're in `contracts/tests/src`. The contracts haven't had an outside audit.

## Questions

**Why Stellar?**
The game needs things Stellar shipped this year. Passkey smart accounts give a one-minute sign-up with no wallet or seed phrase. Tokenised Treasuries, government bills and PYUSD fill the keeper and defence positions. Shared contract code (Protocol 28) means every vault runs the same locked code. Tagged addresses (Protocol 30) let a deposit name its squad. Sponsored fees mean nobody needs XLM to play. Without these there's no squad to pick and no vault to trust.

**Is this gambling?**
No. Nobody bets against anyone, and there's no house and no pot. You hold real assets in your own vault, and points only rank how well you picked them. Nobody wins your money, and you never lose money to another player. Divisions 4, 3 and 2 use test funds and are open everywhere. Real money is closed in the US and in countries under broad sanctions, USDY is held back where Ondo doesn't offer it, and nothing opens before legal advice for each country.

**Where does the prize money come from?**
There isn't any. Promotion is the prize. Every vault only ever holds its owner's money, so there's no pot to keep solvent. Divisions 4 to 2 give everyone the same $1,000 of test funds each season. The service pays the network fees.

**Why would anyone follow a squad, and what stops a manager gaming them?**
Following lets you put money behind a manager you trust, from the Table or the Following tab. The manager takes a cut of new profit only, never of a loss: 5% in Division 2, 10% in the Championship and 20% in the Premier Division. The money stays in the follower's own vault, and the manager can't take it out. Everyone behind one squad trades in the same transaction at the same price, so a manager can't trade ahead of their followers. Squads are time-locked until the deadline. Followers can leave whenever they like and set a floor that sells for them. Each of these has a test, listed under "How money is protected". Following with real money opens with the real-money divisions.

**Is scoring fair? Can someone move a small asset's price?**
There are eight assets. Prices come from RedStone and are copied from the main network every five minutes and at each deadline, with the ledger they came from. Each is checked against a second source: Reflector for XLM, Bitcoin, the dollar and the euro, and the asset's live pool for the bonds and bills. If the two disagree, trading stops. USDY and SolvBTC use the issuers' published values rather than market trades. Points are scored from deadline to deadline, so a short spike moves little. A long push on a thin pool that both sources followed would still get through, which is why the bonds and bills sit in defence, where they move least.

**What happens on a bad run?**
Division 4 never relegates anyone. Divisions 4 to 2 start every season level, so a bad season doesn't follow you. Mini-leagues and club leagues rank you against your friends in any division. And the money in your vault is yours, whatever the table says.

**Is it real or a demo?**
Sign-up, vaults, squads, deposits, withdrawals and trades are real transactions on the Stellar test network. Links are under "What's live", and every one shows on the Proof page. The opening gameweek on the table is simulated, so the table is never empty. The first gameweek scored from live prices is the one that locks on Sunday 3 January 2027.

**What's next?**
The first players are fantasy football fans who already play every week, starting in Nigeria and Latin America, where dollar and government-bill assets mean the most. The game grows through mini-leagues and club leagues, and the real-money divisions open country by country.

## What's Real and Whats Not 

- **Tokens and market.** Divisions 4 to 2 trade test copies of the eight assets, in our own market contract, with pool sizes measured on the main network in December 2026.
- **Prices.** Our service copies them from the main network every five minutes and at each deadline. The copy names the ledger it came from.
- **House squads.** They fill empty seats and are always tagged.
- **The replay.** Prices are weekly closes from public market data. USDY, CETES and TESOURO returns are worked out from assumed yields.
- **Passes.** The two networks can't read each other, so our pass service signs each move between them. You have to trust it for that. Every pass is listed on the Proof page with the result behind it.
- **Sealed squads.** A sealed copy that turns out to be unreadable counts as no change, so last gameweek's squad plays. It has to open within the hour after the deadline.
- **Price checks on the test network.** One service key copies both price sources over, so the two-source check compares the service's own copies. On the main network the contract reads RedStone and Reflector itself.

The full list of keys, what each can do and what isn't defended is in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Tests

```bash
scripts/test-contracts.sh                       # unit, combined, random and saved-main-network tests
cd web && npm test                              # the app's maths against the contract's stored results
cd web && npm run screens                       # every screen, five widths, light and dark, by keyboard
cd web && node tests/newcomer.mjs out           # a new player's whole journey in a real browser, passkeys included
cd worker && npm run prove                      # checks every live contract. Holds no keys, spends nothing
cd worker && node scripts/season.ts 11          # two whole seasons with seven-minute gameweeks
```

## Before you copy somebody with real money

Following another person's squad with real money is regulated in some countries. Check the rules where you are. Prices fall as well as rise, and you can lose money. Nothing here is financial advice.

## Credits

- Logos belong to their owners and only identify the assets. Sources are in [web/public/assets/CREDITS.md](web/public/assets/CREDITS.md).
- Prices: RedStone, with Reflector and Aquarius pools as the second check. Past prices: Binance public market data.
- Built with soroban-sdk, the Stellar SDK, smart-account-kit, stellar-wallets-kit, tlock-js and drand, Next.js, Tailwind CSS, Cloudflare Workers and qrcode-generator.
- Type: Inter, under the SIL Open Font License. Icons: Phosphor, MIT.

MIT licence.
