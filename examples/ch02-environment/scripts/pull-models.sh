#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CHAT_MODEL="${1:-qwen2.5-coder:7b}"
AUTOCOMPLETE_MODEL="${2:-qwen2.5-coder:1.5b}"

pull_with_local_ollama() {
  ollama pull "$CHAT_MODEL"
  ollama pull "$AUTOCOMPLETE_MODEL"
}

pull_with_compose() {
  cd "$ROOT_DIR"
  docker compose up -d ollama >/dev/null
  docker compose exec -T ollama ollama pull "$CHAT_MODEL"
  docker compose exec -T ollama ollama pull "$AUTOCOMPLETE_MODEL"
}

if command -v ollama >/dev/null 2>&1; then
  pull_with_local_ollama
  exit 0
fi

if command -v docker >/dev/null 2>&1; then
  pull_with_compose
  exit 0
fi

echo "Neither a local Ollama binary nor Docker is available."
exit 1