# TickerLeague

TickerLeague is a fantasy league where the players are real assets on Stellar: digital dollars in goal, Treasuries in defence, the euro and Mexican bills in midfield, XLM and Bitcoin up front. You pick five, name a captain, seal your squad before Sunday's deadline, and score when prices move. The best managers climb five divisions, and the top two are built for real money: your squad is a basket you own, in a vault only you can open.

![Match day: live points for a squad on the pitch, beside the league table](docs/screenshot.webp)

## Play it

There's no public address yet. Run it with the command below and open http://localhost:3000.

- To pick a squad, press *Start playing*, make a passkey, choose a name, tap five shirts and lock. It takes under two minutes. You don't need a wallet or any XLM.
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
| [Registry](docs/registry.md) | [`CBFMVKU5WM5UTIKFHADBZU6MHCPNTWP7NITJVTIKZ6OZSA6P2FHXHXFW`](https://stellar.expert/explorer/testnet/contract/CBFMVKU5WM5UTIKFHADBZU6MHCPNTWP7NITJVTIKZ6OZSA6P2FHXHXFW) |
| [League](docs/league.md) | [`CDPHDORR6WP4ZOY4PWMLM2WHQTTDFTAA6Y6BZALMOGVKQVO4IENYI5OB`](https://stellar.expert/explorer/testnet/contract/CDPHDORR6WP4ZOY4PWMLM2WHQTTDFTAA6Y6BZALMOGVKQVO4IENYI5OB) |
| [Squads](docs/squads.md) | [`CBUQPVDMKXKUUVVQKOJJQKCCDGJ4CB7OVPM7G67I37FEFMAWGINZLHO4`](https://stellar.expert/explorer/testnet/contract/CBUQPVDMKXKUUVVQKOJJQKCCDGJ4CB7OVPM7G67I37FEFMAWGINZLHO4) |
| [Prices](docs/prices.md) | [`CC2DCB5CZJNIYPZT6NSYSMAPZQTAXWHBJUO6B3GMMC5MNIPXWGP3KEKI`](https://stellar.expert/explorer/testnet/contract/CC2DCB5CZJNIYPZT6NSYSMAPZQTAXWHBJUO6B3GMMC5MNIPXWGP3KEKI) |
| [Kickoff](docs/kickoff.md) | [`CDX5AFDSDKVLJL4YKRBRZYVVMZZLNXRPQKUKX4HGFCGW4LMLJ75BJ2XA`](https://stellar.expert/explorer/testnet/contract/CDX5AFDSDKVLJL4YKRBRZYVVMZZLNXRPQKUKX4HGFCGW4LMLJ75BJ2XA) |
| [Market](docs/market.md) | [`CD4VI36OX2K5N3EP3T6XHFC2EZ5ETY2TK2DEIV2DOWQFK72H67NQTN6P`](https://stellar.expert/explorer/testnet/contract/CD4VI36OX2K5N3EP3T6XHFC2EZ5ETY2TK2DEIV2DOWQFK72H67NQTN6P) |
| [Replay](docs/replay.md) | [`CDFPLKDTZZGPP7YBJKUK42ODURQTC3ZI2MR7CBLACJ35VOFK6PRJMMXZ`](https://stellar.expert/explorer/testnet/contract/CDFPLKDTZZGPP7YBJKUK42ODURQTC3ZI2MR7CBLACJ35VOFK6PRJMMXZ) |
| [Door](docs/door.md) | [`CBM2YPGX347HORDWSHCGCUSENLRR4ABBM4TK74OX7TSAH6RL3FPG5Q3B`](https://stellar.expert/explorer/testnet/contract/CBM2YPGX347HORDWSHCGCUSENLRR4ABBM4TK74OX7TSAH6RL3FPG5Q3B) |
| [Mini-leagues](docs/minis.md) | [`CB3QOVQU6FE4BN2JTBAEVZO2EXVWHSZFLYTDCASPATSD53DNIDDFARBU`](https://stellar.expert/explorer/testnet/contract/CB3QOVQU6FE4BN2JTBAEVZO2EXVWHSZFLYTDCASPATSD53DNIDDFARBU) |

Some of their transactions: [opening prices](https://stellar.expert/explorer/testnet/tx/02e80e17dd1fd1994fd1f8cd20201d44ebd33023caab4ecc2e87a30628df3da9), [Yuki's first squad](https://stellar.expert/explorer/testnet/tx/c56846c1371ca351c2957ed2059fccba4fab00756e968c4a733985b56c50d6af), [Lena's first squad](https://stellar.expert/explorer/testnet/tx/e3ed747b499e9ca52cdaaf6eb322479862445ed9f7f2a8dae6cf908722fc2c36), [Kofi's first squad](https://stellar.expert/explorer/testnet/tx/64263432ce2f1be44304922916e397fbad023ef44a3e4dd266102157d4f156e5).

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
- **The replay.** Prices are weekly closes from public market data. USTRY, USDY and CETES returns are worked out from assumed yields.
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
- Type: Inter, Big Shoulders Display and Kalam, under the SIL Open Font License. Icons: Phosphor, MIT.

MIT licence.
