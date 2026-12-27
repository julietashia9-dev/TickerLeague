# Fantasy asset league

A fantasy league where the players are real assets on Stellar.

| Folder | Contents |
|---|---|
| `contracts/` | Soroban workspace (Rust, soroban-sdk 30.1) |
| `web/` | Mobile-first Next.js app for Vercel |
| `worker/` | Cloudflare Worker for scheduled reveal and scoring |

## Commands

```bash
cd contracts && cargo test && stellar contract build
cd web && npm install && npm run dev
cd worker && npm install && npm run typecheck && npm run check
```

Building contracts needs Stellar CLI 30.1 and the `wasm32v1-none` Rust target.
The product name is set only in `web/src/config/brand.ts`.

Testnet only. See `.env.example` for contract addresses.
