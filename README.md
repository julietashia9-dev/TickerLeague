# TickerLeague

TickerLeague is a fantasy league where the players are real assets on Stellar: digital dollars in goal, government bonds in defence, the euro and Mexican bills in midfield, XLM and Bitcoin up front. You pick five, name a captain, seal your squad before Sunday's deadline, and score when prices move. The best managers climb five divisions, and the top two are built for real money: your squad is a basket you own, in a vault only you can open.

![Match day: live points for a squad on the pitch, beside the league table](docs/screenshot.webp)

## Play it

Open **[tickerleague.vercel.app](https://tickerleague.vercel.app)** on your phone or computer.

- To pick a squad, press *Play now*, make a passkey, choose a name, tap five shirts and lock. It takes under two minutes. You don't need a wallet or any XLM.
- To play a whole career in ten minutes, open *Season replay* and play five past seasons, one in each division, on real past prices.

## Run it

```bash
scripts/dev.sh
```

It installs what's missing, then starts the service on port 8787 and the app on port 3000. The first time, make your own copy of the league as described in [CONTRIBUTING.md](CONTRIBUTING.md).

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

The Championship and Premier Division contracts are finished, and tested against a saved copy of the main network. They are not deployed. That waits for about 230 XLM of network fees, legal advice for each country, and each issuer's own country list. `worker/scripts/deploy-main.ts` prints the cost without sending anything.

## This year's Stellar launches, and where they are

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
| Real pools and feeds behave as expected | `a_real_squad_is_bought_and_sold_through_aquarius` |
| No money is made or lost over random play | `contracts/tests/src/random.rs` |

They're in `contracts/tests/src`. The contracts haven't had an outside audit.

## What's simulated, and what you have to trust

- **Tokens and market.** Divisions 4 to 2 trade test copies of the eight assets, in our own market contract, with pool sizes measured on the main network in December 2026.
- **Prices.** Our service copies them from the main network every five minutes and at each deadline. The copy names the ledger it came from.
- **House squads.** They fill empty seats and are always tagged.
- **The replay.** Prices are weekly closes from public market data. USDY, CETES and TESOURO returns are worked out from assumed yields.
- **Passes.** The two networks can't read each other, so our pass service signs each move between them. You have to trust it for that. Every pass is listed on the Proof page with the result behind it.
- **Sealed squads.** A sealed copy that turns out to be unreadable counts as no change, so last gameweek's squad plays.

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
