#!/usr/bin/env bash
# Bring up the Tier-3 E2E environment:
#   1. Ensure kind + kubectl are available (calls install-deps.sh).
#   2. Create the `hybrid-agent-e2e` kind cluster (or reuse an existing one).
#   3. Try to install the kubernetes-sigs/agent-sandbox CRDs.
#      If that fails (offline, repo moved, etc.) fall back to a plain
#      Deployment with the same `app=sandbox` label.
#   4. Build orchestrator + MCP Docker images and `kind load` them.
#   5. Apply infra/k8s/ and wait for everything Ready.
set -euo pipefail

cd "$(dirname "$0")/../.."
PROJECT_ROOT="$(pwd)"
BIN="$PROJECT_ROOT/bin"
export PATH="$BIN:$PATH"

CLUSTER="${KIND_CLUSTER:-hybrid-agent-e2e}"
NS="${E2E_NAMESPACE:-default}"

if [ ! -x "$BIN/kind" ] && ! command -v kind >/dev/null 2>&1; then
  bash scripts/e2e/install-deps.sh
fi

echo "==> Ensuring kind cluster '$CLUSTER'"
if kind get clusters 2>/dev/null | grep -qx "$CLUSTER"; then
  echo "    cluster already exists, reusing"
else
  kind create cluster --name "$CLUSTER" \
    --config "$PROJECT_ROOT/scripts/e2e/kind-config.yaml"
fi

echo "==> Setting kubectl context"
kubectl cluster-info --context "kind-$CLUSTER" >/dev/null

echo "==> Installing kubernetes-sigs/agent-sandbox CRDs (best-effort)"
if kubectl apply -f \
  https://raw.githubusercontent.com/kubernetes-sigs/agent-sandbox/main/install.yaml \
  >/dev/null 2>&1; then
  echo "    CRDs installed."
  USE_FALLBACK=0
else
  echo "    agent-sandbox install URL unavailable — using sandbox-fallback Deployment."
  USE_FALLBACK=1
fi

echo "==> Building orchestrator image"
docker build -t hybrid-agent:e2e -f infra/Dockerfile .

echo "==> Building MCP server image"
docker build -t hybrid-agent-mcp:e2e -f infra/mcp.Dockerfile .

echo "==> Loading images into kind"
kind load docker-image hybrid-agent:e2e --name "$CLUSTER"
kind load docker-image hybrid-agent-mcp:e2e --name "$CLUSTER"

echo "==> Applying MCP manifests"
kubectl apply -n "$NS" -f infra/k8s/mcp-deployment.yaml
kubectl apply -n "$NS" -f infra/k8s/mcp-service.yaml

echo "==> Applying sandbox manifest"
if [ "$USE_FALLBACK" = "1" ]; then
  kubectl apply -n "$NS" -f infra/k8s/sandbox-fallback.yaml
else
  # Try the CRD-backed shape; fall back if the CRDs aren't recognised yet.
  if ! kubectl apply -n "$NS" -f infra/k8s/sandbox-template.yaml 2>/dev/null; then
    echo "    SandboxTemplate not recognised; using sandbox-fallback"
    kubectl apply -n "$NS" -f infra/k8s/sandbox-fallback.yaml
  else
    kubectl apply -n "$NS" -f infra/k8s/sandbox-warm-pool.yaml || true
    # Always also apply fallback so KubernetesSandbox.pickPod() can resolve
    # in case the warm pool hasn't materialised pods yet.
    kubectl apply -n "$NS" -f infra/k8s/sandbox-fallback.yaml
  fi
fi

echo "==> Waiting for MCP rollout"
kubectl rollout status -n "$NS" deployment/mcp --timeout=180s

echo "==> Waiting for sandbox pods Ready (label app=sandbox)"
kubectl wait -n "$NS" --for=condition=Ready pod -l app=sandbox --timeout=180s

echo ""
echo "==> Up. Cluster='$CLUSTER' namespace='$NS'."
echo "    Reach MCP from inside the cluster at http://mcp.$NS.svc.cluster.local:8080/mcp"
echo "    Sandbox pods labelled app=sandbox are ready to receive kubectl exec."
