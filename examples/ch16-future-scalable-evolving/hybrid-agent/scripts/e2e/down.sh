#!/usr/bin/env bash
# Tear down the Tier-3 E2E cluster. Idempotent.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="$(pwd)/bin:$PATH"

CLUSTER="${KIND_CLUSTER:-hybrid-agent-e2e}"

if kind get clusters 2>/dev/null | grep -qx "$CLUSTER"; then
  echo "==> Deleting kind cluster '$CLUSTER'"
  kind delete cluster --name "$CLUSTER"
else
  echo "==> No kind cluster '$CLUSTER' to delete."
fi
