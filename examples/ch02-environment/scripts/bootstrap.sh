#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT_DIR"

if command -v corepack >/dev/null 2>&1; then
  corepack enable
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "pnpm is not available. Install pnpm or enable Corepack before running bootstrap."
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

pnpm install

cat <<'EOF'

Bootstrap complete.

Next commands:
  pnpm build
  pnpm test
  pnpm lint
  pnpm typecheck

Optional local-model workflow:
  docker compose up -d ollama
  bash ./scripts/pull-models.sh
EOF