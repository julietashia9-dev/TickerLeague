# Contributing

## Setup

You need Node 24, Rust 1.95 with the `wasm32v1-none` target, and Stellar CLI 30.1.

```bash
rustup target add wasm32v1-none
(cd web && npm ci) && (cd worker && npm ci)
scripts/test-contracts.sh
```

To run your own copy of the league on Stellar's test network:

```bash
cd worker
npm run deploy:test   # makes keys, contracts and house squads. Safe to run again: it carries on where it stopped
npm run keys          # writes .dev.vars
cd .. && scripts/dev.sh
```

## Style

- Rules live once. Squad checks and scoring are in `contracts/types`; `web/src/game` mirrors them for display and is tested against the same numbers.
- Every word the app shows is in `web/src/copy.ts`. The product name is in `web/src/config/brand.ts`.
- Comments say why, not what. No unused code, no `any` in app code, no keys in the repo.
- A contract call may not touch a storage key that depends on the ledger number or on chance. The network fixes the list of keys before the call runs.

## Adding an asset

1. Add it to `ASSETS` in `web/src/game/assets.ts` and to `web/src/config/mainnet.json`, with its token, issuer, feed, second price source and pool route.
2. Put its logo in `web/public/assets` and name the source in `CREDITS.md`.
3. Add its position in `contracts/types/src/squad.rs`, and raise the number of assets there.
4. Give it a price source in the prices contract's settings and, for the test league, a pool depth in `worker/scripts/deploy.ts`.
5. Run every test. The replay's stored prices need a column for it too: `scripts/fetch-history.py`, then `scripts/build-replay.py`.

## Adding a division

1. Division numbers count down from 4 to 0. Add yours in `contracts/types` and to `DIVISIONS` in `web/src/copy.ts`.
2. Set its number of leagues in the league contract's `Rules`, half as many as the division below, so that three up and six down still fill every seat.
3. Set its cut and its followers' limit in the registry's settings.
