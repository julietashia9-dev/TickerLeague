#!/usr/bin/env bash
# Builds the vault, which the combined tests load as Wasm, then runs every contract test.
set -euo pipefail
cd "$(dirname "$0")/../contracts"
stellar=$([ -x ../.tools/stellar ] && echo ../.tools/stellar || echo stellar)
"$stellar" contract build --package vault >/dev/null 2>&1 || "$stellar" contract build --package vault
cargo test --quiet --no-run
cargo test --quiet "$@"
