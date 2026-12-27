# For coding agents

TickerLeague: a fantasy league where the players are real assets on Stellar.

| Folder | What | Check it with |
|---|---|---|
| `contracts/` | Soroban workspace, soroban-sdk 30.1 | `scripts/test-contracts.sh` |
| `worker/` | Cloudflare Worker: clock, relay, index, prices, alerts | `npm run typecheck` |
| `web/` | Next.js 16 app | `npm test`, `npm run lint`, `npx tsc --noEmit` |

- Run everything: `scripts/dev.sh`, then open http://localhost:3000.
- Next.js 16 differs from older versions. Read `web/node_modules/next/dist/docs/` before changing routing or caching. `Date.now()` can't run while a page is prerendered.
- The combined contract tests embed the built vault. After changing `contracts/vault`, build it before testing: `stellar contract build --package vault`.
- Contract errors are numbered in `contracts/types/src/errors.rs`. Their wording for players is in `web/src/copy.ts`.
- The app never says testnet, mainnet or gas. "Demo" appears in one line only, `DEMO_LINE`.
- Keys are in `.local/` and `worker/.dev.vars*`. Never print or commit them.
- Nothing here may spend real money. The main network's config has `contracts: null` until its owner switches it on.
