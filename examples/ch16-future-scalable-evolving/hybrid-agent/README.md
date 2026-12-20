# hybrid-agent

Chapter 16 §16.7 — the simplest hybrid agentic architecture. Cloud LLM (OpenRouter) + Kubernetes-Agent-Sandbox isolated code execution + localized MCP server over SQLite. Three independent test tiers (offline / live API / full K8s E2E), the last of which spins up real Docker images on a real `kind` cluster.

The whole orchestrator is the ~70-line port of the §16.7.4 skeleton; everything else is the substrate the chapter describes — `Sandbox` interface, MCP client, SQLite-backed MCP server, k8s manifests, and three layers of tests that progressively exercise more of the system.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **hybrid-agent**.

![Screenshot](./docs/screenshot.png)

---

---

## PRD (verbatim from §16.7.1)

| Field          | Specification                                                                                                                                                                                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Goal**       | A hybrid agent that reasons in the cloud, executes generated code in an isolated Kubernetes sandbox, and pulls localized data through an MCP server — without the agent ever touching the underlying file system directly.                                             |
| **Users**      | A single autonomous loop running locally on bun or Node 22; production target is a Kubernetes cluster.                                                                                                                                                                 |
| **Inputs**     | A user goal in natural language and a typed tool catalog (the MCP server's published surface).                                                                                                                                                                         |
| **Outputs**    | A typed `Result` with the executed steps, their outputs, and an audit trail.                                                                                                                                                                                           |
| **Non-goals**  | Multi-region deployment, GPU autoscaling, full A2A federation. Those build on this chassis but are out of scope for the simplest example.                                                                                                                              |
| **Acceptance** | (a) Every code execution happens inside the Sandbox, not on the orchestrator. (b) Every tool call passes through MCP. (c) An iteration cap and a token budget are enforced. (d) On exhaustion, the system writes a reflection to the §6.4 Experience Buffer and exits. |

---

## Architecture

```
                  ┌─────────────────────────────┐
   user goal ───▶│      Orchestrator (bun)     │
                  │  runHybridAgent(goal, ctx)  │
                  └──┬──────────┬──────────┬────┘
                     │          │          │
              propose│      tool│      exec│
                     ▼          ▼          ▼
              ┌───────────┐ ┌────────┐ ┌─────────────────────────┐
              │ OpenRouter│ │  MCP   │ │ Sandbox interface       │
              │   (LLM)   │ │ server │ │ ├─ LocalSandbox (Tier 2)│
              │  Gemini   │ │ SQLite │ │ └─ KubernetesSandbox    │
              │   Flash   │ │ orders │ │    (Tier 3, kubectl exec│
              └───────────┘ └────────┘ │    against app=sandbox) │
                                       └─────────────────────────┘

  Exhaustion path:
    iteration-cap OR budget-exhausted
       └──▶ writeReflection() → ./reflections.jsonl   (§6.4 Experience Buffer)
```

---

## Module layout

```
src/
├── schemas.ts        # PlanSchema + StepSchema — §16.7.4 verbatim Zod
├── config.ts         # TOKEN_BUDGET, MAX_ITER, MCP_ENDPOINT, model id, getApiKey
├── sandbox.ts        # AgentSandbox interface + LocalSandbox + KubernetesSandbox
├── mcp-client.ts     # HttpMcpClient — @modelcontextprotocol/sdk over Streamable HTTP
├── llm.ts            # OpenRouterLlm — OpenAI SDK pointed at OpenRouter, JSON response_format
├── reflection.ts     # writeReflection() — append-only JSONL (§6.4 hook)
├── orchestrator.ts   # runHybridAgent(goal, ctx) — §16.7.4 verbatim shape
└── index.ts          # CLI entry, wires real clients
mcp-server/
├── server.ts         # McpServer over HTTP, registers query_orders tool
└── seed.ts           # Seeds data/local.db with ~50 synthetic orders (idempotent)
tests/
├── fakes.ts                  # FakeLlm + FakeSandbox + FakeMcpClient
├── schemas.test.ts           # PlanSchema / StepSchema parsing
├── orchestrator.test.ts      # happy paths + budget cap + iter cap + schema reject
├── reflection.test.ts        # JSONL append-only invariant
├── mcp-server.test.ts        # real MCP subprocess + real client (no LLM)
├── live/live.test.ts         # Tier-2: real OpenRouter + real MCP + LocalSandbox
└── e2e/k8s-sandbox.test.ts   # Tier-3: real Docker + real kind + real kubectl exec
infra/
├── Dockerfile        # orchestrator image (multi-stage, bun)
├── mcp.Dockerfile    # MCP server image
└── k8s/
    ├── sandbox-template.yaml      # §16.7.6 verbatim (CRD-backed)
    ├── sandbox-warm-pool.yaml     # §16.7.6 verbatim (CRD-backed)
    ├── sandbox-fallback.yaml      # plain Deployment, used when CRDs absent
    ├── mcp-deployment.yaml        # MCP container
    ├── mcp-service.yaml           # ClusterIP for in-cluster reach
    ├── orchestrator-deploy.yaml   # §16.7.6 verbatim + SA + RBAC
    └── README.md                  # kind / Civo / GH Actions paths
scripts/e2e/
├── install-deps.sh   # installs kind + kubectl into ./bin/
├── up.sh             # creates cluster, loads images, applies manifests
├── down.sh           # destroys cluster
├── run.sh            # runs one orchestrator Job inside the cluster
├── kind-config.yaml  # 1-node kind config
└── github-action.yml # free CI workflow (Tier-3 on PRs)
```

---

## Prerequisites

- **bun** ≥ 1.1 — `curl -fsSL https://bun.sh/install | bash`
- Tier-2 / Tier-3: **OpenRouter API key** — https://openrouter.ai/keys
- Tier-3: **Docker** + ~4 GB free RAM (kind cluster + 2 images)

```bash
cp .env.example .env
$EDITOR .env    # set OPENROUTER_API_KEY
```

---

## Tier 1 — offline (no network, no Docker, no K8s)

```bash
bun install
bun run typecheck
bun run test
```

Covers schemas, orchestrator (happy + budget cap + iter cap + schema reject), reflection JSONL invariants, and a real-subprocess MCP smoke test against a temp SQLite database. 19 tests / 68 `expect()` assertions, all in-process.

## Tier 2 — live (real OpenRouter + real MCP, no K8s)

```bash
# In one shell:
bun run mcp                                                     # starts the MCP server on :8080
# In another:
OPENROUTER_API_KEY=sk-or-... bun run dev "Call query_orders with customerId 00000000-0000-4000-8000-000000000001, limit 3. Return done."
# Or the dedicated live test:
OPENROUTER_API_KEY=sk-or-... bun run test:live
```

The CLI prints the typed `Result` JSON and the orchestrator trace under `--- result ---`. Default model is `~google/gemini-flash-latest`, OpenRouter's rolling alias for the newest Gemini Flash; override via `OPENROUTER_MODEL`.

## Run with a local model (Ollama)

To run the orchestrator against a free local model instead of OpenRouter, use Ollama's OpenAI-compatible endpoint. No account and no cost. The MCP server must also be running, as in Tier 2. The address must use https, or plain http to this machine only; any other address is refused, because the API key goes with every request.

```bash
ollama pull gemma3:4b
export OPENROUTER_BASE_URL=http://localhost:11434/v1
export OPENROUTER_API_KEY=ollama          # any non-empty value; Ollama ignores it
export OPENROUTER_MODEL=gemma3:4b
bun run dev
```

A small local model is slower and less reliable. In the live run of 19 December 2026 with `gemma3:4b`, the default goal finished in 12 s with a valid plan on the first try: one `query_orders` call and three rows. Only this path was run; the Kubernetes sandbox was not. See [`results/local-model-2026-12-19.md`](../../../results/local-model-2026-12-19.md). Live runs are never part of the test suite.

---

## Tier 3 — full E2E (real Docker + real kind cluster + real `kubectl exec`)

```bash
bash scripts/e2e/install-deps.sh                                # installs kind + kubectl into ./bin/
bash scripts/e2e/up.sh                                          # builds 2 images, creates cluster, applies manifests
OPENROUTER_API_KEY=sk-or-... bun run test:e2e                   # exercises 8 assertions against the live cluster
bash scripts/e2e/down.sh                                        # tear down
```

What `up.sh` does, in order:

1. Ensures `kind` + `kubectl` are on PATH (calls `install-deps.sh` if missing).
2. Creates the `hybrid-agent-e2e` kind cluster from `scripts/e2e/kind-config.yaml`.
3. Tries to install the **kubernetes-sigs/agent-sandbox** CRDs; falls back to `sandbox-fallback.yaml` (plain `Deployment` with `app=sandbox` label) if the install URL is unreachable.
4. `docker build` both images and `kind load docker-image` them into the cluster.
5. Applies `infra/k8s/` and waits for the MCP rollout + at least one Ready sandbox pod.

Free-remote alternates (Civo + GitHub Actions) are documented in [`infra/k8s/README.md`](infra/k8s/README.md).

---

## What this hands-on demonstrates (§16.7.8)

| Primitive                      | Where it lives                                                                                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hybrid scalability**         | Cloud orchestrator (`OpenRouterLlm`) + edge MCP server (`mcp-server/server.ts`) + isolated Sandbox. Each tier owns one job.                                     |
| **Multi-modal readiness**      | `step.kind` enum in `schemas.ts` — adding a vision specialist is a new variant, not a rewrite.                                                                  |
| **Self-healing readiness**     | The three guards (`MAX_ITER`, `TOKEN_BUDGET`, schema reject) + the §6.4 reflection write in `reflection.ts` together give the next run something to learn from. |
| **Standardised communication** | All tool calls go through MCP (`@modelcontextprotocol/sdk`). The orchestrator never makes ad-hoc HTTP requests.                                                 |
| **Secure execution**           | `KubernetesSandbox` puts every `exec` inside a separate pod. With the CRDs installed, the pod is gVisor-isolated.                                               |
| **Cost optimisation**          | `OPENROUTER_MODEL` lets you swap to a cheaper model in one env var; the MCP server filters columns server-side.                                                 |

## What is deliberately absent

- AP2 / x402 / AgentKit (Ch 14 §14.8 — the next layer up).
- Multi-region deployment, GPU autoscaling, full A2A federation (§16.7.1 non-goals).
- The compliance-proxy enforcement layer (Ch 15) — out of scope per §16.7.8.
- Full RAG / L4 retrieval span (Ch 14 §14.2.1) — one extra `tracer.startActiveSpan` call away.

## Cross-chapter ties

| Chapter                     | Connection                                                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Ch 4 §4.4 Loop Pattern      | `runHybridAgent` is the canonical loop with sandbox + MCP dispatch wired in.                                                       |
| Ch 6 §6.4 Experience Buffer | `writeReflection()` is the hook. Swap the JSONL path for an S3 / vector-DB / OpenTelemetry sink without touching the orchestrator. |
| Ch 9 distributed actor mesh | Production deployments wrap this orchestrator inside `kaiban-distributed` so each role can scale independently.                    |
| Ch 10 hybrid SLM routing    | The model swap is one env var (`OPENROUTER_MODEL`) — the routing pattern in Ch 10 generalises it to N models behind a dispatcher.  |
| Ch 11 A2A                   | Inter-agent handoffs would replace the in-process `runHybridAgent` call with an A2A message.                                       |
| Ch 12 MCP                   | The `mcp-server/` here is a sibling of `ch12-mcp-protocol/enterprise-telemetry/`.                                                  |
| Ch 14 observability         | Wrap the loop in the `observable-agent` skeleton (Ch 14 §14.9) for OTel spans + cost guardrails.                                   |
| Ch 15 compliance-proxy      | Place between the orchestrator and OpenRouter to enforce policy-as-code on every prompt.                                           |

## License

MIT — see the [repository LICENSE](../../LICENSE).
