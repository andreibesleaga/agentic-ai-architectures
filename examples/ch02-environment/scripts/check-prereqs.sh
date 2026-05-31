#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

print_status() {
  local label="$1"
  local status="$2"
  printf '%-22s %s\n' "$label" "$status"
}

check_command() {
  local name="$1"
  if command -v "$name" >/dev/null 2>&1; then
    print_status "$name" "OK ($(command -v "$name"))"
    return 0
  fi

  print_status "$name" "MISSING"
  return 1
}

echo "Chapter 2 environment prerequisite check"
echo "Workspace: $ROOT_DIR"
echo

missing_required=0

for tool in git docker node; do
  if ! check_command "$tool"; then
    missing_required=1
  fi
done

if command -v node >/dev/null 2>&1; then
  node_major="$(node -p "process.versions.node.split('.')[0]")"
  if [[ "$node_major" -lt 20 ]]; then
    print_status "node-version" "TOO OLD ($(node --version), need >= 20)"
    missing_required=1
  else
    print_status "node-version" "OK ($(node --version))"
  fi
fi

if command -v docker >/dev/null 2>&1; then
  if docker info >/dev/null 2>&1; then
    print_status "docker-daemon" "OK"
  else
    print_status "docker-daemon" "NOT RUNNING"
    missing_required=1
  fi

  if docker compose version >/dev/null 2>&1; then
    print_status "docker compose" "OK"
  else
    print_status "docker compose" "MISSING"
    missing_required=1
  fi
fi

if command -v pnpm >/dev/null 2>&1; then
  print_status "pnpm" "OK ($(pnpm --version))"
elif command -v corepack >/dev/null 2>&1; then
  print_status "pnpm" "BOOTSTRAPPABLE VIA COREPACK"
else
  print_status "pnpm" "MISSING"
  missing_required=1
fi

echo
echo "Optional tools"
check_command ollama || true
check_command bun || true
check_command python3 || true
check_command uv || true
check_command code || true

echo
if [[ "$missing_required" -ne 0 ]]; then
  echo "One or more required prerequisites are missing."
  echo "Install Node.js 20+, Docker, and pnpm/Corepack before bootstrapping this workspace."
  exit 1
fi

echo "Required prerequisites are available."