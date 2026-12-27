#!/usr/bin/env bash
# Runs the service on :8787 and the app on :3000. Ctrl-C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d web/node_modules ] || (cd web && npm ci)
[ -d worker/node_modules ] || (cd worker && npm ci)
[ -f worker/.dev.vars ] || { echo "No keys yet. Run 'npm run deploy:test' and 'npm run keys' in worker/ first."; exit 1; }
(cd worker && npm run db)
trap 'kill 0' EXIT
(cd worker && npx wrangler dev --port 8787) &
(cd web && npm run dev) &
wait
