#!/usr/bin/env bash
# Drive one orchestrator run inside the kind cluster. Used by
# tests/e2e/k8s-sandbox.test.ts to verify the full hybrid path.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="$(pwd)/bin:$PATH"

NS="${E2E_NAMESPACE:-default}"
GOAL="${1:-Call the query_orders MCP tool with customerId 00000000-0000-4000-8000-000000000001 and limit 3. Then return done.}"
JOB="orchestrator-run-$(date +%s)"

if [ -z "${OPENROUTER_API_KEY:-}" ]; then
  echo "FATAL: OPENROUTER_API_KEY must be set." >&2
  exit 1
fi

# Refresh the API-key secret each run so the orchestrator Job sees the latest.
kubectl -n "$NS" create secret generic openrouter \
  --from-literal=api-key="$OPENROUTER_API_KEY" \
  --dry-run=client -o yaml | kubectl apply -f -

# Apply only the ServiceAccount + RBAC (the reference Deployment in
# orchestrator-deploy.yaml is documentation-only — applying it here would
# CrashLoopBackoff because it expects a goal argument).
kubectl apply -n "$NS" -f infra/k8s/orchestrator-rbac.yaml >/dev/null

cat <<EOF | kubectl apply -n "$NS" -f -
apiVersion: batch/v1
kind: Job
metadata:
  name: $JOB
  labels: { app: orchestrator-job }
spec:
  ttlSecondsAfterFinished: 600
  backoffLimit: 0
  template:
    spec:
      restartPolicy: Never
      serviceAccountName: orchestrator-sa
      containers:
        - name: orchestrator
          image: hybrid-agent:e2e
          imagePullPolicy: IfNotPresent
          env:
            - { name: MCP_ENDPOINT, value: "http://mcp.$NS.svc.cluster.local:8080/mcp" }
            - { name: K8S_SANDBOX, value: "1" }
            - { name: OPENROUTER_API_KEY, valueFrom: { secretKeyRef: { name: openrouter, key: api-key } } }
            - { name: REFLECTIONS_PATH, value: "/tmp/reflections.jsonl" }
          args:
            - "$GOAL"
EOF

echo "==> Job '$JOB' created. Waiting for pod to materialise."
POD=""
for i in $(seq 1 30); do
  POD="$(kubectl get pods -n "$NS" -l "batch.kubernetes.io/job-name=$JOB" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || true)"
  if [ -z "$POD" ]; then
    POD="$(kubectl get pods -n "$NS" -l "job-name=$JOB" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || true)"
  fi
  if [ -n "$POD" ]; then break; fi
  sleep 1
done

if [ -z "$POD" ]; then
  echo "FATAL: no pod for job/$JOB after 30s" >&2
  kubectl describe -n "$NS" "job/$JOB" >&2
  exit 1
fi
echo "==> Pod: $POD"

# Wait for completion (success OR failure — both honour the §16.7 contract).
kubectl wait -n "$NS" --for=condition=complete --timeout=180s "job/$JOB" 2>/dev/null \
  || kubectl wait -n "$NS" --for=condition=failed --timeout=10s "job/$JOB" 2>/dev/null \
  || true

echo "==> Logs:"
kubectl logs -n "$NS" "$POD" --tail=-1
