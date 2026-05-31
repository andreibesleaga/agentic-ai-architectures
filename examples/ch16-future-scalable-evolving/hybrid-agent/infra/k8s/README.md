# Kubernetes manifests — Ch16 §16.7.6

Three concrete deployment shapes, all driven by the single set of YAML in this folder. `scripts/e2e/up.sh` automates path 1; the others are documented for readers who want a managed K8s without running Docker locally.

## Path 1 — local kind (Tier-3 default)

```bash
bash scripts/e2e/install-deps.sh   # installs kind + kubectl into ./bin/ if missing
bash scripts/e2e/up.sh             # creates cluster, loads images, applies manifests
OPENROUTER_API_KEY=sk-or-... bun run test:e2e
bash scripts/e2e/down.sh
```

`up.sh` is idempotent. It first tries to install the **kubernetes-sigs/agent-sandbox** CRDs (the `SandboxTemplate` + `SandboxWarmPool` shapes from `sandbox-template.yaml` + `sandbox-warm-pool.yaml`). If the install URL is unreachable, it falls back to `sandbox-fallback.yaml` — a plain `Deployment` with the same `app=sandbox` label so the orchestrator's `KubernetesSandbox` can still `kubectl exec` into pods.

Both shapes preserve the manuscript's `ctx.sandbox.shell.exec(...)` contract; only the isolation guarantees change.

## Path 2 — free remote: Civo

Civo gives a 30-day free $250 credit and brings up a real K3s cluster in ~90 seconds.

```bash
civo k8s create hybrid-agent-e2e --nodes 1 --size g4s.kube.small --wait
export KUBECONFIG="$(civo k8s config hybrid-agent-e2e --save)"

# Push the two images to any registry Civo can pull from (ghcr.io works without auth for public repos).
docker tag hybrid-agent:e2e ghcr.io/yourorg/hybrid-agent:e2e && docker push ghcr.io/yourorg/hybrid-agent:e2e
docker tag hybrid-agent-mcp:e2e ghcr.io/yourorg/hybrid-agent-mcp:e2e && docker push ghcr.io/yourorg/hybrid-agent-mcp:e2e

# Edit the `image:` fields in mcp-deployment.yaml + orchestrator-deploy.yaml to point at ghcr.io/yourorg/…, then:
kubectl apply -f infra/k8s/
RUN_E2E=1 OPENROUTER_API_KEY=sk-or-... bun run test:e2e
civo k8s remove hybrid-agent-e2e
```

## Path 3 — free remote: GitHub Actions

`scripts/e2e/github-action.yml` is a ready-to-copy workflow. Drop it into `.github/workflows/ch16-e2e.yml`, add an `OPENROUTER_API_KEY` repo secret, and every PR touching this folder runs the full Tier-3 pipeline on `ubuntu-latest`.

## Manifest reference

| File                                                   | Purpose                                                                                             |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| [`sandbox-template.yaml`](sandbox-template.yaml)       | §16.7.6 verbatim — declares the `SandboxTemplate` (gVisor, 1 CPU / 1 GiB).                          |
| [`sandbox-warm-pool.yaml`](sandbox-warm-pool.yaml)     | §16.7.6 verbatim — keeps `minReady: 3` pre-warmed sandboxes.                                        |
| [`sandbox-fallback.yaml`](sandbox-fallback.yaml)       | Plain `Deployment` with `app=sandbox` label. `up.sh` applies this when the CRDs aren't available.   |
| [`mcp-deployment.yaml`](mcp-deployment.yaml)           | Runs the `hybrid-agent-mcp:e2e` image, SQLite on `emptyDir`, exposes 8080.                          |
| [`mcp-service.yaml`](mcp-service.yaml)                 | `ClusterIP` Service so the orchestrator can dial `http://mcp.default.svc.cluster.local:8080/mcp`.   |
| [`orchestrator-deploy.yaml`](orchestrator-deploy.yaml) | §16.7.6 verbatim shape — long-running Deployment + `orchestrator-sa` + RBAC for pod list/exec only. |

## Cleanup

`scripts/e2e/down.sh` removes the kind cluster. For Civo: `civo k8s remove hybrid-agent-e2e`. For GitHub Actions: nothing — runners are ephemeral.
